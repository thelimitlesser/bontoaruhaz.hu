'use server';

import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag, updateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import { redirect } from "next/navigation";

function revalidate(tag: string) {
    try {
        updateTag(tag);
    } catch {
        revalidateTag(tag, "max");
    }
}
import { getActiveSubcategoriesForModelAction, getActivePartItemsForModelAction } from "@/app/actions/vehicle";
import { getStorefrontPartFilter, isIharosStorefrontEnabled, IHAROS_PARTNER_ID } from "@/lib/b2b";
import { createClient } from "@/lib/supabase/server";
import sharp from "sharp";
import path from "path";
import { promises as fs } from "fs";
import { findClosestMatches } from "@/lib/string-similarity";
import { parseProductFormData } from "@/utils/product-utils";
import { expandQueryWithSynonyms } from "@/utils/query-utils";
import { calculateTechnicalScore } from "@/utils/ranking-utils";

export async function createProduct(formData: FormData) {
    const rawFormData = parseProductFormData(formData);

    // basic validation
    if (!rawFormData.name || !rawFormData.sku || !rawFormData.priceGross || rawFormData.shippingPrice === null || isNaN(rawFormData.shippingPrice) || 
        !rawFormData.weight || !rawFormData.length || !rawFormData.width || !rawFormData.height) {
        throw new Error("Hiányzó kötelező mezők! (Név, Cikkszám, Ár, Szállítási díj, Súly, Hossz, Szélesség, Magasság)");
    }

    // 1. Get current user and ensure they exist in Prisma
    const supabaseServer = await createClient();
    const { data: { user: authUser } } = await supabaseServer.auth.getUser();

    if (!authUser) {
        throw new Error("Be kell jelentkezned a termék feltöltéséhez!");
    }

    // Get or Create the Partner Profile for the current user
    let partner = await prisma.partnerProfile.findUnique({
        where: { userId: authUser.id }
    });

    if (!partner) {
        // Ensure user exists in Prisma (sync from Supabase)
        let prismaUser = await prisma.user.findUnique({ where: { id: authUser.id } });
        if (!prismaUser) {
            prismaUser = await prisma.user.create({
                data: {
                    id: authUser.id,
                    email: authUser.email!,
                    fullName: authUser.user_metadata?.full_name || authUser.user_metadata?.display_name || 'Admin',
                    role: 'ADMIN' // Only admins can access this page anyway
                }
            });
        }

        partner = await prisma.partnerProfile.create({
            data: {
                userId: authUser.id,
                businessName: prismaUser.fullName || "Saját Üzlet",
                returnPolicy: "14 nap visszavásárlási garancia"
            }
        });
    }

    // 2. Handle Image Uploads with Supabase Storage
    const imagesFiles = formData.getAll('imageFiles') as File[];
    const uploadedImageUrls: string[] = [];

    if (imagesFiles.length > 0 && imagesFiles[0].size > 0) {
        const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
        const supabase = createSupabaseClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Clean name for folder (no special characters, spaces to underscores)
        const cleanName = rawFormData.name
            .replace(/[^a-zA-Z0-9\s]/g, '')
            .replace(/\s+/g, '_')
            .substring(0, 50);

        // Unique folder suffix to avoid collisions for same-named parts
        const folderName = `${cleanName}_${Math.random().toString(36).substring(7)}`;

        const uploadPromises = imagesFiles.map(async (file) => {
            if (!file.name || file.size === 0) return null;

            const buffer = Buffer.from(await file.arrayBuffer());
            const isCooled = file.name.includes('_cooled');
            const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}${isCooled ? '_cooled' : ''}.webp`;
            const filePath = `${folderName}/${fileName}`;

            // Process with sharp (optimized quality/effort for best results)
            const processedBuffer = await sharp(buffer)
                .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 80, effort: 4 })
                .toBuffer();

            // Upload to Supabase Storage
            const { error } = await supabase.storage
                .from('part-images')
                .upload(filePath, processedBuffer, {
                    contentType: 'image/webp',
                    cacheControl: '31536000',
                    upsert: false
                });

            if (error) {
                console.error("Supabase upload error:", error);
                return null;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('part-images')
                .getPublicUrl(filePath);

            return publicUrl;
        });

        const uploadResults = await Promise.all(uploadPromises);
        uploadedImageUrls.push(...uploadResults.filter((url): url is string => url !== null));
    }

    let parsedCompatibilities = [];
    if (rawFormData.compatibilitiesData) {
        try {
            parsedCompatibilities = JSON.parse(rawFormData.compatibilitiesData);
        } catch (e) {
            console.error("Failed to parse compatibilities", e);
        }
    }

    // 3. Create the Product
    await prisma.part.create({
        data: {
            name: rawFormData.name,
            sku: rawFormData.sku,
            engineCode: rawFormData.engineCode,
            productCode: rawFormData.productCode,
            description: rawFormData.description,
            priceGross: rawFormData.priceGross,
            priceNet: rawFormData.priceNet,
            oemNumbers: rawFormData.oemNumbers || "",
            condition: rawFormData.condition || "USED",
            stock: rawFormData.stock || 1,
            partner: { connect: { id: partner.id } },
            PartCategory: rawFormData.categoryId ? { connect: { id: rawFormData.categoryId } } : undefined,
            PartSubcategory: rawFormData.subcategoryId ? { connect: { id: rawFormData.subcategoryId } } : undefined,
            PartItem: rawFormData.partItemId ? { connect: { id: rawFormData.partItemId } } : undefined,
            VehicleBrand: rawFormData.brandId ? { connect: { id: rawFormData.brandId } } : undefined,
            VehicleModel: rawFormData.modelId ? { connect: { id: rawFormData.modelId } } : undefined,
            yearFrom: rawFormData.yearFrom,
            yearTo: rawFormData.yearTo,
            tecdocKTypes: formData.get('tecdocKTypes') as string || "",
            images: uploadedImageUrls.join(','),
            isUniversal: rawFormData.isUniversal,
            weight: rawFormData.weight,
            height: rawFormData.height,
            width: rawFormData.width,
            length: rawFormData.length,
            packageType: rawFormData.packageType,
            shippingPrice: rawFormData.shippingPrice,
            originalPrice: rawFormData.originalPrice,
            compatibilities: {
                create: parsedCompatibilities.map((c: any) => ({
                    brandId: c.brandId,
                    modelId: c.modelId,
                    yearFrom: c.yearFrom ? parseInt(c.yearFrom) : null,
                    yearTo: c.yearTo ? parseInt(c.yearTo) : null,
                }))
            }
        }
    });

    revalidatePath('/admin/inventory', 'page');
    revalidatePath('/', 'page');
    revalidate("products");
    revalidate("search");
    revalidate("automotive");
    revalidate("parts");
    revalidate("categories");
    
    redirect('/admin/inventory');
}

export async function updateProduct(id: string, formData: FormData) {
    const rawFormData = parseProductFormData(formData);

    if (!rawFormData.name || !rawFormData.sku || !rawFormData.priceGross || rawFormData.shippingPrice === null || isNaN(rawFormData.shippingPrice) ||
        !rawFormData.weight || !rawFormData.length || !rawFormData.width || !rawFormData.height) {
        throw new Error("Hiányzó kötelező mezők! (Név, Cikkszám, Ár, Szállítási díj, Súly, Hossz, Szélesség, Magasság)");
    }

    // Handle New Image Uploads
    const imagesFiles = formData.getAll('imageFiles') as File[];
    const newImageUrls: string[] = [];

    if (imagesFiles.length > 0 && imagesFiles[0].size > 0) {
        const { createClient } = await import("@supabase/supabase-js");
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Clean name for folder
        const cleanName = rawFormData.name
            .replace(/[^a-zA-Z0-9\s]/g, '')
            .replace(/\s+/g, '_')
            .substring(0, 50);

        const folderName = `${cleanName}_${Math.random().toString(36).substring(7)}`;

        const uploadPromises = imagesFiles.map(async (file) => {
            if (!file.name || file.size === 0) return null;
            const buffer = Buffer.from(await file.arrayBuffer());
            const isCooled = file.name.includes('_cooled');
            const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}${isCooled ? '_cooled' : ''}.webp`;
            const filePath = `${folderName}/${fileName}`;

            const processedBuffer = await sharp(buffer)
                .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 80, effort: 4 })
                .toBuffer();

            const { error } = await supabase.storage
                .from('part-images')
                .upload(filePath, processedBuffer, { contentType: 'image/webp', cacheControl: '31536000' });

            if (error) {
                console.error("Supabase upload error:", error);
                return null;
            }
            
            const { data: { publicUrl } } = supabase.storage.from('part-images').getPublicUrl(filePath);
            return publicUrl;
        });

        const uploadResults = await Promise.all(uploadPromises);
        newImageUrls.push(...uploadResults.filter((url): url is string => url !== null));
    }

    const finalImages = [
        ...rawFormData.existingImages.split(',').filter(Boolean),
        ...newImageUrls
    ].join(',');

    let parsedCompatibilities = [];
    if (rawFormData.compatibilitiesData) {
        try {
            parsedCompatibilities = JSON.parse(rawFormData.compatibilitiesData);
        } catch (e) {
            console.error("Failed to parse compatibilities", e);
        }
    }

    await prisma.part.update({
        where: { id },
        data: {
            name: rawFormData.name,
            sku: rawFormData.sku,
            engineCode: rawFormData.engineCode,
            productCode: rawFormData.productCode,
            description: rawFormData.description,
            priceGross: rawFormData.priceGross,
            priceNet: rawFormData.priceNet,
            oemNumbers: rawFormData.oemNumbers || "",
            condition: rawFormData.condition || "USED",
            stock: rawFormData.stock || 1,
            PartCategory: rawFormData.categoryId ? { connect: { id: rawFormData.categoryId } } : { disconnect: true },
            PartSubcategory: rawFormData.subcategoryId ? { connect: { id: rawFormData.subcategoryId } } : { disconnect: true },
            PartItem: rawFormData.partItemId ? { connect: { id: rawFormData.partItemId } } : { disconnect: true },
            VehicleBrand: rawFormData.brandId ? { connect: { id: rawFormData.brandId } } : { disconnect: true },
            VehicleModel: rawFormData.modelId ? { connect: { id: rawFormData.modelId } } : { disconnect: true },
            yearFrom: rawFormData.yearFrom,
            yearTo: rawFormData.yearTo,
            tecdocKTypes: formData.get('tecdocKTypes') as string || "",
            images: finalImages,
            isUniversal: rawFormData.isUniversal,
            weight: rawFormData.weight,
            height: rawFormData.height,
            width: rawFormData.width,
            length: rawFormData.length,
            packageType: rawFormData.packageType,
            shippingPrice: rawFormData.shippingPrice,
            originalPrice: rawFormData.originalPrice,
            compatibilities: {
                deleteMany: {},
                create: parsedCompatibilities.map((c: any) => ({
                    brandId: c.brandId,
                    modelId: c.modelId,
                    yearFrom: c.yearFrom ? parseInt(c.yearFrom) : null,
                    yearTo: c.yearTo ? parseInt(c.yearTo) : null,
                }))
            }
        }
    });

    revalidatePath('/admin/inventory');
    revalidatePath(`/product/${id}`);
    revalidatePath('/', 'page');
    revalidate(`part-${id}`);
    revalidate("products");
    revalidate("search");
    revalidate("automotive");
    revalidate("parts");
    revalidate("categories");
}

