"use server";

import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getStorefrontPartFilter, isIharosStorefrontEnabled } from "@/lib/b2b";

function getB2BCacheSuffix() {
    return isIharosStorefrontEnabled() ? "b2b1" : "b2b0";
}

export async function getBrandsAction() {
    return unstable_cache(
        async () => {
            try {
                // To avoid slow Postgres Seq Scans from OR + relation SOME queries,
                // we break it down into direct index scans and combine in JS.
                
                const partFilter = getStorefrontPartFilter();
                // 1 & 2. Parallel index scans for active brand IDs
                const [directBrands, compatBrands] = await Promise.all([
                    prisma.part.findMany({
                        where: { stock: { gt: 0 }, brandId: { not: null }, modelId: { not: null }, ...partFilter },
                        distinct: ['brandId'],
                        select: { brandId: true }
                    }),
                    prisma.partCompatibility.findMany({
                        where: { part: { stock: { gt: 0 }, ...partFilter } },
                        distinct: ['brandId'],
                        select: { brandId: true }
                    })
                ]);

                const activeBrandIds = new Set([
                    ...directBrands.map(p => p.brandId),
                    ...compatBrands.map(p => p.brandId)
                ].filter(Boolean) as string[]);

                if (activeBrandIds.size === 0) return [];

                const activeBrands = await prisma.vehicleBrand.findMany({
                    where: { 
                        id: { in: Array.from(activeBrandIds) },
                        hidden: false 
                    },
                    select: { id: true, name: true, slug: true, logo: true },
                    orderBy: { name: 'asc' }
                });
                
                return activeBrands;
            } catch (error) {
                console.error("CRITICAL: getBrandsAction failed in production environment:", error);
                return []; 
            }
        },
        [`getBrandsAction-cache-v7-${getB2BCacheSuffix()}`],
        { revalidate: 3600, tags: ['vehicle-brands', 'parts'] }
    )();
}

export async function getModelsByBrandAction(brandId: string) {
    if (!brandId) return [];
    
    return unstable_cache(
        async () => {
            try {
                const partFilter = getStorefrontPartFilter();
                // 1 & 2. Parallel index scans for active models of this brand
                const [directModels, compatModels] = await Promise.all([
                    prisma.part.findMany({
                        where: { brandId: brandId, stock: { gt: 0 }, modelId: { not: null }, ...partFilter },
                        distinct: ['modelId'],
                        select: { modelId: true }
                    }),
                    prisma.partCompatibility.findMany({
                        where: { brandId: brandId, part: { stock: { gt: 0 }, ...partFilter } },
                        distinct: ['modelId'],
                        select: { modelId: true }
                    })
                ]);

                const activeModelIds = new Set([
                    ...directModels.map(p => p.modelId),
                    ...compatModels.map(p => p.modelId)
                ].filter(Boolean) as string[]);

                if (activeModelIds.size === 0) return [];

                const activeModels = await prisma.vehicleModel.findMany({
                    where: { 
                        id: { in: Array.from(activeModelIds) } 
                    },
                    select: { 
                        id: true, 
                        name: true, 
                        slug: true,
                        series: true 
                    },
                    orderBy: { name: 'asc' }
                });

                return activeModels;
            } catch (error) {
                console.error(`ERROR: getModelsByBrandAction failed for brandId ${brandId} in Vercel environment:`, error);
                return [];
            }
        },
        [`getModelsByBrandAction-cache-v4-${getB2BCacheSuffix()}-${brandId}`],
        { revalidate: 3600, tags: [`vehicle-models-${brandId}`, 'parts'] }
    )();
}

