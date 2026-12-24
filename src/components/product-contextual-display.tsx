"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Globe, Calendar } from "lucide-react";

export interface ProductCompatibilityOption {
    brandId: string | null;
    modelId: string | null;
    brandName: string;
    modelName: string;
    brandSlug: string | null;
    modelSlug: string | null;
    yearFrom: number | null;
    yearTo: number | null;
}

interface ProductContextProps {
    dbPartName: string;
    partnerId: string | null;
    primaryBrandName: string;
    primaryModelName: string;
    primaryBrandSlug: string | null;
    primaryModelSlug: string | null;
    categoryName: string | null;
    categorySlug: string | null;
    subcategoryName: string | null;
    subcategorySlug: string | null;
    partItemName: string | null;
    partItemSlug: string | null;
    defaultYearFrom: number | null;
    defaultYearTo: number | null;
    compatibilities: ProductCompatibilityOption[];
}

export function useResolvedProductContext(props: ProductContextProps) {
    const searchParams = useSearchParams();
    const vMake = searchParams.get("v_make");
    const vModel = searchParams.get("v_model");

    let brandName = props.primaryBrandName;
    let modelName = props.primaryModelName;
    let brandSlug = props.primaryBrandSlug;
    let modelSlug = props.primaryModelSlug;
    let yearFrom = props.defaultYearFrom;
    let yearTo = props.defaultYearTo;
    let isDynamic = false;

    if (vMake || vModel) {
        const match = props.compatibilities.find((c) => {
            const makeOk = !vMake || c.brandId === vMake;
            const modelOk = !vModel || c.modelId === vModel;
            return makeOk && modelOk;
        });

        if (match) {
            brandName = match.brandName || brandName;
            modelName = match.modelName || modelName;
            brandSlug = match.brandSlug || brandSlug;
            modelSlug = match.modelSlug || modelSlug;
            if (match.yearFrom || match.yearTo) {
                yearFrom = match.yearFrom;
                yearTo = match.yearTo;
            }
            isDynamic = true;
        }
    }

    let yearString = "";
    if (yearFrom && yearTo) {
        yearString = `${yearFrom} - ${yearTo}`;
    } else if (yearFrom) {
        yearString = `${yearFrom}-`;
    } else if (yearTo) {
        yearString = `-${yearTo}`;
    }

    let displayName = props.dbPartName;
    if (isDynamic) {
        if (props.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a") {
            const techPart = props.dbPartName.includes(" - ") ? props.dbPartName.split(" - ")[0].trim() : props.dbPartName;
            const newYearStr = (yearFrom && yearTo)
                ? ` (${yearFrom}-${yearTo})`
                : yearFrom ? ` (${yearFrom}-)` : yearTo ? ` (-${yearTo})` : "";
            displayName = `${techPart} - ${brandName} ${modelName}${newYearStr}`;
        } else {
            const primaryFull = `${props.primaryBrandName} ${props.primaryModelName}`.trim();
            if (props.primaryBrandName && props.primaryModelName && displayName.toLowerCase().includes(primaryFull.toLowerCase())) {
                const regex = new RegExp(primaryFull.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
                displayName = displayName.replace(regex, `${brandName} ${modelName}`);
            } else if (props.primaryBrandName && displayName.toLowerCase().includes(props.primaryBrandName.toLowerCase())) {
                const regex = new RegExp(props.primaryBrandName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
                displayName = displayName.replace(regex, brandName);
            }

            if (displayName === props.dbPartName && !displayName.toLowerCase().startsWith(brandName.toLowerCase())) {
                displayName = `${brandName} ${modelName} ${props.partItemName || props.dbPartName}`;
            }

            if (yearFrom || yearTo) {
                const newYearStr = (yearFrom && yearTo)
                    ? `(${yearFrom} - ${yearTo})`
                    : yearFrom ? `(${yearFrom}-)` : `(-${yearTo})`;
                const yearRegex = /\(\??\d{4}\s*-\s*\??\d{4}\)|\(\??\d{4}-től\)|\(\??\d{4}-ig\)/g;
                if (yearRegex.test(displayName)) {
                    displayName = displayName.replace(yearRegex, newYearStr);
                }
            }
        }
    }

    return { brandName, modelName, brandSlug, modelSlug, yearString, displayName, isDynamic };
}

export function ProductBreadcrumbAndTitle(props: ProductContextProps) {
    const ctx = useResolvedProductContext(props);

    return (
        <>
            <nav className="flex items-center gap-2 text-sm font-bold text-gray-600 uppercase tracking-wide overflow-x-auto whitespace-nowrap mb-4 scrollbar-hide">
                <Link href="/" className="hover:text-black transition-colors shrink-0">
                    KEZDŐLAP
                </Link>
                <span className="shrink-0 text-gray-400">/</span>

                {ctx.brandSlug && (
                    <>
                        <Link href={`/brand/${ctx.brandSlug}`} className="hover:text-black transition-colors shrink-0">
                            {ctx.brandName}
                        </Link>
                        <span className="shrink-0 text-gray-400">/</span>
                    </>
                )}

                {ctx.modelSlug && (
                    <>
                        <Link href={`/brand/${ctx.brandSlug}/${ctx.modelSlug}`} className="hover:text-black transition-colors shrink-0">
                            {ctx.modelName}
                        </Link>
                        <span className="shrink-0 text-gray-400">/</span>
                    </>
                )}

                {props.categorySlug && props.categoryName && (
                    <Link
                        href={`/brand/${ctx.brandSlug}/${ctx.modelSlug}/${props.categorySlug}`}
                        className={`hover:text-black transition-colors shrink-0 ${!props.subcategorySlug ? "text-[var(--color-primary)] font-extrabold" : ""}`}
                    >
                        {props.categoryName}
                    </Link>
                )}

                {props.subcategorySlug && props.subcategoryName && (
                    <>
                        <span className="shrink-0 text-gray-400">/</span>
                        <Link
                            href={`/brand/${ctx.brandSlug}/${ctx.modelSlug}/${props.categorySlug}/${props.subcategorySlug}`}
                            className={`hover:text-black transition-colors shrink-0 ${!props.partItemSlug ? "text-[var(--color-primary)] font-extrabold" : ""}`}
                        >
                            {props.subcategoryName}
                        </Link>
                    </>
                )}

                {props.partItemSlug && props.partItemName && (
                    <>
                        <span className="shrink-0 text-gray-400">/</span>
                        <span className="text-[var(--color-primary)] font-extrabold shrink-0">
                            {props.partItemName}
                        </span>
                    </>
                )}
            </nav>

            <div className="mb-8">
                <h1 className="text-2xl sm:text-4xl font-black text-gray-900 leading-tight tracking-tighter break-words">
                    {ctx.displayName}
                </h1>
            </div>
        </>
    );
}

export function ProductYearCard(props: ProductContextProps & { isUniversal: boolean }) {
    const ctx = useResolvedProductContext(props);
    return (
        <div className="p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3">
            {props.isUniversal ? <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" /> : <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />}
            <div className="min-w-0 flex-1">
                <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">{props.isUniversal ? "Típus" : "Évjárat"}</div>
                <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5 truncate">
                    {props.isUniversal ? "Univerzális" : (ctx.yearString || "-")}
                </div>
            </div>
        </div>
    );
}
