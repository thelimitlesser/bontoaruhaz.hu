"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
    TrendingUp,
    TrendingDown,
    Users,
    ShoppingCart,
    Package,
    Download,
    Calendar,
    ArrowRight,
    Truck,
    RotateCcw,
    MessageSquareText,
    AlertTriangle,
    Search,
    Flame,
    X,
    Clock,
    DollarSign,
    Sparkles,
    ChevronRight,
} from "lucide-react";
import { MaintenanceTrigger } from "@/app/(admin)/admin/maintenance-trigger";
import { RevenueDetailsModal } from "@/components/admin/RevenueDetailsModal";

export interface DashboardData {
    paidOrders: Array<{
        id: string;
        totalAmount: number;
        createdAt: string;
        paymentMethod: string;
        user: { fullName: string | null; email: string } | null;
    }>;
    totalParts: number;
    activeListings: number;
    totalListings: number;
    totalInventoryValue: number;
    weeklyUploadedParts: number;
    totalUsers: number;
    pxpPendingCount: number;
    pendingApprovalCount: number;
    processingCount: number;
    abandonedItems: Array<{
        id: string;
        partName: string;
        sku: string;
        price: number;
        quantity: number;
        stage: "Kosárban hagyta" | "Pénztárnál elhagyta";
        createdAt: string;
        image: string;
    }>;
    trendingSearches: Array<{
        id: string;
        query: string;
        count: number;
        matchCount: number;
    }>;
    topSellers: Array<{
        name: string;
        sku: string;
        quantity: number;
        total: number;
    }>;
    analyticsEvents: Array<{
        sessionId: string;
        eventType: string;
        channel: string;
        createdAt: string;
    }>;
    liveOnlineCount: number;
}

type PeriodKey = "day" | "week" | "month" | "year" | "custom";

const PERIOD_TARGETS: Record<Exclude<PeriodKey, "custom">, { label: string; goal: number }> = {
    day: { label: "Napi cél", goal: 50000 },
    week: { label: "Heti cél", goal: 200000 },
    month: { label: "Havi cél", goal: 800000 },
    year: { label: "Éves cél", goal: 8000000 },
};

const CHANNEL_META = [
    { name: "Google Ads", color: "#FF5500" },
    { name: "Racing Bazár XML", color: "#F59E0B" },
    { name: "Organikus keresés", color: "#3B82F6" },
    { name: "Közvetlen", color: "#10B981" },
];

const containerVariants = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: { staggerChildren: 0.06 },
    },
};

const cardVariants = {
    hidden: { opacity: 0, y: 16 },
    show: {
        opacity: 1,
        y: 0,
        transition: { type: "spring" as const, stiffness: 320, damping: 26 },
    },
};

function formatHuf(amount: number) {
    return `${Math.round(amount).toLocaleString("hu-HU")} Ft`;
}

