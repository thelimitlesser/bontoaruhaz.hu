export const dynamic = "force-dynamic";
import { Plus } from "lucide-react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { InventoryFilters } from "./inventory-filters";
import { InventoryTable } from "./inventory-table";
import { InventoryStats } from "./inventory-stats";
import { getBrands, getCategories, getAllPartItems } from "@/app/actions/catalog";

const IHAROS_PARTNER_ID = "cc487120-a18a-472b-9fd0-f21a5631da2a";

export default async function InventoryPage({
    searchParams,
}: {
    searchParams: Promise<{
        q?: string;
        make?: string;
        model?: string;
        partItem?: string;
        status?: string;
        missing?: string;
        page?: string;
        source?: string;
    }>;
}) {
    const params = await searchParams;
    const query = params.q || "";
    const make = params.make || "";
    const model = params.model || "";
    const partItem = params.partItem || "";
    const status = params.status || "all";
    const missingOnly = params.missing === "1";
    const source = params.source || "bonto";

    const where: any = { AND: [] };

    // Partner / Source Filter
    if (source === "iharos") {
        where.AND.push({ partnerId: IHAROS_PARTNER_ID });
    } else {
        where.AND.push({ NOT: { partnerId: IHAROS_PARTNER_ID } });
    }

    // Text Search
    if (query) {
        where.AND.push({
            OR: [
                { name: { contains: query, mode: "insensitive" } },
                { sku: { contains: query, mode: "insensitive" } },
                { productCode: { contains: query, mode: "insensitive" } },
                { oemNumbers: { contains: query, mode: "insensitive" } },
                { VehicleBrand: { name: { contains: query, mode: "insensitive" } } },
                { VehicleModel: { name: { contains: query, mode: "insensitive" } } },
                { compatibilities: { some: { VehicleModel: { name: { contains: query, mode: "insensitive" } } } } },
                { compatibilities: { some: { VehicleModel: { VehicleBrand: { name: { contains: query, mode: "insensitive" } } } } } },
            ],
        });
    }

    if (make) {
        where.AND.push({
            OR: [{ brandId: make }, { compatibilities: { some: { brandId: make } } }],
        });
    }

    if (model) {
        where.AND.push({
            OR: [{ modelId: model }, { compatibilities: { some: { modelId: model } } }],
        });
    }

    if (partItem) {
        where.AND.push({ partItemId: partItem });
    }

    // Status Filter (in_stock | out_of_stock | reserved)
    if (status === "in_stock") {
        where.AND.push({ stock: { gt: 0 } });
    } else if (status === "out_of_stock") {
        where.AND.push({ stock: { lte: 0 } });
    } else if (status === "reserved") {
        where.AND.push({
            reservations: {
                some: { expiresAt: { gt: new Date() } },
            },
        });
    }

    // Missing Data Filter (missing SKU or missing photo)
    if (missingOnly) {
        where.AND.push({
            OR: [
                { sku: null },
                { sku: "" },
                { images: "" },
                { images: "[]" },
            ],
        });
    }

    // 1. Fetch Live Own-Inventory Stats + B2B Sync Status
    let statTotalListings = 0;
    let statActiveListings = 0;
    let statTotalPieces = 0;
    let statTotalValue = 0;
    let statMissingDataCount = 0;
    let b2bCount = 0;
    let b2bLastSync: string | null = null;

    try {
        const [ownInvRows, missingCount, b2bAgg] = await Promise.all([
            prisma.$queryRaw<
                Array<{
                    total_listings: number;
                    active_listings: number;
                    total_pieces: number;
                    total_value: bigint | number | null;
                }>
            >`
                SELECT
                    COUNT(*)::int AS total_listings,
                    COUNT(*) FILTER (WHERE "stock" > 0)::int AS active_listings,
                    COALESCE(SUM(CASE WHEN "stock" > 0 THEN "stock" ELSE 0 END), 0)::int AS total_pieces,
                    COALESCE(SUM(CASE WHEN "stock" > 0 THEN CAST("priceGross" AS BIGINT) * CAST("stock" AS BIGINT) ELSE 0 END), 0) AS total_value
                FROM "Part"
                WHERE "partnerId" <> ${IHAROS_PARTNER_ID}
            `,
            prisma.part.count({
                where: {
                    NOT: { partnerId: IHAROS_PARTNER_ID },
                    OR: [{ sku: null }, { sku: "" }, { images: "" }, { images: "[]" }],
                },
            }),
            prisma.part.aggregate({
                where: { partnerId: IHAROS_PARTNER_ID },
                _count: { id: true },
                _max: { createdAt: true },
            }),
        ]);

        const inv = ownInvRows?.[0];
        statTotalListings = Number(inv?.total_listings || 0);
        statActiveListings = Number(inv?.active_listings || 0);
        statTotalPieces = Number(inv?.total_pieces || 0);
        statTotalValue = Number(inv?.total_value || 0);
        statMissingDataCount = missingCount;
        b2bCount = b2bAgg._count.id || 0;
        b2bLastSync = b2bAgg._max.createdAt ? b2bAgg._max.createdAt.toISOString() : null;
    } catch (e) {
        console.error("InventoryPage: Failed to fetch inventory stats:", e);
    }

    // 2. Fetch Dropdown Data
    let makeOptions: any[] = [];
    let modelOptions: any[] = [];
    let partItemOptions: any[] = [];
    let fullBrands: any[] = [];
    let fullModels: any[] = [];
    let fullPartItems: any[] = [];
    let dbCategories: any[] = [];
    let dbSubcategories: any[] = [];

    try {
        const [fBrands, fModels, fPartItems, aBrands, aModels, aPartItems, cats, subcats] =
            await Promise.all([
                prisma.vehicleBrand.findMany({
                    where: {
                        OR: [
                            { Part: { some: {} } },
                            { VehicleModel: { some: { PartCompatibility: { some: {} } } } },
                        ],
                    },
                    orderBy: { name: "asc" },
                }),
                prisma.vehicleModel.findMany({
                    where: {
                        AND: [
                            { OR: [{ Part: { some: {} } }, { PartCompatibility: { some: {} } }] },
                            make ? { brandId: make } : {},
                        ],
                    },
                    orderBy: { name: "asc" },
                }),
                prisma.partItem.findMany({
                    where: {
                        AND: [
                            { Part: { some: {} } },
                            make
                                ? {
                                      OR: [
                                          { Part: { some: { brandId: make } } },
                                          { Part: { some: { compatibilities: { some: { brandId: make } } } } },
                                      ],
                                  }
                                : {},
                            model
                                ? {
                                      OR: [
                                          { Part: { some: { modelId: model } } },
                                          { Part: { some: { compatibilities: { some: { modelId: model } } } } },
                                      ],
                                  }
                                : {},
                        ],
                    },
                    orderBy: { name: "asc" },
                }),
                getBrands(),
                prisma.vehicleModel.findMany(),
                getAllPartItems(),
                getCategories(),
                prisma.partSubcategory.findMany(),
            ]);

        makeOptions = fBrands.map((b) => ({ value: b.id, label: b.name }));
        modelOptions = fModels.map((m) => ({
            value: m.id,
            label: m.name,
            group: m.series || "Egyéb",
        }));
        partItemOptions = fPartItems.map((i) => ({ value: i.id, label: i.name }));

        fullBrands = aBrands;
        fullModels = aModels;
        fullPartItems = aPartItems;
        dbCategories = cats;
        dbSubcategories = subcats;
    } catch (e) {
        console.error("InventoryPage: Failed to fetch dropdown data:", e);
    }

    // 3. Pagination & Parts Query
    const pageSize = 50;
    const page = Math.max(1, parseInt(params.page || "1"));
    const skip = (page - 1) * pageSize;

    let parts: any[] = [];
    let totalParts = 0;

    try {
        const [partsResult, countResult] = await Promise.all([
            prisma.part.findMany({
                where,
                take: pageSize,
                skip,
                orderBy: { createdAt: "desc" },
                include: {
                    compatibilities: true,
                    VehicleBrand: true,
                    VehicleModel: true,
                    partner: true,
                    reservations: {
                        where: { expiresAt: { gt: new Date() } },
                        select: { id: true },
                    },
                },
            }),
            prisma.part.count({ where }),
        ]);
        parts = partsResult;
        totalParts = countResult;
    } catch (e) {
        console.error("InventoryPage: Failed to fetch parts or count:", e);
    }

    const totalPages = Math.ceil(totalParts / pageSize);

    const buildQuery = (overrides: Record<string, string | undefined>) => {
        const merged: Record<string, string> = {};
        const base: Record<string, string | undefined> = {
            q: query || undefined,
            make: make || undefined,
            model: model || undefined,
            partItem: partItem || undefined,
            status: status !== "all" ? status : undefined,
            missing: missingOnly ? "1" : undefined,
            source,
            ...overrides,
        };
        Object.entries(base).forEach(([k, v]) => {
            if (v) merged[k] = v;
        });
        return new URLSearchParams(merged).toString();
    };

    return (
        <div className="w-full space-y-6 text-gray-900 pb-12">
            {/* 1. Floating Glassmorphism Header Card - Compact Single Row */}
            <header className="w-full bg-white/85 backdrop-blur-xl border border-white rounded-3xl px-5 py-4 sm:px-6 sm:py-5 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 leading-none">
                        Készlet &amp; Raktár
                    </h1>
                    <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1.5">
                        {totalParts.toLocaleString("hu-HU")} alkatrész a rendszerben &bull; Keresés cikkszám, név vagy referencia alapján.
                    </p>
                </div>

                {/* Right Group: Unified Segmented Catalog Switcher + "+ Új Alkatrész" CTA */}
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="inline-flex items-center p-1 rounded-full bg-gray-100/90 border border-gray-200/80">
                        <Link
                            href={`/admin/inventory?${buildQuery({ source: "bonto", page: "1" })}`}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                                source !== "iharos"
                                    ? "bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white shadow-[0_4px_12px_-2px_rgba(255,85,0,0.45)]"
                                    : "text-gray-600 hover:text-gray-900"
                            }`}
                        >
                            {source === "iharos" && <span className="w-2 h-2 rounded-full bg-gray-400" />}
                            <span>Saját bontott raktár</span>
                        </Link>
                        <Link
                            href={`/admin/inventory?${buildQuery({ source: "iharos", missing: undefined, page: "1" })}`}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                                source === "iharos"
                                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-[0_4px_12px_-2px_rgba(124,58,237,0.4)]"
                                    : "text-gray-600 hover:text-gray-900"
                            }`}
                        >
                            <span
                                className={`w-2 h-2 rounded-full ${
                                    source === "iharos" ? "bg-white" : "bg-gray-400"
                                }`}
                            />
                            <span>Iharos &amp; Goller</span>
                        </Link>
                    </div>

                    <Link
                        href="/admin/inventory/new"
                        className="inline-flex items-center justify-center gap-2 bg-[linear-gradient(135deg,#FF6B00,#FF4500)] hover:brightness-105 text-white font-extrabold text-xs sm:text-sm py-2.5 px-5 rounded-xl shadow-[0_8px_20px_-4px_rgba(255,85,0,0.5)] transition-all active:scale-95 whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4 stroke-[2.75]" />
                        <span>Új Alkatrész</span>
                    </Link>
                </div>
            </header>

            {/* 2. 4 Compact Inventory Stat Cards */}
            <InventoryStats
                totalListings={statTotalListings}
                activeListings={statActiveListings}
                totalPieces={statTotalPieces}
                totalValue={statTotalValue}
                missingDataCount={statMissingDataCount}
                b2bCount={b2bCount}
                b2bLastSync={b2bLastSync}
                isMissingFilterActive={missingOnly}
            />

            {/* 3. Search & Filter Bar */}
            <InventoryFilters makes={makeOptions} models={modelOptions} partItems={partItemOptions} />

            {/* 4. Modernized Inventory Table */}
            <InventoryTable
                parts={parts}
                brands={fullBrands}
                models={fullModels}
                categories={dbCategories}
                subcategories={dbSubcategories}
                partItems={fullPartItems}
            />

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex flex-col items-center gap-3 pt-2">
                    <div className="flex items-center gap-2 bg-white/85 backdrop-blur-md border border-white px-4 py-2 rounded-full shadow-sm">
                        {page > 1 && (
                            <Link
                                href={`/admin/inventory?${buildQuery({ page: String(page - 1) })}`}
                                className="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-gray-700 hover:bg-orange-50 hover:text-[#FF5500] transition-colors"
                            >
                                ← Előző
                            </Link>
                        )}
                        <span className="text-xs font-black text-gray-600 px-3 tabular-nums">
                            {page} / {totalPages}. oldal
                        </span>
                        {page < totalPages && (
                            <Link
                                href={`/admin/inventory?${buildQuery({ page: String(page + 1) })}`}
                                className="px-3.5 py-1.5 rounded-full text-xs font-extrabold text-gray-700 hover:bg-orange-50 hover:text-[#FF5500] transition-colors"
                            >
                                Következő →
                            </Link>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