export async function deleteProduct(id: string) {
    // 1. Get the product to find the images
    const product = await prisma.part.findUnique({
        where: { id },
        select: { images: true }
    });

    if (!product) return;

    // 2. Clear any related records that don't cascade automatically
    await prisma.partCompatibility.deleteMany({
        where: { partId: id }
    });
    await prisma.reservation.deleteMany({
        where: { partId: id }
    });

    // 3. Delete the database record (OrderItems will safely set partId = null, keeping order history intact)
    await prisma.part.delete({
        where: { id }
    });

    // 4. ONLY AFTER successful DB deletion, remove images from Supabase Storage
    if (product.images) {
        const imageUrls = product.images.split(',').filter(Boolean);
        if (imageUrls.length > 0) {
            try {
                const paths = imageUrls.map(url => {
                    const parts = url.split('/part-images/');
                    return parts.length > 1 ? parts[1] : null;
                }).filter(Boolean) as string[];

                if (paths.length > 0) {
                    const { createClient } = await import("@supabase/supabase-js");
                    const supabase = createClient(
                        process.env.NEXT_PUBLIC_SUPABASE_URL!,
                        process.env.SUPABASE_SERVICE_ROLE_KEY!
                    );

                    const { error } = await supabase.storage
                        .from('part-images')
                        .remove(paths);

                    if (error) {
                        console.error("Supabase Storage cleanup error:", error);
                    } else {
                        console.log(`Successfully deleted ${paths.length} images from storage for product ${id}`);
                    }
                }
            } catch (err) {
                console.error("Failed to clean up images for product:", id, err);
            }
        }
    }

    revalidatePath('/admin/inventory');
    revalidatePath('/', 'page');
    revalidate(`part-${id}`);
    revalidate("products");
    revalidate("search");
    revalidate("automotive");
    revalidate("parts");
    revalidate("categories");
}

