"use client";
import Link from "next/link";
import { ShoppingCart, Tag, MapPin, Globe, Calendar, CheckCircle2 } from "lucide-react";
import Image from "next/image";
import { clsx } from "clsx";
import { Product } from "@/lib/mock-data";
import { getProductUrl } from "@/utils/slug";

// Add support for real Prisma Part
export interface PrismaPart {
    id: string;
    name: string;
    priceGross: number;
    currency: string;
    images: string; // CSV string
    condition: string;
    sku: string;
    brandId?: string | null;
    modelId?: string | null;
    brandName?: string | null;
    modelName?: string | null;
    yearFrom?: number | null;
    yearTo?: number | null;
    isUniversal?: boolean;
    isCompatibilityMatch?: boolean;
    partner?: {
        businessName: string;
    } | null;
}

import { useState } from "react";

export function ProductCard({ 
    product, 
    contextBrandId, 
    contextModelId,
    contextBrandName,
    contextModelName
}: { 
    product: Product | any,
    contextBrandId?: string,
    contextModelId?: string,
    contextBrandName?: string,
    contextModelName?: string
}) {
    const [isLoaded, setIsLoaded] = useState(false);
    // Adapter for Prisma Part
    const isPrisma = 'priceGross' in product;

    const displayPrice = isPrisma ? product.priceGross : product.price;
    const displayCurrency = product.currency || 'HUF';
    const displayCondition = isPrisma
        ? (product.condition === 'USED' ? 'Használt' : product.condition === 'NEW' ? 'Új' : 'Felújított')
        : product.condition;

    // Parse images CSV
    const imageList = isPrisma
        ? (product.images && product.images !== '[]' ? product.images.split(',').filter(Boolean) : [])
        : [product.image].filter(Boolean);

    const mainImage = imageList[0] || '/logo_orange.png';
    // Iharos termékkártyákon a ~8 KB-os minipict bélyegképet töltjük be a villámgyors listanézethez
    const IHAROS_FULL_PREFIX = 'https://webshop.iharosauto.hu/Images/IH/ARUK/';
    const IHAROS_MINI_PREFIX = 'https://webshop.iharosauto.hu/Images/IH/minipict/ARUK/';
    const cardImage = mainImage.startsWith(IHAROS_FULL_PREFIX)
        ? mainImage.replace(IHAROS_FULL_PREFIX, IHAROS_MINI_PREFIX)
        : mainImage;
    const [imgSrc, setImgSrc] = useState(cardImage);
    
    // Format year range
    const formatYear = () => {
        // If we have context identification and it's a compatibility match,
        // we might want to prioritize years from the compatibility?
        // Actually, the 'product' object passed here normally contains the 'primary' years
        // in PrismaPart. But if we are in compatibility mode, the parent wrapper
        // should have provided the correct years.
        
        const from = product.yearFrom;
        const to = product.yearTo;
        
        if (!from && !to) return null;
        if (from && to) {
            if (from === to) return `${from}`;
            return `${from} - ${to}`;
        }
        if (from) return `${from}-től`;
        if (to) return `${to}-ig`;
        return null;
    };
    
    const yearRange = formatYear();

    let productUrl = getProductUrl(
        {
            id: product.id,
            name: product.name,
            brandName: isPrisma ? product.brandName : product.brand,
            modelName: isPrisma ? product.modelName : product.model,
            sku: product.sku
        },
        (contextBrandName || contextModelName) ? {
            brandName: contextBrandName,
            modelName: contextModelName
        } : undefined
    );

    // Keep query parameters for logic
    if (contextBrandId || contextModelId) {
        const params = new URLSearchParams();
        if (contextBrandId) params.set("v_make", contextBrandId);
        if (contextModelId) params.set("v_model", contextModelId);
        productUrl = `${productUrl}?${params.toString()}`;
    }

    return (
        <Link href={productUrl} className="block h-full group active:scale-[0.98] transition-transform">
            <div className="glass-card p-0 pb-4 relative overflow-hidden flex flex-col h-full transition-transform duration-300 group-hover:-translate-y-1 bg-background/40 backdrop-blur-md border-2 border-gray-300 hover:border-[var(--color-primary)] hover:shadow-lg hover:shadow-[0_0_20px_rgba(219,81,60,0.15)] rounded-3xl">
                {/* Badge Container */}
                <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                    {product?.isUniversal && (
                        <span className="px-3 py-1 rounded-full text-[10px] font-bold border bg-orange-500/20 border-orange-500 text-orange-600 backdrop-blur-md uppercase tracking-widest flex items-center">
                            <Globe className="w-2.5 h-2.5 mr-1" /> Univerzális
                        </span>
                    )}
                </div>

                {/* Image Container (4:3 aspect ratio) */}
                <div className="relative w-full aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-900 group border-b-2 border-gray-200">
                    {!isLoaded && (
                        <div className="absolute inset-0 bg-muted/20 animate-pulse z-10" />
                    )}
                    
                    {/* Blurred Background Layer */}
                    <div className="absolute inset-0 overflow-hidden">
                        <Image
                            src={imgSrc}
                            alt=""
                            fill
                            className={clsx(
                                "object-cover blur-xl scale-110 opacity-60 transition-opacity duration-500",
                                isLoaded ? "opacity-60" : "opacity-0"
                            )}
                        />
                        <div className="absolute inset-0 bg-white/30 dark:bg-black/30 backdrop-blur-sm" />
                    </div>

                    {/* Foreground Sharp Image */}
                    <Image
                        src={imgSrc}
                        alt={product.name}
                        fill
                        onLoad={() => setIsLoaded(true)}
                        onError={() => {
                            if (imgSrc.startsWith(IHAROS_MINI_PREFIX)) {
                                setImgSrc(mainImage);
                            } else if (imgSrc !== '/logo_orange.png') {
                                setImgSrc('/logo_orange.png');
                            }
                            setIsLoaded(true);
                        }}
                        className={clsx(
                            "object-contain z-10 transition-transform duration-700 ease-out group-hover:scale-105 drop-shadow-xl",
                            isLoaded ? "opacity-100" : "opacity-0"
                        )} 
                    />
                    
                    {/* Dark gradient overlay on hover */}
                    <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </div>

                {/* Content */}
                <div className="flex-1 flex flex-col px-5 pt-4 min-w-0">
                    <h3 className={clsx("text-lg font-bold text-foreground leading-tight group-hover:text-[var(--color-primary)] transition-colors line-clamp-3 [overflow-wrap:anywhere] [word-break:break-word] min-w-0 min-h-[4.5rem]")}>
                        {(() => {
                            if (!product?.name) return "Név nélküli termék";
                            if (!product.isCompatibilityMatch || !contextBrandName || !contextModelName) return product.name;

                            // B2B formátum ("Műszaki név - Autó (Évjárat)"): őrizzük meg a pontos műszaki nevet, csak az autót + évjáratot cseréljük!
                            if (product.name.includes(" - ")) {
                                const techPart = product.name.split(" - ")[0].trim();
                                const yr = (product.yearFrom && product.yearTo)
                                    ? ` (${product.yearFrom}-${product.yearTo})`
                                    : product.yearFrom ? ` (${product.yearFrom}-)` : product.yearTo ? ` (-${product.yearTo})` : "";
                                return `${techPart} - ${contextBrandName} ${contextModelName}${yr}`;
                            }
                            
                            // Note: We used to use partItemName directly, but that strips manual segments like "Facelift".
                            // Now we fall back to the replacement logic below which is more robust.

                            // Fallback: Swap primary brand/model in title with context ones 
                            const primaryBrand = product.brandName || "";
                            const primaryModel = product.modelName || "";
                            
                            let newName = product.name;
                            if (primaryBrand && primaryModel) {
                                const primaryFull = `${primaryBrand} ${primaryModel}`;
                                if (newName.toLowerCase().includes(primaryFull.toLowerCase())) {
                                    // Case-insensitive specific replacement
                                    const regex = new RegExp(primaryFull.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                    newName = newName.replace(regex, `${contextBrandName} ${contextModelName}`);
                                } else if (newName.toLowerCase().includes(primaryBrand.toLowerCase())) {
                                    // If only brand is found
                                    const regex = new RegExp(primaryBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                    newName = newName.replace(regex, contextBrandName);
                                }
                            }
                            
                            // NEW: Year replacement logic in card
                            if (product.yearFrom || product.yearTo) {
                                const newYearStr = (product.yearFrom && product.yearTo) 
                                    ? `(${product.yearFrom} - ${product.yearTo})` 
                                    : product.yearFrom ? `(${product.yearFrom}-től)` : `(${product.yearTo}-ig)`;
                                
                                const yearRegex = /\(\d{4}\s*-\s*\d{4}\)|\(\d{4}-től\)|\(\d{4}-ig\)/g;
                                if (yearRegex.test(newName)) {
                                    newName = newName.replace(yearRegex, newYearStr);
                                }
                            }

                            // Fallback: if swap didn't happen and name doesn't start with context brand, prepend it
                            if (newName === product.name && !newName.toLowerCase().startsWith(contextBrandName.toLowerCase())) {
                                return `${contextBrandName} ${contextModelName} ${newName}`;
                            }
                            
                            return newName;
                        })()}
                    </h3>
                    
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4 mt-1">
                        {product?.sku && product.sku !== "SKU-HIÁNY" && (
                            <p className="text-xs text-gray-700 font-mono font-bold">{product.sku.toUpperCase()}</p>
                        )}
                        {yearRange && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/30 text-[10px] text-blue-700 dark:text-blue-400 font-extrabold uppercase tracking-wider">
                                <Calendar className="w-3 h-3 stroke-[2.5]" />
                                <span>{yearRange}</span>
                            </div>
                        )}
                    </div>

                    <div className="mt-auto flex items-end justify-between">
                        <div className="flex flex-col">
                            {isPrisma && product?.originalPrice && product.originalPrice > product.priceGross && (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-500 line-through font-medium">
                                        {product.originalPrice.toLocaleString('hu-HU')} {displayCurrency}
                                    </span>
                                    <span className="text-[10px] bg-red-600 text-white font-black px-1.5 py-0.5 rounded-full animate-pulse uppercase tracking-tighter">
                                        -{Math.round(((product.originalPrice - product.priceGross) / product.originalPrice) * 100)}%
                                    </span>
                                </div>
                            )}
                            <span className="text-xs text-gray-700 font-bold">{isPrisma && product?.originalPrice && product.originalPrice > product.priceGross ? 'Akciós ár:' : 'Vételár:'}</span>
                            <span className={clsx(
                                "text-xl font-black transition-colors whitespace-nowrap",
                                isPrisma && product?.originalPrice && product.originalPrice > product.priceGross 
                                    ? "text-red-600 group-hover:text-red-700" 
                                    : "text-foreground group-hover:text-[var(--color-primary)]"
                            )}>
                                {displayPrice?.toLocaleString('hu-HU')} {displayCurrency}
                            </span>
                        </div>

                        <div 
                            className="h-10 w-10 rounded-xl bg-gray-100 hover:bg-[var(--color-primary)] flex items-center justify-center transition-all border border-gray-300 hover:border-[var(--color-primary)] shadow-sm hover:shadow-lg hover:text-white text-gray-700"
                            aria-label="Kosárba teszem"
                        >
                            <ShoppingCart className="w-5 h-5 stroke-[2]" />
                        </div>
                    </div>
                </div>
            </div>
        </Link>
    );
}
