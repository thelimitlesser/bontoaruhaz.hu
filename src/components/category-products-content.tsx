"use client";

import { useState, useEffect, useRef, Suspense, useCallback } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { getActiveSubcategoriesForModelAction, getActivePartItemsForModelAction } from "@/app/actions/vehicle";
import { Filter, ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { getSearchProducts } from "@/app/actions/product";

function CategorySearchParamsBridge({
    onChange,
}: {
    onChange: (params: {
        page: number;
        year: string;
        sort: string;
        legacySubcat: string | null;
        legacyItem: string | null;
        rawQuery: string;
    }) => void;
}) {
    const searchParams = useSearchParams();
    const rawQuery = searchParams.toString();

    useEffect(() => {
        const pageStr = searchParams.get("page");
        const parsedPage = pageStr ? parseInt(pageStr, 10) : 1;
        onChange({
            page: Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage,
            year: searchParams.get("year") || "",
            sort: searchParams.get("sortBy") || "newest",
            legacySubcat: searchParams.get("subcat"),
            legacyItem: searchParams.get("item"),
            rawQuery,
        });
    }, [rawQuery, searchParams, onChange]);

    return null;
}

export function CategoryProductsContent({ 
    params,
    brand,
    model,
    category,
    initialData
}: { 
    params: { brandSlug: string; modelSlug: string; categoryPath: string[] };
    brand: any;
    model: any;
    category: any;
    initialData: {
        subcategories: any[];
        activeItems: any[];
        initialProducts: any[];
        totalCount: number;
        page: number;
        perPage: number;
    };
}) {
    const { brandSlug, modelSlug, categoryPath } = params;
    const categorySlug = categoryPath[0];
    const subcatSlug = categoryPath[1] || null;
    const partItemSlug = categoryPath[2] || null;

    const router = useRouter();

    // Filters synced from URL query params via <Suspense>-isolated bridge so the full product grid renders in static/ISR HTML!
    const [urlPage, setUrlPage] = useState(1);
    const [urlYear, setUrlYear] = useState("");
    const [urlSort, setUrlSort] = useState("newest");
    const [rawQueryString, setRawQueryString] = useState("");

    const handleUrlParamsChange = useCallback((next: {
        page: number;
        year: string;
        sort: string;
        legacySubcat: string | null;
        legacyItem: string | null;
        rawQuery: string;
    }) => {
        if (next.legacySubcat || next.legacyItem) {
            let newPath = `/brand/${brandSlug}/${modelSlug}/${categorySlug}`;
            if (next.legacySubcat) newPath += `/${next.legacySubcat}`;
            if (next.legacyItem) newPath += `/${next.legacyItem}`;

            const newParams = new URLSearchParams();
            if (next.year) newParams.set("year", next.year);
            if (next.sort && next.sort !== "newest") newParams.set("sortBy", next.sort);
            if (next.page > 1) newParams.set("page", next.page.toString());

            const qs = newParams.toString();
            router.replace(qs ? `${newPath}?${qs}` : newPath);
            return;
        }

        setUrlPage(next.page);
        setUrlYear(next.year);
        setUrlSort(next.sort);
        setRawQueryString(next.rawQuery);
    }, [brandSlug, modelSlug, categorySlug, router]);

    const [realProducts, setRealProducts] = useState<any[]>(initialData.initialProducts);
    const [totalCount, setTotalCount] = useState(initialData.totalCount);
    const [currentPage, setCurrentPage] = useState(initialData.page);
    const [isLoading, setIsLoading] = useState(false);
    
    // Local state for the input field to avoid lag, but sync to URL on change/blur
    const [localYear, setLocalYear] = useState(urlYear);
    
    // Active filters state
    const [activeSubcategories, setActiveSubcategories] = useState<any[]>(initialData.subcategories);
    const [activePartItems, setActivePartItems] = useState<any[]>(initialData.activeItems);

    const isFirstRender = useRef(true);
    const prevParamsKey = useRef(`${subcatSlug}-${partItemSlug}--1-newest`);

    // Sync local year input with URL
    useEffect(() => {
        setLocalYear(urlYear);
    }, [urlYear]);

    // Update state if initialData changes (server-side navigation between categories/subcategories)
    useEffect(() => {
        if (initialData) {
            setActiveSubcategories(initialData.subcategories);
            setActivePartItems(initialData.activeItems);
            if (!urlYear && urlPage === 1 && urlSort === "newest") {
                setRealProducts(initialData.initialProducts);
                setTotalCount(initialData.totalCount);
                setCurrentPage(initialData.page);
                prevParamsKey.current = `${subcatSlug}-${partItemSlug}-${urlYear}-${urlPage}-${urlSort}`;
            }
        }
    }, [initialData]);

    // Fetch active subcategories - Only if NOT the first render or if brand/model changes
    useEffect(() => {
        if (isFirstRender.current) return;
        
        const fetchSubcats = async () => {
            if (category?.id) {
                const subcats = await getActiveSubcategoriesForModelAction(brand.id, model.id, category.id);
                setActiveSubcategories(subcats || []);
            }
        };
        fetchSubcats();
    }, [brand.id, model.id, category?.id]);

    // Fetch active part items when subcategory changes - Only if NOT first render
    useEffect(() => {
        if (isFirstRender.current) return;

        const fetchItems = async () => {
            if (subcatSlug && activeSubcategories.length > 0) {
                const subcat = activeSubcategories.find(s => s.slug === subcatSlug);
                if (subcat) {
                    const items = await getActivePartItemsForModelAction(brand.id, model.id, subcat.id);
                    setActivePartItems(items || []);
                }
            } else {
                setActivePartItems([]);
            }
        };
        fetchItems();
    }, [brand.id, model.id, subcatSlug, activeSubcategories]);

    const currentSubcategory = subcatSlug ? activeSubcategories.find(s => s.slug === subcatSlug) : null;
    const currentPartItem = partItemSlug ? activePartItems.find(p => p.slug === partItemSlug) : null;

    useEffect(() => {
        const currentKey = `${subcatSlug}-${partItemSlug}-${urlYear}-${urlPage}-${urlSort}`;
        const isDefaultInitialState = !urlYear && urlPage === 1 && urlSort === "newest";
        
        if (isFirstRender.current) {
            isFirstRender.current = false;
            if (isDefaultInitialState) {
                prevParamsKey.current = currentKey;
                return;
            }
        }

        // Avoid fetching if params didn't actually change
        if (currentKey === prevParamsKey.current) return;

        const fetchProducts = async () => {
            setIsLoading(true);
            try {
                const yearInt = urlYear ? parseInt(urlYear) : undefined;
                const results = await getSearchProducts({
                    brand: brand.id,
                    model: model.id,
                    category: category.id,
                    subcategory: currentSubcategory?.id,
                    partItem: currentPartItem?.id,
                    year: yearInt && !isNaN(yearInt) ? yearInt : undefined,
                    take: initialData.perPage,
                    skip: (urlPage - 1) * initialData.perPage,
                    sortBy: urlSort
                });
                setRealProducts(results.parts);
                setTotalCount(results.total);
                setCurrentPage(urlPage - 1);
                prevParamsKey.current = currentKey;
                
                // Scroll to top on page change
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } catch (error) {
                console.error("Failed to fetch products:", error);
            } finally {
                setIsLoading(false);
            }
        };

        const delay = isDefaultInitialState ? 0 : 150;
        const timer = setTimeout(fetchProducts, delay);
        return () => clearTimeout(timer);
    }, [brand.id, model.id, category.id, currentSubcategory?.id, currentPartItem?.id, urlYear, subcatSlug, partItemSlug, urlPage, initialData.perPage, urlSort]);

    const totalPages = Math.ceil(totalCount / initialData.perPage);

    // Helper to build the hierarchical path
    const buildBasePath = (newSubcat?: string | null, newItem?: string | null) => {
        let path = `/brand/${brandSlug}/${modelSlug}/${categorySlug}`;
        
        // Use provided values or current state
        const s = newSubcat !== undefined ? newSubcat : subcatSlug;
        const i = newItem !== undefined ? newItem : partItemSlug;

        if (s) path += `/${s}`;
        if (i) path += `/${i}`;
        
        return path;
    };

    const updateFilters = (updates: Record<string, string | null>) => {
        const queryParams = new URLSearchParams(rawQueryString);
        
        // Handle search query updates
        Object.entries(updates).forEach(([key, value]) => {
            if (value === null) queryParams.delete(key);
            else queryParams.set(key, value);
        });

        // Always reset to page 1 on filter change, UNLESS explicitly setting page
        if (!updates.page) queryParams.set("page", "1");

        const queryString = queryParams.toString();
        const base = buildBasePath();
        router.push(queryString ? `${base}?${queryString}` : base, { scroll: false });
    };

    const handlePageChange = (newPage: number) => {
        updateFilters({ page: newPage.toString() });
    };

    const handleYearChange = (val: string) => {
        setLocalYear(val);
        // Only trigger URL update if it's 4 digits or empty
        if (val === "" || (val.length === 4 && !isNaN(parseInt(val)))) {
            updateFilters({ year: val || null });
        }
    };

    return (
        <div className="pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto w-full min-w-0">
            <Suspense fallback={null}>
                <CategorySearchParamsBridge onChange={handleUrlParamsChange} />
            </Suspense>

            {/* Breadcrumb */}
            <nav className="flex items-center gap-2 text-sm text-gray-600 mb-4 font-bold uppercase tracking-wide overflow-x-auto whitespace-nowrap scrollbar-hide w-full min-w-0">
                <Link href="/" className="hover:text-black transition-colors shrink-0">KEZDŐLAP</Link>
                <span className="shrink-0 text-gray-400">/</span>
                <Link href={`/brand/${brand.slug}`} className="hover:text-black transition-colors uppercase shrink-0 font-bold text-gray-600">{brand.name}</Link>
                <span className="shrink-0 text-gray-400">/</span>
                <Link href={`/brand/${brand.slug}/${model.slug}`} className="hover:text-black transition-colors uppercase shrink-0 font-bold text-gray-600">{model.name}</Link>
                <span className="shrink-0 text-gray-400">/</span>
                
                {/* Always link to the base category */}
                <Link href={`/brand/${brand.slug}/${model.slug}/${category.slug}`} className={`hover:text-black transition-colors uppercase shrink-0 ${!subcatSlug ? 'text-[var(--color-primary)] font-extrabold' : 'font-bold text-gray-600'}`}>
                    {category.name}
                </Link>

                {currentSubcategory && (
                    <>
                        <span className="shrink-0 text-gray-400">/</span>
                        <Link href={`/brand/${brand.slug}/${model.slug}/${category.slug}/${currentSubcategory.slug}`} className={`hover:text-black transition-colors uppercase shrink-0 ${!partItemSlug ? 'text-[var(--color-primary)] font-extrabold' : 'font-bold text-gray-600'}`}>
                            {currentSubcategory.name}
                        </Link>
                    </>
                )}

                {currentPartItem && (
                    <>
                        <span className="shrink-0 text-gray-400">/</span>
                        <span className="text-[var(--color-primary)] font-extrabold uppercase shrink-0">{currentPartItem.name}</span>
                    </>
                )}
            </nav>

            {/* Main Header */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-10 w-full min-w-0">
                <header className="w-full min-w-0">
                    <h1 className="text-2xl sm:text-4xl font-black text-gray-900 uppercase tracking-tighter leading-none [overflow-wrap:anywhere] [word-break:break-word]">
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400">
                            {brand.name} {model.name}
                        </span>{" "}
                        {currentPartItem ? currentPartItem.name : (currentSubcategory ? currentSubcategory.name : category.name)}
                    </h1>
                </header>

                {/* Year and Sort Filters */}
                <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto shrink-0 md:-mt-[23px]">
                    {/* Year Filter */}
                    <div className="flex flex-col gap-1.5 w-full sm:w-[180px]">
                        <label htmlFor="year-filter" className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">
                            Évjárat
                        </label>
                        <div className="relative group">
                            <input
                                id="year-filter" type="number" placeholder="Pl. 2012" value={localYear}
                                onChange={(e) => handleYearChange(e.target.value)}
                                onBlur={() => updateFilters({ year: localYear || null })}
                                className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-2.5 text-sm font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all" />
                            {localYear && (
                                <button
                                    onClick={() => { setLocalYear(""); updateFilters({ year: null }); }}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                    aria-label="Évjárat szűrő törlése" >
                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Sort Dropdown */}
                    <div className="flex flex-col gap-1.5 w-full sm:w-[250px]">
                        <label htmlFor="sort-dropdown" className="text-[10px] font-bold text-gray-500 uppercase tracking-widest pl-1">
                            Rendezés
                        </label>
                        <select 
                            id="sort-dropdown"
                            value={urlSort}
                            onChange={(e) => updateFilters({ sortBy: e.target.value })}
                            className="w-full bg-white border border-gray-200 rounded-2xl px-4 py-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all appearance-none cursor-pointer"
                        >
                            <option value="newest">Legújabb elöl</option>
                            <option value="price_asc">Olcsóbb elöl</option>
                            <option value="price_desc">Drágább elöl</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Progressive Filters (Replaced drill-down) */}
            <div className="mb-12 space-y-6">

                {/* Level 2: Subcategories (Main Parts) */}
                <div>
                    <h3 className="text-sm font-bold text-gray-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <Filter className="w-4 h-4" /> Alkatrész csoportok
                    </h3>
                    <div className="flex flex-wrap gap-2 pb-2">
                        <Link
                            href={buildBasePath(null, null)}
                            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 shrink-0 active:scale-95 ${!currentSubcategory ? 'bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)]' : 'bg-white/90 text-gray-600 hover:bg-orange-50 hover:text-gray-900 border border-gray-200'}`}
                        >
                            Összes
                        </Link>
                        {activeSubcategories.sort((a, b) => a.name.localeCompare(b.name, 'hu')).map((subcat) => (
                            <Link
                                key={subcat.id}
                                href={buildBasePath(subcat.slug, null)}
                                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 shrink-0 active:scale-95 ${currentSubcategory?.id === subcat.id ? 'bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)]' : 'bg-white/90 text-gray-600 hover:bg-orange-50 hover:text-gray-900 border border-gray-200'}`}
                            >
                                {subcat.name}
                            </Link>
                        ))}
                    </div>
                </div>

                {/* Level 3: Specific Parts (Detailed Filters) - Only shown when a subcategory is selected */}
                {currentSubcategory && (
                    <div className="p-4 bg-white/80 backdrop-blur-sm border border-orange-200/80 rounded-2xl animate-in fade-in slide-in-from-top-4 duration-300">
                        <h3 className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-widest mb-3">
                            {currentSubcategory.name} - Részletes szűrés
                        </h3>
                        {activePartItems.length > 0 ? (
                            <div className="flex flex-wrap gap-2 pb-2">
                                <Link
                                    href={buildBasePath(currentSubcategory.slug, null)}
                                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 shrink-0 active:scale-95 ${!currentPartItem ? 'bg-gray-900 text-white shadow-md' : 'bg-white text-gray-500 hover:bg-gray-100 hover:text-gray-900 border border-gray-200'}`}
                                >
                                    Bármelyik
                                </Link>
                                {activePartItems.sort((a, b) => a.name.localeCompare(b.name, 'hu')).map((item) => (
                                    <Link
                                        key={item.id}
                                        href={buildBasePath(currentSubcategory.slug, item.slug)}
                                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 shrink-0 active:scale-95 ${currentPartItem?.id === item.id ? 'bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)]' : 'bg-white text-gray-500 hover:bg-orange-50 hover:text-gray-900 border border-gray-200'}`}
                                    >
                                        {item.name}
                                    </Link>
                                ))}
                            </div>
                        ) : isLoading ? (
                            <div className="flex flex-wrap gap-2">
                                {[1, 2, 3].map(i => <div key={i} className="h-9 w-24 bg-gray-200 rounded-xl animate-pulse" />)}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-500 italic">Ehhez a csoporthoz nincsenek további részletes alkatrészek definiálva.</p>
                        )}
                    </div>
                )}
            </div>

            <div className="w-full block">

                {/* Product Grid */}
                <div className="w-full min-w-0">
                    <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-200 pb-4 gap-4 w-full min-w-0">
                        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 uppercase tracking-tight [overflow-wrap:anywhere] [word-break:break-word] w-full">
                            {currentPartItem ? currentPartItem.name : (currentSubcategory ? currentSubcategory.name : category.name)} termékek
                        </h2>
                        <p className="text-gray-500 text-sm whitespace-nowrap">
                            Találatok: <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 font-black">{isLoading ? '...' : realProducts.length} db</span>
                        </p>
                    </header>

                    {isLoading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                                <div key={i} className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm animate-pulse">
                                    <div className="aspect-[4/3] bg-gray-100" />
                                    <div className="p-5 space-y-3">
                                        <div className="h-4 bg-gray-100 rounded-full w-3/4" />
                                        <div className="h-4 bg-gray-100 rounded-full w-1/2" />
                                        <div className="h-8 bg-gray-100 rounded-xl w-full mt-4" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : realProducts.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                            {realProducts.map((product) => (
                                <ProductCard 
                                    key={product.id} 
                                    product={product} 
                                    contextBrandId={brand.id}
                                    contextModelId={model.id}
                                    contextBrandName={brand.name}
                                    contextModelName={model.name}
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-12 text-center">
                            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4 text-gray-400">
                                <Filter className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Nincs találat ebben a kategóriában</h3>
                            <p className="text-gray-500 max-w-md mx-auto">
                                Jelenleg nincs feltöltve ilyen alkatrész ehhez a modellhez. Nézz vissza később, vagy keress más kategóriában!
                            </p>
                            <Link href={`/brand/${brand.slug}/${model.slug}`} className="inline-block mt-6 px-6 py-3 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white font-bold rounded-xl hover:brightness-105 transition-all shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)]">
                                Vissza a kategóriákhoz
                            </Link>
                        </div>
                    )}

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div className="mt-12 flex items-center justify-center gap-2">
                            <button
                                onClick={() => handlePageChange(urlPage - 1)}
                                disabled={urlPage === 1 || isLoading}
                                className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95"
                                aria-label="Előző oldal"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            
                            <div className="flex items-center gap-1">
                                {Array.from({ length: totalPages }, (_, i) => i + 1)
                                    .filter(p => p === 1 || p === totalPages || Math.abs(p - urlPage) <= 1)
                                    .map((p, index, array) => (
                                        <div key={p} className="flex items-center">
                                            {index > 0 && array[index - 1] !== p - 1 && (
                                                <span className="px-2 text-gray-400">...</span>
                                            )}
                                            <button
                                                onClick={() => handlePageChange(p)}
                                                className={`min-w-[40px] h-10 rounded-xl font-bold text-sm transition-all active:scale-95 ${urlPage === p ? 'bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)]' : 'bg-white border border-gray-200 text-gray-600 hover:border-orange-400 hover:text-orange-600'}`}
                                            >
                                                {p}
                                            </button>
                                        </div>
                                    ))}
                            </div>

                            <button
                                onClick={() => handlePageChange(urlPage + 1)}
                                disabled={urlPage === totalPages || isLoading}
                                className="p-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-95"
                                aria-label="Következő oldal"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div >
    );
}