export async function getActivePartOptionsAction(brandId?: string, modelId?: string) {
    return unstable_cache(
        async () => {
            try {
                let parts: { partItemId: string | null }[] = [];
                
                const partFilter = getStorefrontPartFilter();
                if (brandId || modelId) {
                    const [directParts, compatParts] = await Promise.all([
                        prisma.part.findMany({
                            where: {
                                stock: { gt: 0 },
                                partItemId: { not: null },
                                brandId: brandId || undefined,
                                modelId: modelId || undefined,
                                ...partFilter
                            },
                            distinct: ['partItemId'],
                            select: { partItemId: true }
                        }),
                        prisma.partCompatibility.findMany({
                            where: {
                                brandId: brandId || undefined,
                                modelId: modelId || undefined,
                                part: { stock: { gt: 0 }, partItemId: { not: null }, ...partFilter }
                            },
                            select: { part: { select: { partItemId: true } } }
                        })
                    ]);

                    parts = [
                        ...directParts,
                        ...compatParts.map(pc => pc.part)
                    ];
                } else {
                    parts = await prisma.part.findMany({
                        where: { stock: { gt: 0 }, partItemId: { not: null }, ...partFilter },
                        distinct: ['partItemId'],
                        select: { partItemId: true }
                    });
                }

                const activePartItemIds = Array.from(new Set(parts.map(p => p.partItemId).filter(Boolean) as string[]));

                if (activePartItemIds.length === 0) return [];

                const activePartItems = await prisma.partItem.findMany({
                    where: {
                        id: { in: activePartItemIds }
                    },
                    include: {
                        PartSubcategory: {
                            include: {
                                PartCategory: true
                            }
                        }
                    },
                    orderBy: { name: 'asc' }
                });

                return activePartItems.map(item => {
                    const combinedKeywords = [
                        ...(item.keywords || []),
                        ...(item.PartSubcategory?.keywords || []),
                        ...(item.PartSubcategory?.PartCategory?.keywords || []),
                        item.PartSubcategory?.name,
                        item.PartSubcategory?.PartCategory?.name
                    ].filter((k, i, self) => k && self.indexOf(k) === i); 

                    return {
                        value: item.id,
                        label: item.name,
                        group: item.PartSubcategory.PartCategory.name || "Egyéb",
                        slug: item.slug,
                        subcatSlug: item.PartSubcategory.slug,
                        categorySlug: item.PartSubcategory.PartCategory.slug,
                        keywords: combinedKeywords
                    };
                });
            } catch (error) {
                console.error("ERROR: getActivePartOptionsAction failed.", error);
                return [];
            }
        },
        [`getActivePartOptionsAction-cache-v4-${getB2BCacheSuffix()}-${brandId || 'all'}-${modelId || 'all'}`],
        { revalidate: 3600, tags: ['vehicle-part-options', 'parts'] }
    )();
}

export async function getActiveCategoriesForModelAction(brandId: string, modelId: string) {
    return unstable_cache(
        async () => {
            try {
                const partFilter = getStorefrontPartFilter();
                const [allCategories, directCategories, compatCategories] = await Promise.all([
                    prisma.partCategory.findMany({
                        orderBy: { name: 'asc' },
                        select: { id: true, name: true, slug: true, iconName: true }
                    }),
                    prisma.part.findMany({
                        where: { stock: { gt: 0 }, brandId, modelId, categoryId: { not: null }, ...partFilter },
                        distinct: ['categoryId'],
                        select: { categoryId: true }
                    }),
                    prisma.partCompatibility.findMany({
                        where: { brandId, modelId, part: { stock: { gt: 0 }, categoryId: { not: null }, ...partFilter } },
                        select: { part: { select: { categoryId: true } } }
                    })
                ]);

                const activeIds = new Set([
                    ...directCategories.map(c => c.categoryId),
                    ...compatCategories.map(c => c.part.categoryId)
                ].filter(Boolean) as string[]);

                let sortedCategories = allCategories.sort((a, b) => a.name.localeCompare(b.name, 'hu'));
                const filteredCategories = sortedCategories.filter(cat => activeIds.has(cat.id));
                
                return filteredCategories.map(cat => ({
                    ...cat,
                    hasProducts: true
                }));
            } catch (error) {
                console.error("ERROR: getActiveCategoriesForModelAction failed:", error);
                return [];
            }
        },
        [`getActiveCategoriesForModelAction-cache-v4-${getB2BCacheSuffix()}-${brandId}-${modelId}`],
        { revalidate: 3600, tags: [`vehicle-categories-${brandId}-${modelId}`, 'parts'] }
    )();
}