/*
### Keresési Javaslatok (Autocomplete)
Real-time javaslatok kategóriákra, márkákra, modellekre és termékekre gépelés közben.

![Autocomplete Javaslatok](/full_autocomplete_proof_1773431174261.png)

#### Próbáld ki:
1. Írd be: "motor" -> Látni fogod a kategória és modell javaslatokat.
2. Írd be: "audi" -> Megjelennek az Audi modellek és alkatrészek.
3. Kattints bármelyik javaslatra az azonnali navigációhoz.

## Fuzzy Search Evidence

Searching for **"audy"** successfully triggers the suggestion **"Erre gondoltál: Audi?"**:

![Search Correction](/search_correction_audi_1773430190477.png)

## Engine Code Evidence

You can now specify the **Motorkód** during product upload:

![Engine Code Field in Admin Form](/filled_motorkod_field_1773423123942.png)
*/
export async function getSearchProducts(params: {
    brand?: string;
    model?: string;
    category?: string;
    subcategory?: string;
    partItem?: string;
    year?: number;
    minPrice?: number;
    maxPrice?: number;
    query?: string;
    take?: number;
    skip?: number;
    sortBy?: string;
}) {
    return unstable_cache(
        async (params) => {
            // ... (rest of logic)
        let { query, year: searchYear } = params;
        const { brand, model, category, subcategory, partItem, minPrice, maxPrice, take = 20, skip = 0, sortBy = 'newest' } = params;
        // ... (rest of search logic remains same)

        // Smart year detection from query (e.g. "Audi A6 2018")
        if (query && !searchYear) {
            const yearMatch = query.match(/\b(19[5-9]\d|20[0-2]\d|2030)\b/);
            if (yearMatch) {
                searchYear = parseInt(yearMatch[0]);
                // Remove the year from the query to avoid noise in text search
                query = query.replace(yearMatch[0], '').trim().replace(/\s+/g, ' ');
            }
        }

        const where: any = {};

        const vehicleFilters: any[] = [];
        if (brand || model || searchYear) {
            const primaryMatch: any = {};
            if (brand) primaryMatch.brandId = brand;
            if (model) primaryMatch.modelId = model;
            if (searchYear) {
                primaryMatch.AND = [
                    { OR: [{ yearFrom: null }, { yearFrom: { lte: searchYear } }] },
                    { OR: [{ yearTo: null }, { yearTo: { gte: searchYear } }] }
                ];
            }

            const compatibilityMatch: any = {};
            if (brand) compatibilityMatch.brandId = brand;
            if (model) compatibilityMatch.modelId = model;
            if (searchYear) {
                compatibilityMatch.AND = [
                    { OR: [{ yearFrom: null }, { yearFrom: { lte: searchYear } }] },
                    { OR: [{ yearTo: null }, { yearTo: { gte: searchYear } }] }
                ];
            }

            // Kompozit indexen keresztül előre lekérjük a kompatibilis partId-kat,
            // így elkerüljük a lassú OR EXISTS (...) al-lekérdezést a 14 000+ soros Part táblán!
            const compatRows = await prisma.partCompatibility.findMany({
                where: compatibilityMatch,
                select: { partId: true }
            });
            const compatPartIds = Array.from(new Set(compatRows.map(r => r.partId)));

            vehicleFilters.push(
                { isUniversal: true },
                primaryMatch
            );
            if (compatPartIds.length > 0) {
                vehicleFilters.push({ id: { in: compatPartIds } });
            }
        }

        if (vehicleFilters.length > 0) {
            where.OR = vehicleFilters;
        }

        if (category) where.categoryId = category;
        if (subcategory) where.subcategoryId = subcategory;
        if (partItem) where.partItemId = partItem;

        if (minPrice || maxPrice) {
            where.priceGross = {};
            if (minPrice) where.priceGross.gte = minPrice;
            if (maxPrice) where.priceGross.lte = maxPrice;
        }

        let suggestion: string | undefined;

        if (query) {
            const expandedQueryWords = expandQueryWithSynonyms(query);
            
            const textSearch: any[] = [
                {
                    AND: expandedQueryWords.map(forms => ({
                        OR: forms.flatMap(word => [
                            { name: { contains: word, mode: 'insensitive' } },
                            { sku: { contains: word, mode: 'insensitive' } },
                            { productCode: { contains: word, mode: 'insensitive' } },
                            { oemNumbers: { contains: word, mode: 'insensitive' } },
                            { engineCode: { contains: word, mode: 'insensitive' } }
                        ])
                    }))
                }
            ];

            if (where.OR) {
                where.AND = [
                    { OR: where.OR },
                    ...textSearch
                ];
                delete where.OR;
            } else {
                where.OR = textSearch;
            }
        }

        where.stock = { gt: 0 };
        Object.assign(where, getStorefrontPartFilter());

        let orderBy: any = { createdAt: 'desc' };
        if (sortBy === 'price_asc') orderBy = { priceGross: 'asc' };
        else if (sortBy === 'price_desc') orderBy = { priceGross: 'desc' };

        const [parts, total, activeCat, activeSubcat, activeItem] = await Promise.all([
            prisma.part.findMany({
                where,
                take: take,
                skip: skip,
                orderBy: orderBy,
                select: {
                    id: true,
                    name: true,
                    priceGross: true,
                    originalPrice: true,
                    images: true,
                    sku: true,
                    brandId: true,
                    modelId: true,
                    stock: true,
                    engineCode: true,
                    productCode: true,
                    condition: true,
                    isUniversal: true,
                    yearFrom: true,
                    yearTo: true,
                    VehicleBrand: { select: { name: true } },
                    VehicleModel: { select: { name: true, series: true } },
                    PartItem: { select: { name: true } },
                    reservations: {
                        where: { expiresAt: { gt: new Date() } },
                        select: { id: true }
                    }
                }
            }),
            prisma.part.count({ where }),
            category ? prisma.partCategory.findUnique({ where: { id: category }, select: { name: true } }) : Promise.resolve(null),
            subcategory ? prisma.partSubcategory.findUnique({ where: { id: subcategory }, select: { name: true } }) : Promise.resolve(null),
            partItem ? prisma.partItem.findUnique({ where: { id: partItem }, select: { name: true } }) : Promise.resolve(null)
        ]);

        const enhancedParts = parts.map(part => ({
            ...part,
            availableStock: part.stock - (part.reservations?.length || 0),
            brandName: part.VehicleBrand?.name || part.brandId,
            modelName: part.VehicleModel?.name || part.modelId,
            partItemName: part.PartItem?.name || null,
            isCompatibilityMatch: ((brand && part.brandId !== brand) || (model && part.modelId !== model)) && !part.isUniversal,
            relevanceScore: query ? calculateTechnicalScore(part.name, query, part.sku, part.productCode) : 0
        }));

        // Fuzzy search logic removed as per user request to restrict to technical IDs only

        // If no explicit price/date sorting is requested, sort by relevance score
        const sortedParts = query && sortBy === 'newest'
            ? [...enhancedParts].sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0))
            : enhancedParts;

        return {
            parts: sortedParts,
            total,
            meta: {
                detectedYear: searchYear,
                detectedBrand: parts[0]?.VehicleBrand?.name,
                detectedModel: parts[0]?.VehicleModel?.name || parts[0]?.VehicleModel?.series,
                suggestion,
                categoryName: activeCat?.name,
                subcategoryName: activeSubcat?.name,
                partItemName: activeItem?.name
            }
        };
        },
        [`product-search-v4-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, JSON.stringify(params)],
        { revalidate: 300, tags: ["products"] }
    )(params);
}



export async function getCategoryProductCounts(brandId: string, modelId: string) {
    const counts = await prisma.part.groupBy({
        by: ['categoryId'],
        where: {
            OR: [
                { brandId, modelId },
                { isUniversal: true },
                {
                    compatibilities: {
                        some: {
                            brandId,
                            modelId
                        }
                    }
                }
            ]
        },
        _count: {
            id: true
        }
    });

    const countsMap: Record<string, number> = {};
    counts.forEach(c => {
        if (c.categoryId) {
            countsMap[c.categoryId] = c._count.id;
        }
    });

    return countsMap;
}

export async function getNextReferenceNumber() {
    // Kizárólag a saját bontott raktár termékeinek hivatkozási számait nézzük,
    // így a külső B2B partnerek (Iharos stb.) sosem lassítják és nem keverik össze a sorszámokat!
    const parts = await prisma.part.findMany({
        where: {
            productCode: { not: null },
            partner: {
                user: {
                    role: { not: 'PARTNER' }
                }
            }
        },
        select: {
            productCode: true
        }
    });

    const numericCodes = parts
        .map(p => p.productCode!)
        .filter(code => /^\d+$/.test(code))
        .map(code => parseInt(code));

    if (numericCodes.length === 0) {
        return "1000";
    }

    const nextCode = Math.max(...numericCodes) + 1;
    return nextCode.toString();
}

export async function updatePartStock(id: string, newStock: number) {
    if (newStock < 0) throw new Error("A készlet nem lehet negatív!");

    await prisma.part.update({
        where: { id },
        data: { stock: newStock }
    });

    revalidatePath('/admin/inventory');
}

export async function updatePartSku(id: string, sku: string) {
    const cleaned = sku.trim();

    await prisma.part.update({
        where: { id },
        data: { sku: cleaned || null }
    });

    revalidatePath('/admin/inventory');
    return { success: true, sku: cleaned || null };
}

/**
 * Checks if parts with the given SKU already exist in the database.
 * Used for admin real-time warning during product upload.
 */
export async function checkDuplicateSku(sku: string, excludeId?: string) {
    if (!sku || sku.trim().length === 0) return [];

    try {
        const parts = await prisma.part.findMany({
            where: {
                sku: {
                    equals: sku.trim(),
                    mode: 'insensitive'
                },
                ...(excludeId ? { id: { not: excludeId } } : {})
            },
            select: {
                id: true,
                name: true,
                productCode: true,
                sku: true,
                stock: true
            },
            take: 5
        });

        return parts;
    } catch (error) {
        console.error("Error checking duplicate SKU:", error);
        return [];
    }
}

/**
 * Checks if a product with the same name or trio (brand+model+partItem) already exists.
 */
export async function checkDuplicateProduct(name: string, excludeId?: string, brandId?: string, modelId?: string, partItemId?: string) {
    if (!name || name.trim().length < 5) {
        // Even if name is short, we can check by trio if IDs are present
        if (!brandId || !modelId || !partItemId) return [];
    }

    const normalizeName = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
    const targetedName = normalizeName(name);

    try {
        const where: any = {
            ...(excludeId ? { id: { not: excludeId } } : {})
        };

        // Priority 1: Exact Trio Match (Brand + Model + PartItem)
        if (brandId && modelId && partItemId) {
            where.AND = [
                { brandId },
                { modelId },
                { partItemId }
            ];
        } 
        // Priority 2: Brand + Model narrow search
        else if (brandId && modelId) {
            where.brandId = brandId;
            where.modelId = modelId;
        }

        const parts = await prisma.part.findMany({
            where,
            select: {
                id: true,
                name: true,
                productCode: true,
                sku: true,
                stock: true
            },
            take: 20
        });

        // If we found exact trio matches, they are all duplicates
        if (brandId && modelId && partItemId && parts.length > 0) {
            return parts.slice(0, 3);
        }

        // Otherwise, filter in JS for normalized name match
        const duplicates = parts.filter(p => normalizeName(p.name) === targetedName);
        return duplicates.slice(0, 3);
    } catch (error) {
        console.error("Error checking duplicate product:", error);
        return [];
    }
}

export async function getRelatedProducts(
    currentProductId: string, 
    modelId: string | null, 
    brandId: string | null, 
    take: number = 4,
    contextBrandId?: string | null,
    contextModelId?: string | null
) {
    return unstable_cache(
        async (currentProductId: string, modelId: string | null, brandId: string | null, take: number, contextBrandId?: string | null, contextModelId?: string | null) => {
            try {
                // Use contextual IDs if provided, otherwise fallback to primary IDs
                const activeBrandId = contextBrandId || brandId;
                const activeModelId = contextModelId || modelId;

                const products = await prisma.part.findMany({
                    where: {
                        id: { not: currentProductId },
                        stock: { gt: 0 },
                        ...getStorefrontPartFilter(),
                        OR: [
                            // 1. Same primary brand/model
                            {
                                brandId: activeBrandId,
                                OR: [
                                    { modelId: activeModelId },
                                    { isUniversal: true }
                                ]
                            },
                            // 2. Or part is explicitely compatible with the active brand/model
                            ...(activeBrandId && activeModelId ? [{
                                compatibilities: {
                                    some: {
                                        brandId: activeBrandId,
                                        modelId: activeModelId
                                    }
                                }
                            }] : [])
                        ]
                    },
                    take: take,
                    orderBy: [
                        { modelId: 'desc' },
                        { createdAt: 'desc' }
                    ],
                    select: {
                        id: true,
                        name: true,
                        priceGross: true,
                        originalPrice: true,
                        images: true,
                        sku: true,
                        brandId: true,
                        modelId: true,
                        yearFrom: true,
                        yearTo: true
                    }
                });

                const [dbBrands, dbModels, contextBrand, contextModel, allCompats] = await Promise.all([
                    prisma.vehicleBrand.findMany({ where: { id: { in: products.map(p => p.brandId).filter(Boolean) as string[] } } }),
                    prisma.vehicleModel.findMany({ where: { id: { in: products.map(p => p.modelId).filter(Boolean) as string[] } } }),
                    contextBrandId ? prisma.vehicleBrand.findUnique({ where: { id: contextBrandId } }) : Promise.resolve(null),
                    contextModelId ? prisma.vehicleModel.findUnique({ where: { id: contextModelId } }) : Promise.resolve(null),
                    (contextBrandId && contextModelId) ? prisma.partCompatibility.findMany({
                        where: {
                            partId: { in: products.map(p => p.id) },
                            brandId: contextBrandId,
                            modelId: contextModelId
                        }
                    }) : Promise.resolve([])
                ]);
                
                return products.map(p => {
                    let brandName = dbBrands.find(b => b.id === p.brandId)?.name || p.brandId || "";
                    let modelName = dbModels.find(m => m.id === p.modelId)?.name || p.modelId || "";
                    let displayName = p.name;
                    
                    // If context exists, perform contextual name shift for EACH item
                    if (contextBrand && contextModel) {
                        const originalFull = `${brandName} ${modelName}`;
                        
                        // Find if this specific part has context years
                        const compat = allCompats.find(c => c.partId === p.id);
                        let contextYears = "";
                        if (compat) {
                            if (compat.yearFrom && compat.yearTo) {
                                contextYears = `(${compat.yearFrom} - ${compat.yearTo})`;
                            } else if (compat.yearFrom) {
                                contextYears = `(${compat.yearFrom}-től)`;
                            } else if (compat.yearTo) {
                                contextYears = `(${compat.yearTo}-ig)`;
                            }
                        }

                        if (displayName.toLowerCase().includes(originalFull.toLowerCase())) {
                            const regex = new RegExp(originalFull.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                            displayName = displayName.replace(regex, `${contextBrand.name} ${contextModel.name}`);
                        } else if (displayName.toLowerCase().includes(brandName.toLowerCase())) {
                            const regex = new RegExp(brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                            displayName = displayName.replace(regex, contextBrand.name);
                        }
                        
                        // Replace year range in the name
                        if (contextYears) {
                            const yearRegex = /\(\d{4}\s*-\s*\d{4}\)|\(\d{4}-től\)|\(\d{4}-ig\)/g;
                            displayName = displayName.replace(yearRegex, contextYears);
                        }

                        // Shift identification labels too
                        brandName = contextBrand.name;
                        modelName = contextModel.name;
                    }

                    return {
                        ...p,
                        name: displayName,
                        brandName: brandName,
                        modelName: modelName
                    };
                });
            } catch (error) {
                console.error("Error fetching related products:", error);
                return [];
            }
        },
        [`related-products-v3-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, currentProductId, contextBrandId || "", contextModelId || ""], // Include context in cache key
        { revalidate: 3600, tags: ["products"] }
    )(currentProductId, modelId, brandId, take, contextBrandId, contextModelId);
}