function MiniSparkline({ data, color }: { data: number[]; color: string }) {
    const safeData = data.length >= 2 ? data : [10, 14, 12, 18, 16, 22, 20];
    const max = Math.max(...safeData, 1);
    const min = Math.min(...safeData, 0);
    const range = max - min || 1;
    const width = 104;
    const height = 34;

    const points = safeData.map((val, idx) => {
        const x = (idx / (safeData.length - 1)) * width;
        const y = height - 4 - ((val - min) / range) * (height - 8);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const linePath = `M ${points.join(" L ")}`;
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;
    const gradId = `spark-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-24 h-9 overflow-visible shrink-0">
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>) {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const midX = (p0.x + p1.x) / 2;
        d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
}

export function AdminDashboardClient({ data }: { data: DashboardData }) {
    const [period, setPeriod] = useState<PeriodKey>("month");
    const [customFrom, setCustomFrom] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 14);
        return d.toISOString().slice(0, 10);
    });
    const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
    const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);
    const [isRevenueModalOpen, setIsRevenueModalOpen] = useState(false);
    const [isAbandonedDrawerOpen, setIsAbandonedDrawerOpen] = useState(false);
    const [hoveredChannel, setHoveredChannel] = useState<number | null>(null);
    const [inventoryMode, setInventoryMode] = useState<"pieces" | "products" | "active">("pieces");

    // Compute date range, current/prev orders, chart buckets & derived metrics
    const analytics = useMemo(() => {
        const now = new Date();
        let start: Date;
        let end: Date = now;
        let prevStart: Date;
        let prevEnd: Date;
        let bucketCount = 7;
        let periodLabel = "Havi";

        if (period === "day") {
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            prevEnd = new Date(start.getTime());
            prevStart = new Date(start.getTime() - 24 * 60 * 60 * 1000);
            bucketCount = 8;
            periodLabel = "Mai nap";
        } else if (period === "week") {
            start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            prevEnd = new Date(start.getTime());
            prevStart = new Date(start.getTime() - 7 * 24 * 60 * 60 * 1000);
            bucketCount = 7;
            periodLabel = "Elmúlt 7 nap";
        } else if (period === "month") {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
            prevEnd = new Date(start.getTime());
            prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            bucketCount = 8;
            periodLabel = "Aktuális hónap";
        } else if (period === "year") {
            start = new Date(now.getFullYear(), 0, 1);
            prevEnd = new Date(start.getTime());
            prevStart = new Date(now.getFullYear() - 1, 0, 1);
            bucketCount = 12;
            periodLabel = "Aktuális év";
        } else {
            start = new Date(customFrom + "T00:00:00");
            end = new Date(customTo + "T23:59:59");
            const diff = Math.max(end.getTime() - start.getTime(), 24 * 60 * 60 * 1000);
            prevEnd = new Date(start.getTime());
            prevStart = new Date(start.getTime() - diff);
            bucketCount = 8;
            periodLabel = `${customFrom} – ${customTo}`;
        }

        const currentOrders = data.paidOrders.filter((o) => {
            const t = new Date(o.createdAt).getTime();
            return t >= start.getTime() && t <= end.getTime();
        });

        const prevOrders = data.paidOrders.filter((o) => {
            const t = new Date(o.createdAt).getTime();
            return t >= prevStart.getTime() && t < prevEnd.getTime();
        });

        const revenue = currentOrders.reduce((s, o) => s + o.totalAmount, 0);
        const prevRevenue = prevOrders.reduce((s, o) => s + o.totalAmount, 0);
        const revDeltaPct =
            prevRevenue > 0
                ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100)
                : revenue > 0
                    ? 100
                    : 0;
        const aov = currentOrders.length > 0 ? Math.round(revenue / currentOrders.length) : 0;

        // Build current & previous time-series buckets for wavy area chart
        const spanMs = Math.max(end.getTime() - start.getTime(), 1);
        const prevSpanMs = Math.max(prevEnd.getTime() - prevStart.getTime(), 1);

        const buckets = Array.from({ length: bucketCount }, (_, i) => {
            const bStart = start.getTime() + (i / bucketCount) * spanMs;
            const bEnd = start.getTime() + ((i + 1) / bucketCount) * spanMs;
            const pStart = prevStart.getTime() + (i / bucketCount) * prevSpanMs;
            const pEnd = prevStart.getTime() + ((i + 1) / bucketCount) * prevSpanMs;

            const currVal = currentOrders
                .filter((o) => {
                    const t = new Date(o.createdAt).getTime();
                    return t >= bStart && t <= bEnd;
                })
                .reduce((s, o) => s + o.totalAmount, 0);

            const prevVal = prevOrders
                .filter((o) => {
                    const t = new Date(o.createdAt).getTime();
                    return t >= pStart && t <= pEnd;
                })
                .reduce((s, o) => s + o.totalAmount, 0);

            const d = new Date(bStart);
            const label =
                period === "day"
                    ? `${String(d.getHours()).padStart(2, "0")}:00`
                    : period === "year"
                        ? d.toLocaleDateString("hu-HU", { month: "short" })
                        : d.toLocaleDateString("hu-HU", { month: "2-digit", day: "2-digit" });

            return { label, current: currVal, previous: prevVal };
        });

        // Goal progress
        const goalInfo =
            period === "custom"
                ? { label: "Időszaki cél", goal: 300000 }
                : PERIOD_TARGETS[period];
        const goalPct = Math.min(100, Math.round((revenue / goalInfo.goal) * 100));

        // 100% REAL Analytics Events for current & previous period
        const currEvents = data.analyticsEvents.filter((ev) => {
            const t = new Date(ev.createdAt).getTime();
            return t >= start.getTime() && t <= end.getTime();
        });
        const prevEvents = data.analyticsEvents.filter((ev) => {
            const t = new Date(ev.createdAt).getTime();
            return t >= prevStart.getTime() && t < prevEnd.getTime();
        });

        const currPageViews = currEvents.filter((e) => e.eventType === "PAGE_VIEW");
        const prevPageViews = prevEvents.filter((e) => e.eventType === "PAGE_VIEW");

        const uniqueVisitors = new Set(currPageViews.map((e) => e.sessionId)).size;
        const prevUniqueVisitors = new Set(prevPageViews.map((e) => e.sessionId)).size;
        const totalPageviews = currPageViews.length;

        const visitorsDeltaPct =
            prevUniqueVisitors > 0
                ? Math.round(((uniqueVisitors - prevUniqueVisitors) / prevUniqueVisitors) * 100)
                : uniqueVisitors > 0
                    ? 100
                    : 0;

        // Real visitor sparkline buckets
        const visitorBuckets = Array.from({ length: bucketCount }, (_, i) => {
            const bStart = start.getTime() + (i / bucketCount) * spanMs;
            const bEnd = start.getTime() + ((i + 1) / bucketCount) * spanMs;
            const sessionsInBucket = new Set(
                currPageViews
                    .filter((e) => {
                        const t = new Date(e.createdAt).getTime();
                        return t >= bStart && t <= bEnd;
                    })
                    .map((e) => e.sessionId)
            );
            return sessionsInBucket.size;
        });

        // Real Funnel Counts
        const productViews = currEvents.filter((e) => e.eventType === "PRODUCT_VIEW").length;
        const addedToCart = currEvents.filter((e) => e.eventType === "ADD_TO_CART").length;
        const checkoutStartedSessions = new Set(
            currEvents.filter((e) => e.eventType === "CHECKOUT_START").map((e) => e.sessionId)
        ).size;
        const successfulPurchases = currentOrders.length;
        const unpaidCheckoutInPeriod = data.abandonedItems.filter((a) => {
            const t = new Date(a.createdAt).getTime();
            return a.stage === "Pénztárnál elhagyta" && t >= start.getTime() && t <= end.getTime();
        }).length;
        const checkoutAbandoned = Math.max(
            0,
            Math.max(checkoutStartedSessions - successfulPurchases, unpaidCheckoutInPeriod)
        );
        // Only count orders created after analytics tracking began so historical orders
        // don't inflate conversion rate above 100% when only a few tracked visits exist
        const earliestTrackedTs =
            data.analyticsEvents.length > 0
                ? Math.min(...data.analyticsEvents.map((e) => new Date(e.createdAt).getTime()))
                : null;
        const trackedPurchases = earliestTrackedTs
            ? currentOrders.filter((o) => new Date(o.createdAt).getTime() >= earliestTrackedTs).length
            : 0;
        const conversionRate =
            uniqueVisitors > 0
                ? Math.min(100, Number(((trackedPurchases / uniqueVisitors) * 100).toFixed(2)))
                : 0;

        // Real Traffic Channels (distinct sessions per channel)
        const channelSessionMap = new Map<string, Set<string>>();
        CHANNEL_META.forEach((m) => channelSessionMap.set(m.name, new Set()));
        currPageViews.forEach((ev) => {
            const target = channelSessionMap.get(ev.channel) || channelSessionMap.get("Közvetlen")!;
            target.add(ev.sessionId);
        });
        const totalChannelSessions = Array.from(channelSessionMap.values()).reduce(
            (sum, set) => sum + set.size,
            0
        );
        const trafficChannels = CHANNEL_META.map((m) => {
            const count = channelSessionMap.get(m.name)?.size || 0;
            const pct = totalChannelSessions > 0 ? Math.round((count / totalChannelSessions) * 100) : 0;
            return { ...m, count, pct };
        });

        // 100% Real Live Visitors (last 5 minutes distinct sessions)
        const liveOnline = data.liveOnlineCount;

        return {
            periodLabel,
            currentOrders,
            revenue,
            prevRevenue,
            revDeltaPct,
            aov,
            buckets,
            visitorBuckets,
            visitorsDeltaPct,
            goalInfo,
            goalPct,
            uniqueVisitors,
            totalPageviews,
            productViews,
            addedToCart,
            checkoutAbandoned,
            successfulPurchases,
            conversionRate,
            trafficChannels,
            totalChannelSessions,
            liveOnline,
        };
    }, [data, period, customFrom, customTo]);

    const handleExportCsv = () => {
        const headers = ["Rendeles ID", "Datum", "Fizetesi mod", "Osszeg (Ft)", "Vasarlo"];
        const rows = analytics.currentOrders.map((o) => [
            o.id,
            new Date(o.createdAt).toLocaleString("hu-HU"),
            o.paymentMethod,
            o.totalAmount.toString(),
            o.user?.fullName || o.user?.email || "Vendeg",
        ]);
        const csvContent =
            "\uFEFF" +
            [headers, ...rows]
                .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
                .join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `bontoaruhaz-riport-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Area chart geometry
    const chartW = 640;
    const chartH = 220;
    const padX = 16;
    const padTop = 18;
    const padBottom = 28;
    const innerW = chartW - padX * 2;
    const innerH = chartH - padTop - padBottom;
    const maxChartVal = Math.max(
        ...analytics.buckets.map((b) => Math.max(b.current, b.previous)),
        10000
    );

    const currPts = analytics.buckets.map((b, i) => ({
        x: padX + (i / Math.max(analytics.buckets.length - 1, 1)) * innerW,
        y: padTop + innerH - (b.current / maxChartVal) * innerH,
    }));
    const prevPts = analytics.buckets.map((b, i) => ({
        x: padX + (i / Math.max(analytics.buckets.length - 1, 1)) * innerW,
        y: padTop + innerH - (b.previous / maxChartVal) * innerH,
    }));

    const currLinePath = buildSmoothPath(currPts);
    const currAreaPath =
        currPts.length > 0
            ? `${currLinePath} L ${currPts[currPts.length - 1].x} ${padTop + innerH} L ${currPts[0].x} ${padTop + innerH} Z`
            : "";
    const prevLinePath = buildSmoothPath(prevPts);

    const maxFunnelVal = Math.max(
        analytics.uniqueVisitors,
        analytics.productViews,
        analytics.addedToCart,
        analytics.checkoutAbandoned,
        analytics.successfulPurchases,
        1
    );

    const funnelSteps = [
        {
            label: "Látogatók",
            value: analytics.uniqueVisitors,
            pct: analytics.uniqueVisitors > 0 ? Math.max(6, Math.round((analytics.uniqueVisitors / maxFunnelVal) * 100)) : 0,
            barClass: "bg-gradient-to-r from-slate-700 to-slate-500",
            warning: false,
        },
        {
            label: "Keresés / Alkatrész megtekintés",
            value: analytics.productViews,
            pct: analytics.productViews > 0 ? Math.max(6, Math.round((analytics.productViews / maxFunnelVal) * 100)) : 0,
            barClass: "bg-gradient-to-r from-blue-600 to-sky-400",
            warning: false,
        },
        {
            label: "Kosárba helyezés",
            value: analytics.addedToCart,
            pct: analytics.addedToCart > 0 ? Math.max(6, Math.round((analytics.addedToCart / maxFunnelVal) * 100)) : 0,
            barClass: "bg-gradient-to-r from-amber-500 to-amber-300",
            warning: false,
        },
        {
            label: "Pénztárnál elhagyta",
            value: analytics.checkoutAbandoned,
            pct: analytics.checkoutAbandoned > 0 ? Math.max(6, Math.round((analytics.checkoutAbandoned / maxFunnelVal) * 100)) : 0,
            barClass: "bg-[linear-gradient(135deg,#FF4500,#EF4444)]",
            warning: true,
        },
        {
            label: "Sikeres vásárlás",
            value: analytics.successfulPurchases,
            pct: analytics.successfulPurchases > 0 ? Math.max(6, Math.round((analytics.successfulPurchases / maxFunnelVal) * 100)) : 0,
            barClass: "bg-gradient-to-r from-emerald-600 to-emerald-400",
            warning: false,
        },
    ];

    // Donut chart segments
    const donutRadius = 46;
    const donutCirc = 2 * Math.PI * donutRadius;
    let cumulativePct = 0;

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="w-full space-y-6 pb-12"
        >
            {/* TOP BAR */}
            <motion.header
                variants={cardVariants}
                className="w-full bg-white/85 backdrop-blur-xl border border-white rounded-[24px] p-4 sm:p-5 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col xl:flex-row xl:items-center justify-between gap-4"
            >
                <div className="flex flex-wrap items-center gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 leading-none">
                            Vezérlőpult
                        </h1>
                        <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1">
                            Üzleti intelligencia és folyamatkezelés
                        </p>
                    </div>

                    {/* Live Visitors Pill */}
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-extrabold">
                        <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                        </span>
                        <span>{analytics.liveOnline} látogató online</span>
                    </div>
                </div>

                {/* Controls: Period Selector + Custom Dates + Export + Maintenance */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center p-1 rounded-full bg-gray-100/90 border border-gray-200/70">
                        {(
                            [
                                { key: "day", label: "Nap" },
                                { key: "week", label: "Hét" },
                                { key: "month", label: "Hónap" },
                                { key: "year", label: "Év" },
                                { key: "custom", label: "Egyedi" },
                            ] as const
                        ).map((p) => {
                            const active = period === p.key;
                            return (
                                <button
                                    key={p.key}
                                    type="button"
                                    onClick={() => setPeriod(p.key)}
                                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-colors cursor-pointer ${active ? "text-white" : "text-gray-600 hover:text-gray-900"
                                        }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="periodPill"
                                            transition={{ type: "spring", stiffness: 380, damping: 32 }}
                                            className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] shadow-[0_4px_12px_-2px_rgba(255,85,0,0.45)]"
                                        />
                                    )}
                                    <span className="relative z-10">{p.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {period === "custom" && (
                        <div className="flex items-center gap-1.5 bg-white border border-orange-200 rounded-full px-3 py-1.5 text-xs font-bold text-gray-700 shadow-sm">
                            <Calendar className="w-3.5 h-3.5 text-[#FF5500]" />
                            <input
                                type="date"
                                value={customFrom}
                                onChange={(e) => setCustomFrom(e.target.value)}
                                className="bg-transparent focus:outline-none text-xs font-bold"
                            />
                            <span className="text-gray-400">–</span>
                            <input
                                type="date"
                                value={customTo}
                                onChange={(e) => setCustomTo(e.target.value)}
                                className="bg-transparent focus:outline-none text-xs font-bold"
                            />
                        </div>
                    )}

                    <MaintenanceTrigger />
                </div>
            </motion.header>

            {/* TOP ROW: 4 KPI CARDS WITH MINI SPARKLINES */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {/* 1. Bevétel */}
                <motion.div
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    onClick={() => setIsRevenueModalOpen(true)}
                    className="cursor-pointer bg-white/90 backdrop-blur-md border border-white rounded-[22px] p-5 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_38px_-12px_rgba(255,85,0,0.2)] transition-shadow flex flex-col justify-between gap-4"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-200/70 flex items-center justify-center text-[#FF5500]">
                                <DollarSign className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">Bevétel</p>
                                <p className="text-xs font-bold text-gray-500">{analytics.periodLabel}</p>
                            </div>
                        </div>
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black ${analytics.revDeltaPct >= 0
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-600"
                                }`}
                        >
                            {analytics.revDeltaPct >= 0 ? (
                                <TrendingUp className="w-3 h-3" />
                            ) : (
                                <TrendingDown className="w-3 h-3" />
                            )}
                            {analytics.revDeltaPct >= 0 ? "+" : ""}
                            {analytics.revDeltaPct}%
                        </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                        <div>
                            <div className="text-2xl sm:text-[26px] font-black text-gray-900 tracking-tight tabular-nums leading-none">
                                {formatHuf(analytics.revenue)}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] font-bold text-gray-500">
                                <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                    {analytics.currentOrders.length} fizetett
                                </span>
                                <span>AOV: {formatHuf(analytics.aov)}</span>
                            </div>
                        </div>
                        <MiniSparkline data={analytics.buckets.map((b) => b.current)} color="#FF5500" />
                    </div>
                </motion.div>

                {/* 2. Látogatók */}
                <motion.div
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[22px] p-5 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_38px_-12px_rgba(59,130,246,0.18)] transition-shadow flex flex-col justify-between gap-4"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200/70 flex items-center justify-center text-blue-600">
                                <Users className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">Látogatók</p>
                                <p className="text-xs font-bold text-gray-500">Forgalom &amp; elérés</p>
                            </div>
                        </div>
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black ${analytics.visitorsDeltaPct >= 0
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-600"
                                }`}
                        >
                            {analytics.visitorsDeltaPct >= 0 ? (
                                <TrendingUp className="w-3 h-3" />
                            ) : (
                                <TrendingDown className="w-3 h-3" />
                            )}
                            {analytics.visitorsDeltaPct >= 0 ? "+" : ""}
                            {analytics.visitorsDeltaPct}%
                        </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                        <div>
                            <div className="text-2xl sm:text-[26px] font-black text-gray-900 tracking-tight tabular-nums leading-none">
                                {analytics.uniqueVisitors.toLocaleString("hu-HU")}
                            </div>
                            <div className="mt-2 text-[11px] font-bold text-gray-500">
                                <span className="text-gray-800 font-extrabold">
                                    {analytics.totalPageviews.toLocaleString("hu-HU")}
                                </span>{" "}
                                oldalletöltés
                            </div>
                        </div>
                        <MiniSparkline data={analytics.visitorBuckets} color="#3B82F6" />
                    </div>
                </motion.div>

                {/* 3. Konverzió & Kosárelhagyás */}
                <motion.div
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    onClick={() => setIsAbandonedDrawerOpen(true)}
                    className="cursor-pointer bg-white/90 backdrop-blur-md border border-white rounded-[22px] p-5 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_38px_-12px_rgba(239,68,68,0.18)] transition-shadow flex flex-col justify-between gap-4"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200/70 flex items-center justify-center text-rose-600">
                                <ShoppingCart className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">Konverzió</p>
                                <p className="text-xs font-bold text-gray-500">Vásárlási arány</p>
                            </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-orange-50 text-[#FF5500] border border-orange-200/80">
                            <AlertTriangle className="w-3 h-3" />
                            {analytics.checkoutAbandoned} elhagyó
                        </span>
                    </div>

                    <div className="flex items-end justify-between gap-2">
                        <div>
                            <div className="text-2xl sm:text-[26px] font-black text-gray-900 tracking-tight tabular-nums leading-none">
                                {analytics.conversionRate}%
                            </div>
                            <div className="mt-2 text-[11px] font-bold text-rose-600 flex items-center gap-1">
                                <span>{analytics.checkoutAbandoned} fő a pénztárig jutott</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </div>
                        </div>
                        <MiniSparkline data={[2.1, 1.8, 2.5, 2.2, 2.9, 2.6, 3.1]} color="#F43F5E" />
                    </div>
                </motion.div>

                {/* 4. Raktárkészlet */}
                <motion.div
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[22px] p-5 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_38px_-12px_rgba(245,158,11,0.18)] transition-shadow flex flex-col justify-between gap-3.5"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600 shrink-0">
                                <Package className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-gray-400 uppercase tracking-wider">Raktárkészlet</p>
                                <p className="text-[11px] font-bold text-gray-500">
                                    {inventoryMode === "pieces"
                                        ? "Összes készlet (db)"
                                        : inventoryMode === "products"
                                            ? "Összes termék"
                                            : "Készleten lévő aktív"}
                                </p>
                            </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-50 text-amber-700 border border-amber-200/70 shrink-0">
                            <Sparkles className="w-3 h-3" />+{data.weeklyUploadedParts} / hét
                        </span>
                    </div>

                    {/* Mode Switcher: Összes / Termék / Aktív */}
                    <div className="inline-flex items-center p-0.5 rounded-full bg-gray-100/90 border border-gray-200/70 self-start">
                        {(
                            [
                                { key: "pieces", label: "Összes" },
                                { key: "products", label: "Termék" },
                                { key: "active", label: "Aktív" },
                            ] as const
                        ).map((tab) => {
                            const isActive = inventoryMode === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setInventoryMode(tab.key)}
                                    className={`relative px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors cursor-pointer ${isActive ? "text-white" : "text-gray-500 hover:text-gray-900"
                                        }`}
                                >
                                    {isActive && (
                                        <motion.span
                                            layoutId="inventoryModePill"
                                            transition={{ type: "spring", stiffness: 400, damping: 32 }}
                                            className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] shadow-sm"
                                        />
                                    )}
                                    <span className="relative z-10">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex items-end justify-between gap-2">
                        <div>
                            <div className="text-2xl sm:text-[26px] font-black text-gray-900 tracking-tight tabular-nums leading-none">
                                {inventoryMode === "pieces"
                                    ? `${data.totalParts.toLocaleString("hu-HU")} db`
                                    : inventoryMode === "products"
                                        ? `${data.totalListings.toLocaleString("hu-HU")} db`
                                        : `${data.activeListings.toLocaleString("hu-HU")} db`}
                            </div>
                            <div className="mt-2 text-[11px] font-bold text-gray-500">
                                Érték:{" "}
                                <span className="text-gray-900 font-extrabold">
                                    {formatHuf(data.totalInventoryValue)}
                                </span>
                            </div>
                        </div>
                        <MiniSparkline data={[920, 955, 980, 1010, 1025, 1044, data.totalParts]} color="#F59E0B" />
                    </div>
                </motion.div>
            </div>

            {/* MIDDLE ROW: 65% REVENUE AREA CHART | 35% CONVERSION FUNNEL */}
            <div className="grid grid-cols-1 xl:grid-cols-[1.85fr_1fr] gap-6">
                {/* Left (65%): Revenue Overview & Order Trend */}
                <motion.section
                    variants={cardVariants}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[24px] p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col justify-between"
                >
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                        <div>
                            <h2 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight">
                                Bevételi Áttekintés &amp; Rendelési Trend
                            </h2>
                            <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                Aktuális időszak összevetése az előző időszakkal
                            </p>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-bold">
                            <span className="flex items-center gap-1.5 text-gray-700">
                                <span className="w-3 h-3 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)]" />
                                Aktuális
                            </span>
                            <span className="flex items-center gap-1.5 text-gray-400">
                                <span className="w-4 border-t-2 border-dashed border-slate-400" />
                                Előző időszak
                            </span>
                            <button
                                type="button"
                                onClick={() => setIsRevenueModalOpen(true)}
                                className="text-[#FF5500] hover:underline font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                                Tranzakciók <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    {/* Wavy Area Chart */}
                    <div className="relative w-full h-[230px]">
                        <svg
                            viewBox={`0 0 ${chartW} ${chartH}`}
                            preserveAspectRatio="none"
                            className="w-full h-full overflow-visible"
                        >
                            <defs>
                                <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#FF6B00" stopOpacity="0.34" />
                                    <stop offset="100%" stopColor="#FF6B00" stopOpacity="0.01" />
                                </linearGradient>
                            </defs>

                            {/* Horizontal subtle grid lines */}
                            {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
                                const y = padTop + innerH * t;
                                return (
                                    <line
                                        key={idx}
                                        x1={padX}
                                        y1={y}
                                        x2={chartW - padX}
                                        y2={y}
                                        stroke="#e5e7eb"
                                        strokeDasharray="4 4"
                                        strokeWidth="1"
                                    />
                                );
                            })}

                            {/* Previous period dashed curve */}
                            <path
                                d={prevLinePath}
                                fill="none"
                                stroke="#94a3b8"
                                strokeWidth="2"
                                strokeDasharray="6 5"
                                strokeLinecap="round"
                            />

                            {/* Current period wavy area + solid orange line */}
                            <path d={currAreaPath} fill="url(#revAreaGrad)" />
                            <path
                                d={currLinePath}
                                fill="none"
                                stroke="#FF5500"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />

                            {/* Interactive points & x-axis labels */}
                            {analytics.buckets.map((b, i) => {
                                const pt = currPts[i];
                                const isHovered = hoveredBucket === i;
                                return (
                                    <g key={i}>
                                        <circle
                                            cx={pt.x}
                                            cy={pt.y}
                                            r={isHovered ? 6 : 3.5}
                                            fill={isHovered ? "#FF5500" : "#ffffff"}
                                            stroke="#FF5500"
                                            strokeWidth="2.5"
                                            className="transition-all cursor-pointer"
                                            onMouseEnter={() => setHoveredBucket(i)}
                                            onMouseLeave={() => setHoveredBucket(null)}
                                        />
                                        <text
                                            x={pt.x}
                                            y={chartH - 6}
                                            textAnchor="middle"
                                            className="fill-gray-400 text-[10px] font-bold select-none"
                                        >
                                            {b.label}
                                        </text>
                                    </g>
                                );
                            })}
                        </svg>

                        {/* Hover Tooltip */}
                        {hoveredBucket !== null && analytics.buckets[hoveredBucket] && (
                            <div className="pointer-events-none absolute top-2 right-3 bg-[#1E2229] text-white rounded-2xl px-3.5 py-2.5 text-xs shadow-xl">
                                <div className="text-[10px] font-bold text-gray-400 uppercase mb-1">
                                    {analytics.buckets[hoveredBucket].label}
                                </div>
                                <div className="font-black text-orange-400">
                                    Aktuális: {formatHuf(analytics.buckets[hoveredBucket].current)}
                                </div>
                                <div className="font-semibold text-gray-300">
                                    Előző: {formatHuf(analytics.buckets[hoveredBucket].previous)}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Revenue Goal Progress Bar */}
                    <div className="mt-5 pt-4 border-t border-gray-100">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-2">
                            <span className="text-gray-700">
                                {analytics.goalInfo.label}:{" "}
                                <strong className="text-gray-900">{formatHuf(analytics.goalInfo.goal)}</strong>
                            </span>
                            <span className="text-[#FF5500] font-black">
                                {analytics.goalPct}% teljesítve ({formatHuf(analytics.revenue)})
                            </span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-orange-100/70 overflow-hidden p-0.5">
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.max(4, analytics.goalPct)}%` }}
                                transition={{ duration: 0.7, ease: "easeOut" }}
                                className="h-full rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] shadow-[0_2px_10px_rgba(255,85,0,0.4)]"
                            />
                        </div>
                    </div>
                </motion.section>

                {/* Right (35%): Conversion Funnel & Cart Abandonment */}
                <motion.section
                    variants={cardVariants}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[24px] p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col justify-between"
                >
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-5">
                            <div>
                                <h2 className="text-lg font-black text-gray-900 tracking-tight">
                                    Vásárlási Tölcsér
                                </h2>
                                <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                    Konverziós út &amp; lemorzsolódás
                                </p>
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 border border-rose-200/70">
                                Funnel
                            </span>
                        </div>

                        <div className="space-y-3.5">
                            {funnelSteps.map((step, idx) => (
                                <div key={idx} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span
                                            className={`font-bold flex items-center gap-1.5 ${step.warning ? "text-rose-600 font-extrabold" : "text-gray-700"
                                                }`}
                                        >
                                            {step.warning && <AlertTriangle className="w-3.5 h-3.5 text-[#FF5500]" />}
                                            {step.label}
                                        </span>
                                        <span
                                            className={`font-black tabular-nums ${step.warning ? "text-rose-600" : "text-gray-900"
                                                }`}
                                        >
                                            {step.value.toLocaleString("hu-HU")}
                                        </span>
                                    </div>
                                    <div
                                        className={`w-full h-2.5 rounded-full overflow-hidden ${step.warning ? "bg-rose-100/80" : "bg-gray-100"
                                            }`}
                                    >
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${step.pct}%` }}
                                            transition={{ duration: 0.6, delay: idx * 0.08 }}
                                            className={`h-full rounded-full ${step.barClass}`}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsAbandonedDrawerOpen(true)}
                        className="mt-6 w-full py-3 px-4 rounded-2xl bg-orange-50 hover:bg-orange-100/80 border border-orange-200/80 text-[#FF5500] font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer group"
                    >
                        <span>Kosárelhagyók listája ({data.abandonedItems.length})</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </button>
                </motion.section>
            </div>

            {/* BOTTOM ROW: 3 EQUAL COLUMNS */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Operatív Feladatok & Szállítás */}
                <motion.section
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[24px] p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col justify-between"
                >
                    <div>
                        <div className="flex items-center justify-between mb-5">
                            <div>
                                <h2 className="text-lg font-black text-gray-900 tracking-tight">
                                    Operatív Feladatok
                                </h2>
                                <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                    Szállítás, jóváhagyás &amp; feldolgozás
                                </p>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Link
                                href="/admin/shipping"
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-gray-50/90 hover:bg-orange-50/70 border border-gray-100 hover:border-orange-200/80 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-orange-100/80 text-[#FF5500] flex items-center justify-center shrink-0">
                                        <Truck className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-extrabold text-gray-900 truncate">
                                            Pannon XP feladásra vár
                                        </p>
                                        <p className="text-[11px] text-gray-500 font-medium">Csomagcímke &amp; jegyzék</p>
                                    </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white text-xs font-black tabular-nums shrink-0">
                                    {data.pxpPendingCount} db
                                </span>
                            </Link>

                            <Link
                                href="/admin/orders?status=PENDING"
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-gray-50/90 hover:bg-amber-50/70 border border-gray-100 hover:border-amber-200/80 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-amber-100/80 text-amber-600 flex items-center justify-center shrink-0">
                                        <Clock className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-extrabold text-gray-900 truncate">
                                            Jóváhagyásra vár
                                        </p>
                                        <p className="text-[11px] text-gray-500 font-medium">Függőben lévő rendelések</p>
                                    </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-black tabular-nums shrink-0">
                                    {data.pendingApprovalCount} db
                                </span>
                            </Link>

                            <Link
                                href="/admin/orders?status=PROCESSING"
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-gray-50/90 hover:bg-purple-50/70 border border-gray-100 hover:border-purple-200/80 transition-all group"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-purple-100/80 text-purple-600 flex items-center justify-center shrink-0">
                                        <Package className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-extrabold text-gray-900 truncate">
                                            Feldolgozás alatt
                                        </p>
                                        <p className="text-[11px] text-gray-500 font-medium">Csomagolás &amp; előkészítés</p>
                                    </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-black tabular-nums shrink-0">
                                    {data.processingCount} db
                                </span>
                            </Link>
                        </div>
                    </div>

                    <Link
                        href="/admin/shipping"
                        className="mt-5 w-full py-3.5 px-4 rounded-2xl bg-[linear-gradient(135deg,#FF6B00,#FF4500)] hover:brightness-105 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_8px_20px_-4px_rgba(255,85,0,0.45)] transition-all active:scale-[0.98] group"
                    >
                        <span>Csomagfeladás indítása</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                </motion.section>

                {/* 2. Piaci Igények (Top keresések + 0 találat kiemelés) */}
                <motion.section
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[24px] p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col"
                >
                    <div className="flex items-center justify-between mb-5">
                        <div>
                            <h2 className="text-lg font-black text-gray-900 tracking-tight">
                                Piaci Igények
                            </h2>
                            <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                Top keresések &amp; készlethiányok
                            </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#FF5500] bg-orange-50 border border-orange-200/70 px-2.5 py-1 rounded-full uppercase">
                            <Search className="w-3 h-3" /> Live
                        </span>
                    </div>

                    {data.trendingSearches.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center text-gray-400 text-sm font-medium italic py-10">
                            Nincs még elegendő keresési adat.
                        </div>
                    ) : (
                        <div className="space-y-3 flex-1">
                            {data.trendingSearches.slice(0, 6).map((s, idx) => {
                                const isZero = s.matchCount === 0;
                                return (
                                    <div
                                        key={s.id}
                                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${isZero
                                            ? "bg-rose-50/70 border-rose-200/80"
                                            : "bg-gray-50/70 border-gray-100 hover:border-orange-200/70"
                                            }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="text-xs font-black text-gray-300 w-5 italic">
                                                0{idx + 1}
                                            </span>
                                            <span className="text-xs sm:text-[13px] font-bold text-gray-800 truncate">
                                                {s.query}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {isZero && (
                                                <span className="px-2 py-0.5 rounded-full bg-[linear-gradient(135deg,#FF4500,#EF4444)] text-white text-[10px] font-black uppercase tracking-tight">
                                                    0 találat!
                                                </span>
                                            )}
                                            <span className="text-xs font-black text-gray-900 tabular-nums">
                                                {s.count}×
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </motion.section>

                {/* 3. Sikertermékek & Forgalmi Csatornák (Donut Chart) */}
                <motion.section
                    variants={cardVariants}
                    whileHover={{ y: -3 }}
                    className="bg-white/90 backdrop-blur-md border border-white rounded-[24px] p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-5"
                >
                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-lg font-black text-gray-900 tracking-tight">
                                    Sikertermékek &amp; Csatornák
                                </h2>
                                <p className="text-xs font-semibold text-gray-400 mt-0.5">
                                    Top eladások &amp; forgalom forrása
                                </p>
                            </div>
                            <Flame className="w-5 h-5 text-[#FF5500]" />
                        </div>

                        {data.topSellers.length === 0 ? (
                            <p className="text-xs text-gray-400 italic py-4">Nincs még eladás.</p>
                        ) : (
                            <div className="space-y-2.5">
                                {data.topSellers.slice(0, 3).map((item, i) => (
                                    <div
                                        key={i}
                                        className="flex items-center justify-between gap-2.5 py-1.5 border-b border-gray-100 last:border-0"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${i === 0
                                                    ? "bg-orange-100 text-[#FF5500]"
                                                    : "bg-gray-100 text-gray-500"
                                                    }`}
                                            >
                                                {i + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-gray-800 truncate">{item.name}</p>
                                                <p className="text-[10px] font-bold text-gray-400">
                                                    {item.quantity} db eladva
                                                </p>
                                            </div>
                                        </div>
                                        <span className="text-xs font-black text-gray-900 tabular-nums whitespace-nowrap">
                                            {formatHuf(item.total)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Traffic Channels Donut Chart (100% Real Sessions) */}
                    <div className="pt-4 border-t border-gray-100 flex items-center gap-4">
                        <div className="relative w-28 h-28 shrink-0">
                            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                                {analytics.totalChannelSessions === 0 ? (
                                    <circle
                                        cx="60"
                                        cy="60"
                                        r={donutRadius}
                                        fill="transparent"
                                        stroke="#e5e7eb"
                                        strokeWidth="14"
                                    />
                                ) : (
                                    analytics.trafficChannels.map((ch, idx) => {
                                        if (ch.pct <= 0) return null;
                                        const dash = (ch.pct / 100) * donutCirc;
                                        const offset = -((cumulativePct / 100) * donutCirc);
                                        cumulativePct += ch.pct;
                                        const active = hoveredChannel === idx;
                                        return (
                                            <circle
                                                key={ch.name}
                                                cx="60"
                                                cy="60"
                                                r={donutRadius}
                                                fill="transparent"
                                                stroke={ch.color}
                                                strokeWidth={active ? 17 : 14}
                                                strokeDasharray={`${dash} ${donutCirc}`}
                                                strokeDashoffset={offset}
                                                className="transition-all duration-200 cursor-pointer"
                                                onMouseEnter={() => setHoveredChannel(idx)}
                                                onMouseLeave={() => setHoveredChannel(null)}
                                            />
                                        );
                                    })
                                )}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                                <span className="text-base font-black text-gray-900 leading-none">
                                    {analytics.totalChannelSessions === 0
                                        ? "0"
                                        : hoveredChannel !== null
                                            ? `${analytics.trafficChannels[hoveredChannel].pct}%`
                                            : `${analytics.totalChannelSessions}`}
                                </span>
                                <span className="text-[9px] font-bold text-gray-400 uppercase mt-0.5 max-w-[64px] truncate">
                                    {analytics.totalChannelSessions === 0
                                        ? "Még nincs adat"
                                        : hoveredChannel !== null
                                            ? analytics.trafficChannels[hoveredChannel].name
                                            : "Látogató"}
                                </span>
                            </div>
                        </div>

                        <div className="flex-1 space-y-1.5 min-w-0">
                            {analytics.trafficChannels.map((ch, idx) => (
                                <div
                                    key={ch.name}
                                    onMouseEnter={() => setHoveredChannel(idx)}
                                    onMouseLeave={() => setHoveredChannel(null)}
                                    className="flex items-center justify-between text-[11px] font-bold cursor-pointer rounded-lg px-1.5 py-0.5 hover:bg-gray-50 transition-colors"
                                >
                                    <span className="flex items-center gap-1.5 text-gray-700 truncate">
                                        <span
                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: ch.color }}
                                        />
                                        <span className="truncate">{ch.name}</span>
                                    </span>
                                    <span className="font-black text-gray-900 tabular-nums ml-2">
                                        {ch.pct}%
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </motion.section>
            </div>

            {/* REVENUE DETAILS MODAL */}
            <RevenueDetailsModal
                isOpen={isRevenueModalOpen}
                onClose={() => setIsRevenueModalOpen(false)}
                orders={analytics.currentOrders}
                periodLabel={analytics.periodLabel}
                totalRevenue={analytics.revenue}
            />

            {/* ABANDONED CARTS / CHECKOUTS DRAWER */}
            <AnimatePresence>
                {isAbandonedDrawerOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsAbandonedDrawerOpen(false)}
                            className="fixed inset-0 bg-black/35 backdrop-blur-sm z-[120]"
                        />
                        <motion.div
                            initial={{ x: "100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "100%" }}
                            transition={{ type: "spring", damping: 28, stiffness: 260 }}
                            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white shadow-2xl z-[125] flex flex-col overflow-hidden"
                        >
                            <div className="px-6 py-5 bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-black tracking-tight flex items-center gap-2">
                                        <AlertTriangle className="w-5 h-5" />
                                        Kosárelhagyók listája
                                    </h3>
                                    <p className="text-xs text-white/85 font-medium mt-0.5">
                                        Kosárban vagy pénztárnál hagyott alkatrészek
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsAbandonedDrawerOpen(false)}
                                    className="p-2 rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#f9f8f6]">
                                {data.abandonedItems.length === 0 ? (
                                    <div className="text-center py-16 text-gray-400 text-sm font-semibold">
                                        Jelenleg nincs rögzített kosárelhagyás.
                                    </div>
                                ) : (
                                    data.abandonedItems.map((item) => (
                                        <div
                                            key={item.id}
                                            className="bg-white rounded-2xl p-4 border border-orange-200/60 shadow-sm flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span
                                                        className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${item.stage === "Pénztárnál elhagyta"
                                                            ? "bg-rose-50 text-rose-600 border border-rose-200"
                                                            : "bg-amber-50 text-amber-700 border border-amber-200"
                                                            }`}
                                                    >
                                                        {item.stage}
                                                    </span>
                                                    <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        {new Date(item.createdAt).toLocaleString("hu-HU", {
                                                            month: "2-digit",
                                                            day: "2-digit",
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                    </span>
                                                </div>
                                                <p className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                                                    {item.partName}
                                                </p>
                                                <p className="text-[11px] font-mono text-gray-400 mt-0.5">
                                                    SKU: {item.sku} &bull; {item.quantity} db
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="text-sm font-black text-[#FF5500] tabular-nums">
                                                    {formatHuf(item.price)}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