export async function getActiveSubcategoriesForModelAction(brandId: string, modelId: string, categoryId: string) {
    return unstable_cache(
        async () => {
            try {
                const partFilter = getStorefrontPartFilter();
                const [directSubcats, compatSubcats] = await Promise.all([
                    prisma.part.findMany({
                        where: { stock: { gt: 0 }, brandId, modelId, categoryId, subcategoryId: { not: null }, ...partFilter },
                        distinct: ['subcategoryId'],
                        select: { subcategoryId: true }
                    }),
                    prisma.partCompatibility.findMany({
                        where: { brandId, modelId, part: { stock: { gt: 0 }, categoryId, subcategoryId: { not: null }, ...partFilter } },
                        select: { part: { select: { subcategoryId: true } } }
                    })
                ]);

                const activeIds = new Set([
                    ...directSubcats.map(s => s.subcategoryId),
                    ...compatSubcats.map(s => s.part.subcategoryId)
                ].filter(Boolean) as string[]);

                if (activeIds.size === 0) return [];

                const activeSubcats = await prisma.partSubcategory.findMany({
                    where: { id: { in: Array.from(activeIds) } },
                    select: { id: true, name: true, slug: true },
                    orderBy: { name: 'asc' }
                });

                return activeSubcats;
            } catch (error) {
                console.error("ERROR: getActiveSubcategoriesForModelAction failed:", error);
                return [];
            }
        },
        [`getActiveSubcategoriesForModelAction-cache-v4-${getB2BCacheSuffix()}-${brandId}-${modelId}-${categoryId}`],
        { revalidate: 3600, tags: [`vehicle-subcategories-${brandId}-${modelId}-${categoryId}`, 'parts'] }
    )();
}

export async function getActivePartItemsForModelAction(brandId: string, modelId: string, subcategoryId: string) {
    return unstable_cache(
        async () => {
            try {
                const partFilter = getStorefrontPartFilter();
                const [directItems, compatItems] = await Promise.all([
                    prisma.part.findMany({
                        where: { stock: { gt: 0 }, brandId, modelId, subcategoryId, partItemId: { not: null }, ...partFilter },
                        distinct: ['partItemId'],
                        select: { partItemId: true }
                    }),
                    prisma.partCompatibility.findMany({
                        where: { brandId, modelId, part: { stock: { gt: 0 }, subcategoryId, partItemId: { not: null }, ...partFilter } },
                        select: { part: { select: { partItemId: true } } }
                    })
                ]);

                const activeIds = new Set([
                    ...directItems.map(i => i.partItemId),
                    ...compatItems.map(i => i.part.partItemId)
                ].filter(Boolean) as string[]);

                if (activeIds.size === 0) return [];

                const activeItems = await prisma.partItem.findMany({
                    where: { id: { in: Array.from(activeIds) } },
                    select: { id: true, name: true, slug: true },
                    orderBy: { name: 'asc' }
                });

                return activeItems;
            } catch (error) {
                console.error("ERROR: getActivePartItemsForModelAction failed:", error);
                return [];
            }
        },
        [`getActivePartItemsForModelAction-cache-v4-${getB2BCacheSuffix()}-${brandId}-${modelId}-${subcategoryId}`],
        { revalidate: 3600, tags: [`vehicle-partitems-${brandId}-${modelId}-${subcategoryId}`, 'parts'] }
    )();
}

export async function getBrandBySlugAction(brandSlug: string) {
    if (!brandSlug) return null;
    return unstable_cache(
        async () => {
            return prisma.vehicleBrand.findUnique({
                where: { slug: brandSlug },
                select: { id: true, name: true, slug: true, logo: true }
            });
        },
        [`brand-by-slug-v1-${brandSlug}`],
        { revalidate: 3600, tags: ['vehicle-brands', 'parts'] }
    )();
}

export async function getBrandAndModelBySlugAction(brandSlug: string, modelSlug: string) {
    if (!brandSlug || !modelSlug) return { brand: null, model: null };
    return unstable_cache(
        async () => {
            const brand = await prisma.vehicleBrand.findUnique({
                where: { slug: brandSlug },
                select: { id: true, name: true, slug: true, logo: true }
            });
            if (!brand) return { brand: null, model: null };
            const model = await prisma.vehicleModel.findFirst({
                where: { slug: modelSlug, brandId: brand.id },
                select: { id: true, name: true, slug: true, series: true, brandId: true }
            });
            return { brand, model };
        },
        [`brand-model-by-slug-v1-${brandSlug}-${modelSlug}`],
        { revalidate: 3600, tags: ['vehicle-brands', `vehicle-models-${brandSlug}`] }
    )();
}

export async function getCategoryBySlugAction(categorySlug: string) {
    if (!categorySlug) return null;
    return unstable_cache(
        async () => {
            return prisma.partCategory.findUnique({
                where: { slug: categorySlug },
                select: { id: true, name: true, slug: true, iconName: true }
            });
        },
        [`category-by-slug-v1-${categorySlug}`],
        { revalidate: 3600, tags: ['categories'] }
    )();
}

export async function getVehicleSelectorDataAction() {
    try {
        const brands = await getBrandsAction();
        return { brands, modelsMap: {} };
    } catch (error) {
        console.error("ERROR: getVehicleSelectorDataAction failed:", error);
        return { brands: [], modelsMap: {} };
    }
}
