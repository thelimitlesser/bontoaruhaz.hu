export const revalidate = 3600;
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveCategoriesForModelAction } from "@/app/actions/vehicle";
import { ArrowRight, Search, PlusCircle } from "lucide-react";
import { getCategoryIcon } from "@/utils/icon-mapping";
import { Navbar } from "@/components/navbar";
import { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ brandSlug: string; modelSlug: string }> }): Promise<Metadata> {
    const { brandSlug, modelSlug } = await params;
    const brand = await prisma.vehicleBrand.findUnique({ where: { slug: brandSlug } });
    const model = await prisma.vehicleModel.findFirst({ where: { slug: modelSlug, brandId: brand?.id } });

    if (!brand || !model) return { title: "Modell nem található" };

    const title = `Bontott ${brand.name} ${model.name} alkatrészek kategóriák szerint | Bontóáruház`;
    const description = `Válogass kategóriák szerint a bontott ${brand.name} ${model.name} alkatrészek között. Karosszéria, motor, futómű és minden egyéb egy helyen.`;

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            images: [brand.logo],
        }
    };
}

export default async function ModelCategoryPage({ params }: { params: Promise<{ brandSlug: string; modelSlug: string }> }) {
    const { brandSlug, modelSlug } = await params;

    const brand = await prisma.vehicleBrand.findUnique({ where: { slug: brandSlug } });
    const model = await prisma.vehicleModel.findFirst({ where: { slug: modelSlug, brandId: brand?.id } });

    if (!brand || !model) {
        notFound();
    }

    const categories = await getActiveCategoriesForModelAction(brand.id, model.id);
    
    const filteredCategories = categories.map(cat => ({
        ...cat,
        icon: getCategoryIcon(cat.iconName)
    }));

    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": `Bontott ${brand.name} ${model.name} alkatrészek`,
        "description": `Kategóriánkénti bontott alkatrész válogatás ${brand.name} ${model.name} gépjárműhöz.`,
        "url": `https://bontoaruhaz.hu/brand/${brand.slug}/${model.slug}`,
        "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": filteredCategories.length,
            "itemListElement": filteredCategories.map((cat, index) => ({
                "@type": "ListItem",
                "position": index + 1,
                "name": `${cat.name} alkatrészek`,
                "url": `https://bontoaruhaz.hu/brand/${brand.slug}/${model.slug}/${cat.slug}`
            }))
        }
    };

    return (
        <div className="min-h-screen font-[family-name:var(--font-geist-sans)]">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <Navbar />

            <main className="pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto">

                {/* Navigation / Breadcrumb */}
                <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 mb-4 font-bold uppercase tracking-wide">
                    <Link href="/" className="hover:text-black transition-colors shrink-0">KEZDŐLAP</Link>
                    <span className="shrink-0 text-gray-400">/</span>
                    <Link href={`/brand/${brand.slug}`} className="hover:text-black transition-colors font-bold text-gray-600 shrink-0">
                        {brand.name}
                    </Link>
                    <span className="shrink-0 text-gray-400">/</span>
                    <span className="text-[var(--color-primary)] font-extrabold shrink-0">{model.name}</span>
                </div>

                <div className="mb-8">
                    <h1 className="text-2xl sm:text-4xl font-black text-gray-900 uppercase tracking-tighter leading-none">
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400">
                            {brand.name} {model.name}
                        </span>{" "}
                        ALKATRÉSZEK
                    </h1>
                    <p className="mt-2 text-gray-700 text-sm md:text-base font-semibold max-w-2xl">
                        Válaszd ki az alkatrész kategóriát a kereséshez.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                    {filteredCategories.map((cat) => {
                        const Icon = cat.icon;
                        return (
                            <Link
                                key={cat.id}
                                href={`/brand/${brand.slug}/${model.slug}/${cat.slug}`}
                                className="group relative overflow-hidden bg-white/90 backdrop-blur-sm border border-orange-400/45 hover:border-orange-500 rounded-2xl p-5 md:px-6 md:py-5 shadow-[0_4px_14px_-4px_rgba(249,115,22,0.12)] hover:shadow-[0_16px_32px_-8px_rgba(249,115,22,0.48)] transition-all duration-500 ease-out hover:-translate-y-1.5 active:scale-95"
                            >
                                {/* Top Orange Notch Accent */}
                                <span
                                    aria-hidden="true"
                                    className="absolute top-0 left-1/2 -translate-x-1/2 w-14 h-1.5 rounded-b-full bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600 transition-all duration-500 group-hover:w-24 group-hover:opacity-0 z-20"
                                />

                                {/* Liquid Radial Color-Fill Animation from Top Notch */}
                                <span
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 [clip-path:circle(0%_at_50%_0%)] group-hover:[clip-path:circle(165%_at_50%_0%)] transition-[clip-path] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] z-0"
                                />

                                {/* Subtle Diagonal Light Sheen on Hover */}
                                <span
                                    aria-hidden="true"
                                    className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-12 z-10 pointer-events-none"
                                />

                                <div className="relative z-10 flex items-center gap-4">
                                    <Icon className="w-10 h-10 shrink-0 text-[var(--color-primary)] group-hover:text-white opacity-90 group-hover:opacity-100 transition-all duration-300 group-hover:scale-110" strokeWidth={1.5} />
                                    <span className="text-base font-bold text-gray-900 group-hover:text-white transition-colors duration-300 leading-tight uppercase tracking-tight">
                                        {cat.name}
                                    </span>
                                </div>
                            </Link>
                        );
                    })}

                    {/*"Not found" LAST CARD */}
                    <Link
                        href="/#kereso" 
                        className="group bg-white border border-dashed border-[var(--color-primary)]/40 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 rounded-xl p-4 md:px-5 md:py-4 transition-all duration-200 flex items-center gap-4 active:scale-[0.98]" 
                    >
                        <Search className="w-10 h-10 shrink-0 text-[var(--color-primary)] opacity-80 group-hover:opacity-100 transition-all duration-300 group-hover:scale-110" strokeWidth={2} />
                        <h3 className="font-black text-[var(--color-primary)] text-base leading-tight uppercase">
                            NEM TALÁLOD?
                        </h3>
                    </Link>
                </div>

                {/* Trust Badges */}
                <div className="mt-20 border-t border-gray-200 pt-10 grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                    <div className="flex flex-col gap-2 items-center text-center">
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-[var(--color-primary)]" />
                            <span className="text-sm font-black text-[#1a1a1a] uppercase tracking-wider">14 Nap Garancia</span>
                        </div>
                        <p className="text-xs text-gray-500 font-medium">Minden alkatrészre pénzvisszafizetési garanciát vállalunk.</p>
                    </div>
                    <div className="flex flex-col gap-2 items-center text-center">
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-orange-500" />
                            <span className="text-sm font-black text-[#1a1a1a] uppercase tracking-wider">Gyors szállítás</span>
                        </div>
                        <p className="text-xs text-gray-500 font-medium">1-3 napon belüli szállítás az ország egész területén.</p>
                    </div>
                </div>

            </main>
        </div>
    );
}
