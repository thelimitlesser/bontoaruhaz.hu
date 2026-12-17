import Link from "next/link";
import Image from "next/image";

interface BrandSelectorProps {
    brands: any[];
}

export function BrandSelector({ brands }: BrandSelectorProps) {
    return (
        <section className="w-full py-20 px-4 md:px-8 relative z-10">
            <div className="max-w-7xl mx-auto">

                {/* Section Header */}
                <div className="flex flex-col md:flex-row items-end justify-between gap-6 mb-12">
                    <div>
                        <h2 className="text-3xl md:text-4xl font-black text-foreground uppercase tracking-tighter">
                            Válassz <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-orange-500">Márkát</span>
                        </h2>
                        <p className="text-sm md:text-base text-gray-700 font-semibold max-w-xl">
                            Találd meg a keresett alkatrészt autómárka alapján. Válassz a listából!
                        </p>
                    </div>
                    <div className="h-px flex-1 bg-gradient-to-r from-orange-300/60 via-orange-200/30 to-transparent ml-8 hidden md:block" />
                </div>

                {/* Brand Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-4">
                    {brands.filter(brand => !brand.hidden).map((brand) => (
                        <Link
                            key={brand.id}
                            href={`/brand/${brand.slug}`}
                            className="group relative overflow-hidden flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 p-3.5 sm:p-5 rounded-2xl bg-white/95 border border-orange-400/45 shadow-[0_4px_14px_-4px_rgba(249,115,22,0.12)] hover:border-orange-500 hover:shadow-[0_16px_32px_-8px_rgba(249,115,22,0.48)] transition-[transform,box-shadow,border-color] duration-300 ease-out hover:-translate-y-1.5 active:scale-95"
                        >
                            {/* Top Orange Notch Accent (matching reference style) */}
                            <span
                                aria-hidden="true"
                                className="absolute top-0 left-1/2 -translate-x-1/2 w-10 sm:w-12 h-1.5 rounded-b-full bg-gradient-to-r from-orange-400 via-orange-500 to-orange-600 transition-all duration-500 group-hover:w-20 group-hover:opacity-0 z-20"
                            />

                            {/* Liquid Radial Color-Fill Animation from Top Notch */}
                            <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 [clip-path:circle(0%_at_50%_0%)] group-hover:[clip-path:circle(155%_at_50%_0%)] transition-[clip-path] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] z-0"
                            />

                            {/* Subtle Diagonal Light Sheen on Hover */}
                            <span
                                aria-hidden="true"
                                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-12 z-10 pointer-events-none"
                            />

                            {/* Icon / Logo Container - Fixed Height, Wider for Horizontal Logos */}
                            <div
                                className={`relative z-10 h-10 sm:h-14 flex items-center justify-center p-1 sm:p-1.5 transition-transform duration-500 ease-out group-hover:scale-110 ${
                                    brand.id === "chrysler"
                                        ? "w-16 sm:w-24"
                                        : brand.id === "byd"
                                            ? "w-14 sm:w-20"
                                            : "w-10 sm:w-14"
                                }`}
                            >
                                <Image
                                    src={brand.logo}
                                    alt={`${brand.name} logo - Bontott ${brand.name} alkatrészek`}
                                    fill
                                    loading="eager"
                                    decoding="sync"
                                    className={`object-contain transition-all duration-300 opacity-90 group-hover:opacity-100 ${brand.logo.endsWith('.png') ? "mix-blend-multiply" : "brightness-0 group-hover:invert"}`}
                                    sizes="(max-width: 640px) 64px, 96px"
                                />
                            </div>

                            {/* Name */}
                            <span className="relative z-10 text-[10px] sm:text-[13px] font-black text-gray-900 group-hover:text-white uppercase tracking-tight sm:tracking-wide whitespace-nowrap transition-colors duration-300">
                                {brand.name}
                            </span>
                        </Link>
                    ))}
                </div>

            </div>
        </section>
    );
}