/**
 * Fetches part suggestions based on a search query.
 */
export async function getPartSuggestionsAction(query: string) {
    return unstable_cache(
        async (query: string) => {
            if (!query || query.trim().length < 2) return [];

            const expandedQueryWords = expandQueryWithSynonyms(query);

            try {
                // Multi-word AND search with synonym OR expansion
                const where: any = {
                    stock: { gt: 0 },
                    AND: expandedQueryWords.map(forms => ({
                        OR: forms.flatMap(word => [
                            { name: { contains: word, mode: 'insensitive' } },
                            { sku: { contains: word, mode: 'insensitive' } },
                            { productCode: { contains: word, mode: 'insensitive' } },
                            { oemNumbers: { contains: word, mode: 'insensitive' } },
                            { engineCode: { contains: word, mode: 'insensitive' } }
                        ])
                    }))
                };

                const parts = await prisma.part.findMany({
                    where: { ...where, ...getStorefrontPartFilter() },
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        productCode: true,
                        priceGross: true,
                        images: true,
                        oemNumbers: true
                    },
                    take: 20 // Take more to allow better sorting
                });

                // Calculate scores and sort
                const sortedParts = parts.map(p => ({
                    ...p,
                    score: calculateTechnicalScore(p.name, query, p.sku, p.productCode)
                })).sort((a, b) => b.score - a.score).slice(0, 6);

                return sortedParts;
            } catch (error) {
                console.error("Part suggestions error:", error);
                return [];
            }
        },
        [`part-suggestions-v2-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, query],
        { revalidate: 600, tags: ["products"] }
    )(query);
}

export async function getDirectMatchAction(query: string) {
    return unstable_cache(
        async (query: string) => {
            if (!query || query.trim().length < 3) return null;

            const cleanQuery = query.trim();
            const simplifiedQuery = cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, "");

            try {
                // 1. First try strict matches (exactly as typed)
                const strictMatch = await prisma.part.findFirst({
                    where: {
                        stock: { gt: 0 },
                        ...getStorefrontPartFilter(),
                        OR: [
                            { sku: { equals: cleanQuery, mode: 'insensitive' } },
                            { productCode: { equals: cleanQuery, mode: 'insensitive' } }
                        ]
                    },
                    select: { id: true }
                });

                if (strictMatch) return strictMatch.id;

                // 2. Try simplified match (no hyphens/spaces) for SKU or ProductCode
                // This handles cases like searching for "1062" when it's "10-62" in DB or vice versa
                // Note: Prisma doesn't have a direct 'simplified' DB index here usually, 
                // so we do a slightly broader search and filter
                const candidateParts = await prisma.part.findMany({
                    where: {
                        stock: { gt: 0 },
                        ...getStorefrontPartFilter(),
                        OR: [
                            { sku: { contains: simplifiedQuery, mode: 'insensitive' } },
                            { productCode: { contains: simplifiedQuery, mode: 'insensitive' } }
                        ]
                    },
                    select: { id: true, sku: true, productCode: true },
                    take: 10
                });

                const fuzzyStrictMatch = candidateParts.find(p => {
                    const sSku = p.sku?.toLowerCase().replace(/[^a-z0-9]/g, "");
                    const sCode = p.productCode?.toLowerCase().replace(/[^a-z0-9]/g, "");
                    return sSku === simplifiedQuery || sCode === simplifiedQuery;
                });

                return fuzzyStrictMatch?.id || null;

            } catch (error) {
                console.error("Direct match check error:", error);
                return null;
            }
        },
        [`direct-match-v2-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, query],
        { revalidate: 3600, tags: ["search"] }
    )(query);
}
export const getProductMetadataAction = cache(async (idOrSku: string) => {
    return unstable_cache(
        async (idOrSku: string) => {
            let dbPart = await prisma.part.findUnique({
                where: { id: idOrSku },
                select: {
                    id: true,
                    name: true,
                    description: true,
                    images: true,
                    sku: true,
                    condition: true,
                    partnerId: true,
                    priceGross: true,
                    originalPrice: true,
                    VehicleBrand: { select: { name: true } },
                    VehicleModel: { select: { name: true } }
                }
            });

            if (!dbPart) {
                dbPart = await prisma.part.findFirst({
                    where: {
                        OR: [
                            { sku: { equals: idOrSku, mode: 'insensitive' } },
                            { sku: { contains: idOrSku, mode: 'insensitive' } },
                            { productCode: { equals: idOrSku, mode: 'insensitive' } },
                            { productCode: { contains: idOrSku, mode: 'insensitive' } }
                        ]
                    },
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        images: true,
                        sku: true,
                        condition: true,
                        partnerId: true,
                        priceGross: true,
                        originalPrice: true,
                        VehicleBrand: { select: { name: true } },
                        VehicleModel: { select: { name: true } }
                    }
                });
            }

            if (!dbPart || (!isIharosStorefrontEnabled() && dbPart.partnerId === IHAROS_PARTNER_ID)) return null;

            return {
                dbPart: {
                    id: dbPart.id,
                    name: dbPart.name,
                    description: dbPart.description,
                    images: dbPart.images,
                    sku: dbPart.sku,
                    condition: dbPart.condition,
                    partnerId: dbPart.partnerId
                },
                brandName: dbPart.VehicleBrand?.name || "",
                modelName: dbPart.VehicleModel?.name || "",
            };
        },
        [`prod-meta-v6-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, idOrSku],
        { revalidate: 86400, tags: ["products"] }
    )(idOrSku);
});

export const getProductPageDataAction = cache(async (idOrSku: string) => {
    return unstable_cache(
        async (idOrSku: string) => {
            let dbPart = await prisma.part.findUnique({
                where: { id: idOrSku },
                include: {
                    VehicleBrand: true,
                    VehicleModel: true,
                    PartCategory: true,
                    PartSubcategory: true,
                    PartItem: true,
                    reservations: {
                        where: { expiresAt: { gt: new Date() } }
                    }
                }
            });

            if (!dbPart) {
                dbPart = await prisma.part.findFirst({
                    where: {
                        OR: [
                            { sku: { equals: idOrSku, mode: 'insensitive' } },
                            { sku: { contains: idOrSku, mode: 'insensitive' } },
                            { productCode: { equals: idOrSku, mode: 'insensitive' } },
                            { productCode: { contains: idOrSku, mode: 'insensitive' } }
                        ]
                    },
                    include: {
                        VehicleBrand: true,
                        VehicleModel: true,
                        PartCategory: true,
                        PartSubcategory: true,
                        PartItem: true,
                        reservations: {
                            where: { expiresAt: { gt: new Date() } }
                        }
                    }
                });
            }

            if (!dbPart || (!isIharosStorefrontEnabled() && dbPart.partnerId === IHAROS_PARTNER_ID)) return null;

            return {
                dbPart,
                brandObj: dbPart.VehicleBrand,
                modelObj: dbPart.VehicleModel,
                categoryObj: dbPart.PartCategory,
                subcategoryObj: dbPart.PartSubcategory,
                partItemObj: dbPart.PartItem
            };
        },
        [`product-page-data-v4-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, idOrSku],
        { revalidate: 86400, tags: ["products", `part-${idOrSku}`] }
    )(idOrSku);
});

