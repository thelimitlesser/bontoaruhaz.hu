export const dynamic = "force-dynamic";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Package, Clock, Truck, AlertTriangle, Plus, DollarSign, Box } from "lucide-react";
import { BulkSyncButton } from "./bulk-sync-button";
import { SyncTrigger } from "./sync-trigger";
import { OrderSearch } from "./order-search";
import { OrdersFilters } from "./orders-filters";
import { OrderRowActions } from "./order-row-actions";
import { getLastPxpSync } from "@/app/actions/shipping";

export default async function OrdersPage({
    searchParams,
}: {
    searchParams: Promise<{
        status?: string;
        payment?: string;
        shipping?: string;
        todo?: string;
        date?: string;
        page?: string;
        q?: string;
    }>;
}) {
    const params = await searchParams;
    const { status, payment, shipping, todo, date, q } = params;
    const page = Math.max(1, parseInt(params.page || "1"));
    const pageSize = 100;
    const skip = (page - 1) * pageSize;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const where: any = {};
    if (todo === "true") {
        where.status = {
            in: ["PENDING", "ORDERED_FROM_SUPPLIER", "READY_FOR_PICKUP", "PROCESSING"],
        };
    }
    if (status) {
        where.status = status;
    }

    if (q) {
        where.OR = [
            { id: { contains: q, mode: "insensitive" } },
            { shippingAddress: { contains: q, mode: "insensitive" } },
            { billingAddress: { contains: q, mode: "insensitive" } },
            { user: { fullName: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
        ];
    }

    if (payment === "PAID") {
        where.paymentStatus = { in: ["PAID", "AUTHORIZED"] };
    } else if (payment === "PENDING") {
        where.paymentStatus = "PENDING";
    }

    if (shipping) {
        if (shipping === "DELIVERY") {
            where.shippingMethod = { in: ["DELIVERY", "PANNON_XP"] };
        } else {
            where.shippingMethod = shipping;
        }
    }

    if (date === "today") {
        where.createdAt = { gte: startOfToday };
    } else if (date === "week") {
        where.createdAt = { gte: startOfWeek };
    } else if (date === "month") {
        where.createdAt = { gte: startOfMonth };
    }

    const [
        orders,
        totalOrders,
        allOrdersCount,
        todoCount,
        pendingApprovalCount,
        packingCount,
        shippedCount,
        todayPaidOrders,
        syncData,
    ] = await Promise.all([
        prisma.order.findMany({
            where,
            take: pageSize,
            skip,
            orderBy: { createdAt: "desc" },
            include: {
                user: true,
                items: {
                    include: {
                        part: {
                            select: {
                                id: true,
                                name: true,
                                images: true,
                                partnerId: true,
                                partner: { select: { businessName: true } },
                            },
                        },
                    },
                },
            },
        }),
        prisma.order.count({ where }),
        prisma.order.count(),
        prisma.order.count({
            where: {
                status: {
                    in: ["PENDING", "ORDERED_FROM_SUPPLIER", "READY_FOR_PICKUP", "PROCESSING"],
                },
            },
        }),
        prisma.order.count({ where: { status: "PENDING" } }),
        prisma.order.count({ where: { status: { in: ["PROCESSING", "READY_FOR_PICKUP"] } } }),
        prisma.order.count({ where: { status: "SHIPPED" } }),
        prisma.order.findMany({
            where: {
                paymentStatus: { in: ["PAID", "AUTHORIZED"] },
                createdAt: { gte: startOfToday },
            },
            select: { totalAmount: true },
        }),
        getLastPxpSync(),
    ]);

    const todayRevenue = todayPaidOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const todayPaidCount = todayPaidOrders.length;
    const totalPages = Math.ceil(totalOrders / pageSize);
    const lastSyncAt = syncData.success && syncData.lastSync ? syncData.lastSync.createdAt : null;

    const buildHref = (overrides: Record<string, string | undefined>) => {
        const merged: Record<string, string> = {};
        Object.entries(overrides).forEach(([k, v]) => {
            if (v) merged[k] = v;
        });
        const qs = new URLSearchParams(merged).toString();
        return qs ? `/admin/orders?${qs}` : "/admin/orders";
    };

    const isAllTabActive = todo !== "true" && !status;
    const isTodoTabActive = todo === "true";

    return (
        <div className="w-full space-y-6 text-gray-900 pb-12">
            <SyncTrigger lastSyncAt={lastSyncAt} />

            {/* 1. Floating Glassmorphism Header Card - Compact Single Row */}
            <header className="w-full bg-white/85 backdrop-blur-xl border border-white rounded-3xl px-5 py-4 sm:px-6 sm:py-5 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 leading-none">
                        Rendelések
                    </h1>

                    {/* Quick-View Tabs */}
                    <div className="inline-flex items-center p-1 rounded-full bg-gray-100/90 border border-gray-200/80">
                        <Link
                            href="/admin/orders"
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition-all whitespace-nowrap ${
                                isAllTabActive
                                    ? "bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white shadow-[0_4px_12px_-2px_rgba(255,85,0,0.45)]"
                                    : "text-gray-600 hover:text-gray-900"
                            }`}
                        >
                            <span>Összes rendelés ({allOrdersCount})</span>
                        </Link>
                        <Link
                            href="/admin/orders?todo=true"
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition-all whitespace-nowrap ${
                                isTodoTabActive
                                    ? "bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white shadow-[0_4px_12px_-2px_rgba(255,85,0,0.45)]"
                                    : "text-gray-600 hover:text-gray-900"
                            }`}
                        >
                            <AlertTriangle className={`w-3.5 h-3.5 ${isTodoTabActive ? "text-white" : "text-[#FF5500]"}`} />
                            <span>Feldolgozásra vár ({todoCount})</span>
                        </Link>
                    </div>
                </div>

                {/* Right: Search + Bulk Sync in the same row */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                    <OrderSearch />
                    <BulkSyncButton />
                </div>
            </header>

            {/* 2. 4 Clickable KPI Quick-Filter Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* 1. Jóváhagyásra vár */}
                <Link
                    href={status === "PENDING" ? "/admin/orders" : "/admin/orders?status=PENDING"}
                    className={`backdrop-blur-md rounded-2xl p-5 transition-all flex flex-col justify-between gap-3 ${
                        status === "PENDING"
                            ? "bg-orange-50/95 border-2 border-[#FF5500] shadow-[0_12px_28px_-8px_rgba(255,85,0,0.3)]"
                            : "bg-white/90 border border-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] hover:border-orange-300 hover:-translate-y-0.5"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-[#FF5500] shrink-0">
                            <Clock className="w-4 h-4" />
                        </div>
                        <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">
                            Jóváhagyásra vár
                        </p>
                    </div>
                    <div className="text-2xl font-black text-gray-900 tracking-tight tabular-nums leading-none">
                        {pendingApprovalCount} rendelés
                    </div>
                    <p className="text-[11px] font-semibold text-gray-500">
                        Kattints a jóváhagyásra váró rendelések szűréséhez
                    </p>
                </Link>

                {/* 2. Csomagolásra vár */}
                <Link
                    href={status === "PROCESSING" ? "/admin/orders" : "/admin/orders?status=PROCESSING"}
                    className={`backdrop-blur-md rounded-2xl p-5 transition-all flex flex-col justify-between gap-3 ${
                        status === "PROCESSING"
                            ? "bg-blue-50/95 border-2 border-blue-500 shadow-[0_12px_28px_-8px_rgba(59,130,246,0.25)]"
                            : "bg-white/90 border border-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] hover:border-blue-300 hover:-translate-y-0.5"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0">
                            <Package className="w-4 h-4" />
                        </div>
                        <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">
                            Csomagolásra vár
                        </p>
                    </div>
                    <div className="text-2xl font-black text-gray-900 tracking-tight tabular-nums leading-none">
                        {packingCount} csomag
                    </div>
                    <p className="text-[11px] font-semibold text-gray-500">
                        Csomagolás és futárcímke nyomtatás alatt
                    </p>
                </Link>

                {/* 3. Kézbesítés alatt */}
                <Link
                    href={status === "SHIPPED" ? "/admin/orders" : "/admin/orders?status=SHIPPED"}
                    className={`backdrop-blur-md rounded-2xl p-5 transition-all flex flex-col justify-between gap-3 ${
                        status === "SHIPPED"
                            ? "bg-emerald-50/95 border-2 border-emerald-500 shadow-[0_12px_28px_-8px_rgba(16,185,129,0.25)]"
                            : "bg-white/90 border border-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] hover:border-emerald-300 hover:-translate-y-0.5"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shrink-0">
                            <Truck className="w-4 h-4" />
                        </div>
                        <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">
                            Kézbesítés alatt
                        </p>
                    </div>
                    <div className="text-2xl font-black text-gray-900 tracking-tight tabular-nums leading-none">
                        {shippedCount} úton
                    </div>
                    <p className="text-[11px] font-semibold text-gray-500">
                        Átadva a Pannon XP futárszolgálatnak
                    </p>
                </Link>

                {/* 4. Napi Forgalom */}
                <Link
                    href={date === "today" ? "/admin/orders" : "/admin/orders?date=today"}
                    className={`backdrop-blur-md rounded-2xl p-5 transition-all flex flex-col justify-between gap-3 ${
                        date === "today"
                            ? "bg-orange-50/95 border-2 border-[#FF5500] shadow-[0_12px_28px_-8px_rgba(255,85,0,0.3)]"
                            : "bg-white/90 border border-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] hover:border-orange-300 hover:-translate-y-0.5"
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shrink-0">
                            <DollarSign className="w-4 h-4" />
                        </div>
                        <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">
                            Napi Forgalom
                        </p>
                    </div>
                    <div className="flex items-end justify-between gap-2">
                        <div className="text-2xl font-black text-gray-900 tracking-tight tabular-nums leading-none">
                            {todayRevenue.toLocaleString("hu-HU")} Ft
                        </div>
                        <svg viewBox="0 0 80 28" className="w-16 h-6 overflow-visible shrink-0">
                            <defs>
                                <linearGradient id="dailyRevSpark" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#FF5500" stopOpacity="0.28" />
                                    <stop offset="100%" stopColor="#FF5500" stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            <path
                                d="M 0,24 L 16,18 L 32,20 L 48,12 L 64,14 L 80,4 L 80,28 L 0,28 Z"
                                fill="url(#dailyRevSpark)"
                            />
                            <path
                                d="M 0,24 L 16,18 L 32,20 L 48,12 L 64,14 L 80,4"
                                fill="none"
                                stroke="#FF5500"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                    </div>
                    <p className="text-[11px] font-bold text-emerald-700">
                        {todayPaidCount} mai sikeres kifizetés
                    </p>
                </Link>
            </div>

            {/* 3. Clean Single-Row Filter Bar */}
            <OrdersFilters />

            {/* 4. Modernized Orders Table (rounded-3xl) */}
            <div className="bg-white/90 backdrop-blur-md border border-white shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm min-w-[980px]">
                        <thead>
                            <tr className="bg-gradient-to-r from-[#FF6B00] via-[#FF5500] to-amber-400 text-white">
                                <th className="px-6 py-4 font-black uppercase tracking-wider text-[11px] text-white">
                                    Rendelés ID
                                </th>
                                <th className="px-5 py-4 font-black uppercase tracking-wider text-[11px] text-white">
                                    Vásárló &amp; Tétel
                                </th>
                                <th className="px-5 py-4 font-black uppercase tracking-wider text-[11px] text-white">
                                    Dátum
                                </th>
                                <th className="px-5 py-4 font-black uppercase tracking-wider text-[11px] text-white text-left">
                                    Összeg
                                </th>
                                <th className="px-5 py-4 font-black uppercase tracking-wider text-[11px] text-white text-left">
                                    Szállítás / Fizetés
                                </th>
                                <th className="px-5 py-4 font-black uppercase tracking-wider text-[11px] text-white text-left">
                                    Állapot
                                </th>
                                <th className="px-6 py-4 font-black uppercase tracking-wider text-[11px] text-white text-left">
                                    Műveletek
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {orders.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-16 text-center text-gray-400 font-semibold">
                                        Nincs a szűrésnek megfelelő rendelés a rendszerben.
                                    </td>
                                </tr>
                            ) : (
                                orders.map((order: any) => {
                                    let customerName = "Vendég";
                                    let customerEmail = "Nincs email";

                                    try {
                                        const shipObj = JSON.parse(order.shippingAddress || "{}");
                                        const billObj = JSON.parse(order.billingAddress || "{}");
                                        customerName = order.user?.fullName || shipObj.name || billObj.name || "Vendég";
                                        customerEmail = order.user?.email || shipObj.email || billObj.email || "Nincs email";
                                    } catch {
                                        customerName = order.user?.fullName || "Vendég";
                                        customerEmail = order.user?.email || "Nincs email";
                                    }

                                    const firstItem = order.items?.[0];
                                    const extraItemsCount = Math.max(0, (order.items?.length || 0) - 1);
                                    const firstItemName =
                                        firstItem?.productName || firstItem?.part?.name || null;
                                    const rawImages = firstItem?.part?.images || "";
                                    const firstThumb =
                                        rawImages && rawImages.trim() !== "[]"
                                            ? rawImages.split(",")[0].trim()
                                            : "";

                                    const b2bCount = (order.items || []).filter(
                                        (it: any) =>
                                            it.part?.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a" ||
                                            (it.part?.partnerId &&
                                                ![
                                                    "7a0d12f3-f0dc-4063-98e8-4be3e3e63441",
                                                    "12c95703-7946-483e-8709-c09de7bd0f37",
                                                    "150b96b9-81e5-4e98-874e-6b5c7f21a464",
                                                ].includes(it.part.partnerId))
                                    ).length;
                                    const isMixedB2b = b2bCount > 0 && b2bCount < (order.items || []).length;

                                    return (
                                        <tr key={order.id} className="group hover:bg-orange-50/35 transition-colors">
                                            <td className="px-6 py-4 align-middle">
                                                <div className="flex flex-col gap-1.5">
                                                    <div className={`font-mono text-xs px-3 py-1.5 rounded-lg w-fit font-black uppercase tracking-wide ${getOrderIdBadgeClass(order.status)}`}>
                                                        #{order.id.slice(0, 8)}
                                                    </div>
                                                    {b2bCount > 0 && (
                                                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 w-fit">
                                                            {isMixedB2b ? "Vegyes · Iharos" : "Iharos"}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Customer & Ordered Part Thumbnail */}
                                            <td className="px-5 py-4 align-middle">
                                                <div className="flex flex-col gap-2 max-w-[300px]">
                                                    <div>
                                                        <div className="font-extrabold text-gray-900 text-sm leading-tight truncate">
                                                            {customerName}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 font-medium truncate">
                                                            {customerEmail}
                                                        </div>
                                                    </div>

                                                    {firstItemName && (
                                                        <div className="flex items-center gap-2.5 bg-gray-50/90 border border-gray-200/70 rounded-xl p-1.5 pr-2.5">
                                                            <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 overflow-hidden shrink-0 flex items-center justify-center">
                                                                {firstThumb ? (
                                                                    <img
                                                                        src={firstThumb}
                                                                        alt={firstItemName}
                                                                        className="w-full h-full object-cover"
                                                                    />
                                                                ) : (
                                                                    <Box className="w-4 h-4 text-gray-400" />
                                                                )}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-xs font-bold text-gray-800 truncate leading-tight">
                                                                    {firstItemName}
                                                                </p>
                                                                {extraItemsCount > 0 && (
                                                                    <p className="text-[10px] font-extrabold text-[#FF5500]">
                                                                        +{extraItemsCount} további tétel
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-5 py-4 align-middle font-semibold text-gray-600 whitespace-nowrap">
                                                <div>
                                                    {new Date(order.createdAt).toLocaleDateString("hu-HU", {
                                                        year: "numeric",
                                                        month: "2-digit",
                                                        day: "2-digit",
                                                    })}
                                                </div>
                                                <div className="text-[11px] text-gray-400">
                                                    {new Date(order.createdAt).toLocaleTimeString("hu-HU", {
                                                        hour: "2-digit",
                                                        minute: "2-digit",
                                                    })}
                                                </div>
                                            </td>

                                            <td className="px-5 py-4 align-middle text-left whitespace-nowrap">
                                                <span className="text-base font-black text-gray-900 tabular-nums">
                                                    {order.totalAmount.toLocaleString("hu-HU")} Ft
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 align-middle">
                                                <div className="flex flex-col gap-1.5">
                                                    <span
                                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-tight w-fit ${
                                                            order.shippingMethod === "PICKUP"
                                                                ? "bg-amber-50 text-amber-700 border border-amber-200/70"
                                                                : "bg-blue-50 text-blue-700 border border-blue-200/70"
                                                        }`}
                                                    >
                                                        {order.shippingMethod === "PICKUP" ? "Személyes" : "Futár"}
                                                    </span>
                                                    <span
                                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-tight w-fit ${
                                                            order.paymentStatus === "PAID"
                                                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                                                                : order.paymentMethod === "CARD"
                                                                    ? "bg-purple-50 text-purple-700 border border-purple-200/70"
                                                                    : "bg-rose-50 text-rose-700 border border-rose-200/70"
                                                        }`}
                                                    >
                                                        {order.paymentStatus === "PAID"
                                                            ? "Fizetve"
                                                            : order.paymentMethod === "CARD"
                                                                ? "Bankkártya (Zárolva)"
                                                                : "Utánvét"}
                                                    </span>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4 align-middle">
                                                <div className="flex flex-col gap-1.5">
                                                    <StatusBadge status={order.status} />
                                                    {order.status === "PENDING" && (
                                                        <div className="flex items-center gap-1 text-[10px] font-black text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 w-fit">
                                                            <Clock className="w-3 h-3" /> JÓVÁHAGYÁSRA VÁR
                                                        </div>
                                                    )}
                                                    {order.status === "READY_FOR_PICKUP" && (
                                                        <div className="flex items-center gap-1 text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 w-fit">
                                                            <Package className="w-3 h-3" /> ÁTVÉTELRE VÁR
                                                        </div>
                                                    )}
                                                    {order.status === "PROCESSING" && order.shippingMethod !== "PICKUP" && (
                                                        <div className="flex items-center gap-1 text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 w-fit">
                                                            <Package className="w-3 h-3" /> CSOMAGOLÁS
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 align-middle text-left whitespace-nowrap">
                                                <OrderRowActions
                                                    orderId={order.id}
                                                    status={order.status}
                                                    shippingMethod={order.shippingMethod}
                                                    trackingNumber={order.trackingNumber}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="p-5 border-t border-gray-100 bg-gray-50/50 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="text-xs text-gray-500 font-semibold">
                            Összesen <span className="font-black text-gray-900">{totalOrders}</span> rendelés &bull; Oldalanként {pageSize} találat
                        </div>
                        <div className="flex items-center gap-2">
                            {page > 1 && (
                                <Link
                                    href={buildHref({
                                        page: String(page - 1),
                                        status,
                                        payment,
                                        shipping,
                                        todo,
                                        date,
                                        q,
                                    })}
                                    className="px-4 py-2 bg-white border border-gray-200 rounded-full text-xs font-bold hover:border-[#FF5500] hover:text-[#FF5500] transition-all"
                                >
                                    ← Előző
                                </Link>
                            )}
                            <span className="px-4 py-2 bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white rounded-full text-xs font-black shadow-sm tabular-nums">
                                {page} / {totalPages}
                            </span>
                            {page < totalPages && (
                                <Link
                                    href={buildHref({
                                        page: String(page + 1),
                                        status,
                                        payment,
                                        shipping,
                                        todo,
                                        date,
                                        q,
                                    })}
                                    className="px-4 py-2 bg-white border border-gray-200 rounded-full text-xs font-bold hover:border-[#FF5500] hover:text-[#FF5500] transition-all"
                                >
                                    Következő →
                                </Link>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function getOrderIdBadgeClass(status: string) {
    if (status === "PENDING") {
        return "bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white shadow-[0_6px_16px_-4px_rgba(255,85,0,0.55)] animate-pulse";
    }
    if (status === "PROCESSING" || status === "READY_FOR_PICKUP" || status === "ORDERED_FROM_SUPPLIER") {
        return "bg-gradient-to-r from-purple-600 via-violet-500 to-fuchsia-500 text-white shadow-[0_6px_14px_-4px_rgba(147,51,234,0.45)]";
    }
    if (status === "SHIPPED") {
        return "bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.4)]";
    }
    return "bg-gray-100 text-gray-800 border border-gray-200";
}

function StatusBadge({ status }: { status: string }) {
    const styles: Record<string, { bg: string; text: string; border: string; dot: string }> = {
        PENDING: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", dot: "bg-amber-500" },
        ORDERED_FROM_SUPPLIER: { bg: "bg-fuchsia-50", text: "text-fuchsia-700", border: "border-fuchsia-200", dot: "bg-fuchsia-500" },
        PAID: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", dot: "bg-blue-500" },
        READY_FOR_PICKUP: { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", dot: "bg-orange-500" },
        PROCESSING: { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200", dot: "bg-purple-500" },
        SHIPPED: { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200", dot: "bg-indigo-500" },
        DELIVERED: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500" },
        CANCELLED: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200", dot: "bg-red-500" },
        RETURNED: { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", dot: "bg-orange-500" },
    };

    const labels: Record<string, string> = {
        PENDING: "Függőben",
        ORDERED_FROM_SUPPLIER: "Iharostól berendelve",
        PAID: "Fizetve",
        READY_FOR_PICKUP: "Átvehető",
        PROCESSING: "Feldolgozás alatt",
        SHIPPED: "Szállítva",
        DELIVERED: "Kézbesítve",
        CANCELLED: "Törölve",
        RETURNED: "Visszaküldve",
    };

    const style = styles[status] || {
        bg: "bg-gray-50",
        text: "text-gray-600",
        border: "border-gray-200",
        dot: "bg-gray-400",
    };

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border whitespace-nowrap ${style.bg} ${style.text} ${style.border}`}
        >
            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
            {labels[status] || status}
        </span>
    );
}
