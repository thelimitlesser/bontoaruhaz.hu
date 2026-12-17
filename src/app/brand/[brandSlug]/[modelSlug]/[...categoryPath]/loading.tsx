export default function CategoryLoading() {
    return (
        <div className="min-h-screen font-[family-name:var(--font-geist-sans)]">
            <main className="pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto">
                {/* Breadcrumb skeleton */}
                <div className="h-4 w-64 bg-orange-200/40 rounded-full animate-pulse mb-4" />
                {/* Title skeleton */}
                <div className="h-10 w-80 max-w-full bg-orange-200/50 rounded-xl animate-pulse mb-8" />

                {/* Subcategory pills skeleton */}
                <div className="flex flex-wrap gap-2 mb-8">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="h-9 w-28 bg-white/80 border border-orange-200/50 rounded-full animate-pulse" />
                    ))}
                </div>

                {/* Product grid skeleton */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <div
                            key={i}
                            className="bg-white/90 border border-gray-200/80 rounded-3xl overflow-hidden shadow-xs"
                        >
                            <div className="w-full aspect-[4/3] bg-zinc-100 animate-pulse" />
                            <div className="p-5 space-y-3">
                                <div className="h-5 w-4/5 bg-zinc-200/80 rounded-lg animate-pulse" />
                                <div className="h-5 w-3/5 bg-zinc-200/60 rounded-lg animate-pulse" />
                                <div className="h-4 w-1/2 bg-zinc-100 rounded-md animate-pulse" />
                                <div className="pt-3 flex items-center justify-between">
                                    <div className="h-7 w-28 bg-orange-200/50 rounded-lg animate-pulse" />
                                    <div className="h-10 w-10 bg-zinc-100 rounded-xl animate-pulse" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </main>
        </div>
    );
}