export const getProductCompatibilitiesAction = cache(async (partId: string) => {
    return unstable_cache(
        async (partId: string) => {
            const compatibilities = await prisma.partCompatibility.findMany({
                where: { partId },
                include: {
                    VehicleModel: {
                        include: {
                            VehicleBrand: true
                        }
                    }
                }
            });

            return compatibilities.map(comp => ({
                ...comp,
                brandName: comp.VehicleModel?.VehicleBrand?.name || "Ismeretlen",
                modelName: comp.VehicleModel?.name || "Ismeretlen"
            }));
        },
        ["product-compatibilities", partId],
        { revalidate: 3600, tags: ["products"] }
    )(partId);
});

/**
 * Consolidated fetcher for the category products page to eliminate waterfall loading.
 */
export async function getCategoryPageDataAction(params: {
    brandId: string;
    modelId: string;
    categoryId: string;
    subcatSlug?: string | null;
    partItemSlug?: string | null;
    year?: number | null;
    page?: number;
    sortBy?: string;
}) {
    return unstable_cache(
        async (params) => {
            const { brandId, modelId, categoryId, subcatSlug, partItemSlug, year, page = 0, sortBy = 'newest' } = params;
            const perPage = 24;

            // Step 1: Parallelize metadata fetching
            const [subcategories, currentSubcatObj, currentPartItemObj] = await Promise.all([
                getActiveSubcategoriesForModelAction(brandId, modelId, categoryId),
                subcatSlug ? prisma.partSubcategory.findFirst({ 
                    where: { slug: subcatSlug, categoryId: categoryId }, 
                    select: { id: true, slug: true } 
                }) : Promise.resolve(null),
                partItemSlug ? prisma.partItem.findFirst({ 
                    where: { slug: partItemSlug }, 
                    select: { id: true, slug: true } 
                }) : Promise.resolve(null)
            ]);

            // Step 2: If we have a subcategory, fetch the active items for the sidebar in parallel with the products
            // But we need to be careful about waterfalls. 
            // We'll fetch the items for the sidebar separately or just use a combined fetch.
            
            const [activeItems, productsResponse] = await Promise.all([
                currentSubcatObj ? getActivePartItemsForModelAction(brandId, modelId, currentSubcatObj.id) : Promise.resolve([]),
                getSearchProducts({
                    brand: brandId,
                    model: modelId,
                    category: categoryId,
                    subcategory: currentSubcatObj?.id,
                    partItem: currentPartItemObj?.id,
                    year: year || undefined,
                    take: perPage,
                    skip: page * perPage,
                    sortBy
                })
            ]);

            return {
                subcategories,
                activeItems,
                initialProducts: productsResponse.parts,
                totalCount: productsResponse.total,
                page,
                perPage
            };
        },
        [`category-page-data-v6-${isIharosStorefrontEnabled() ? "b2b1" : "b2b0"}`, JSON.stringify(params)],
        { revalidate: 3600, tags: ["automotive", "parts", "categories", "products"] }
    )(params);
}
