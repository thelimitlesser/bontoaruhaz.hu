export const revalidate = 3600;
export const dynamicParams = true;
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getBrandAndModelBySlugAction, getCategoryBySlugAction } from "@/app/actions/vehicle";
import { CategoryProductsContent } from "@/components/category-products-content";
import { getCategoryPageDataAction } from "@/app/actions/product";
import type { Metadata } from 'next';

export async function generateStaticParams() {
    // On-demand ISR: Vercel CDN caches category pages on first visit
    return [];
}

export async function generateMetadata({ 
    params
}: { 
    params: Promise<{ brandSlug: string; modelSlug: string; categoryPath: string[] }>;
}): Promise<Metadata> {
    try {
        const { brandSlug, modelSlug, categoryPath } = await params;

        const categorySlug = categoryPath[0];
        const subcatSlug = categoryPath[1];
        const partItemSlug = categoryPath[2];

        const [{ brand, model }, category] = await Promise.all([
            getBrandAndModelBySlugAction(brandSlug, modelSlug),
            getCategoryBySlugAction(categorySlug)
        ]);

        if (!brand || !model || !category) {
            return { 
                title: 'Alkatrészek keresése | Bontóáruház',
                description: 'Válogasson minőségi bontott autóalkatrészeink közül. Keressen márka, modell vagy kategória alapján garanciával.'
            };
        }

        // Try to find subcategory and part item for more specific SEO
        const subcat = subcatSlug 
            ? await prisma.partSubcategory.findFirst({ where: { slug: subcatSlug, categoryId: category.id } })
            : null;
        
        const partItem = (partItemSlug && subcat)
            ? await prisma.partItem.findFirst({ where: { slug: partItemSlug, subcategoryId: subcat.id } })
            : null;

        const mainTerm = partItem?.name || subcat?.name || category.name;
        const title = `Bontott ${brand.name} ${model.name} ${mainTerm} Alkatrészek | Bontóáruház`;
        const description = `Válogass minőségi bontott ${brand.name} ${model.name} ${mainTerm} alkatrészek közül. 14 napos garancia, gyors kiszállítás és megbízható minőség Seregélyesről.`;

        return {
            title,
            description,
            openGraph: {
                title,
                description,
                type: 'website',
                locale: 'hu_HU',
                images: brand.logo ? [brand.logo] : [],
            }
        };
    } catch (error) {
        console.error("SEO Metadata Error:", error);
        return {
            title: 'Minőségi Bontott Autóalkatrészek | Bontóáruház',
            description: 'Találja meg a tökéletes bontott alkatrészt autójához Seregélyes legnagyobb raktárkészletéből. 14 napos garancia és gyors házhozszállítás minden alkatrészre.'
        };
    }
}

export default async function CategoryProductsPage({ 
    params
}: { 
    params: Promise<{ brandSlug: string; modelSlug: string; categoryPath: string[] }>;
}) {
    const { brandSlug, modelSlug, categoryPath } = await params;

    const categorySlug = categoryPath[0];
    const subcatSlug = categoryPath[1];
    const partItemSlug = categoryPath[2];

    const [{ brand, model }, category] = await Promise.all([
        getBrandAndModelBySlugAction(brandSlug, modelSlug),
        getCategoryBySlugAction(categorySlug)
    ]);

    if (!brand || !model || !category) {
        notFound();
    }

    // Default ISR page data (query-param filters like year/sortBy/page are handled client-side in CategoryProductsContent)
    const pageData = await getCategoryPageDataAction({
        brandId: brand.id,
        modelId: model.id,
        categoryId: category.id,
        subcatSlug,
        partItemSlug,
        year: null,
        page: 0,
        sortBy: "newest"
    });

    return (
        <div className="min-h-screen font-[family-name:var(--font-geist-sans)]">
            <div className="min-h-[800px] flex flex-col">
                <Suspense fallback={<div className="min-h-screen pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto w-full" />}>
                    <CategoryProductsContent 
                        params={{
                            brandSlug,
                            modelSlug,
                            categoryPath
                        }} 
                        brand={brand}
                        model={model}
                        category={category}
                        initialData={pageData}
                    />
                </Suspense>
            </div>
        </div>
    );
}

