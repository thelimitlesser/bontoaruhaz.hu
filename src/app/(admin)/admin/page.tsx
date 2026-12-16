import { prisma } from "@/lib/prisma";
import { AdminDashboardClient, DashboardData } from "@/components/admin/AdminDashboardClient";

async function getDashboardData(): Promise<DashboardData> {
    const now = new Date();
    const twoYearsAgo = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const IHAROS_PARTNER_ID = "cc487120-a18a-472b-9fd0-f21a5631da2a";

    // 1. Own inventory counts (actual pieces SUM(stock), active/total listings), retail value & weekly uploads
    let totalParts = 0; // actual pieces in stock (SUM(stock))
    let activeListings = 0; // listings with stock > 0
    let totalListings = 0; // all own listings
    let totalInventoryValue = 0;
    let weeklyUploadedParts = 0;
    let totalUsers = 0;

    try {
        const [weeklyCount, usersCount, invRows] = await Promise.all([
            prisma.part.count({
                where: {
                    createdAt: { gte: sevenDaysAgo },
                    partnerId: { not: IHAROS_PARTNER_ID },
                },
            }),
            prisma.user.count(),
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
        ]);
        const inv = invRows?.[0];
        totalListings = Number(inv?.total_listings || 0);
        activeListings = Number(inv?.active_listings || 0);
        totalParts = Number(inv?.total_pieces || 0);
        totalInventoryValue = Number(inv?.total_value || 0);
        weeklyUploadedParts = weeklyCount;
        totalUsers = usersCount;
    } catch (e) {
        console.error("Dashboard: Error fetching inventory/user metrics:", e);
    }

    // 2. Paid orders for multi-period revenue, AOV, comparison & area chart
    let paidOrders: DashboardData["paidOrders"] = [];
    try {
        const rows = await prisma.order.findMany({
            where: {
                paymentStatus: "PAID",
                createdAt: { gte: twoYearsAgo },
            },
            select: {
                id: true,
                totalAmount: true,
                createdAt: true,
                paymentMethod: true,
                user: {
                    select: {
                        fullName: true,
                        email: true,
                    },
                },
            },
            orderBy: { createdAt: "desc" },
        });
        paidOrders = rows.map((o) => ({
            id: o.id,
            totalAmount: o.totalAmount || 0,
            createdAt: o.createdAt.toISOString(),
            paymentMethod: o.paymentMethod,
            user: o.user ? { fullName: o.user.fullName, email: o.user.email } : null,
        }));
    } catch (e) {
        console.error("Dashboard: Error fetching paid orders:", e);
    }

    // 3. Operational counts: PXP shipments ready, pending approval, processing
    let pxpPendingCount = 0;
    let pendingApprovalCount = 0;
    let processingCount = 0;
    try {
        [pxpPendingCount, pendingApprovalCount, processingCount] = await Promise.all([
            prisma.order.count({
                where: {
                    status: "PROCESSING",
                    trackingNumber: { not: null },
                },
            }),
            prisma.order.count({
                where: {
                    status: "PENDING",
                },
            }),
            prisma.order.count({
                where: {
                    status: "PROCESSING",
                },
            }),
        ]);
    } catch (e) {
        console.error("Dashboard: Error fetching operational counts:", e);
    }

    // 4. Abandoned carts / reservations + unpaid card checkout attempts
    let abandonedItems: DashboardData["abandonedItems"] = [];
    try {
        const [reservations, unpaidCheckouts] = await Promise.all([
            prisma.reservation.findMany({
                include: {
                    part: {
                        select: {
                            id: true,
                            name: true,
                            sku: true,
                            priceGross: true,
                            images: true,
                        },
                    },
                },
                orderBy: { createdAt: "desc" },
                take: 25,
            }),
            prisma.order.findMany({
                where: {
                    paymentMethod: "CARD",
                    paymentStatus: "PENDING",
                    createdAt: { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
                },
                include: {
                    items: {
                        include: {
                            part: {
                                select: {
                                    id: true,
                                    name: true,
                                    sku: true,
                                    priceGross: true,
                                    images: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { createdAt: "desc" },
                take: 15,
            }),
        ]);

        const fromReservations = reservations.map((r) => ({
            id: `res-${r.id}`,
            partName: r.part?.name || "Ismeretlen alkatrész",
            sku: r.part?.sku || "-",
            price: (r.part?.priceGross || 0) * r.quantity,
            quantity: r.quantity,
            stage: "Kosárban hagyta" as const,
            createdAt: r.createdAt.toISOString(),
            image: r.part?.images?.split(",")[0]?.trim() || "",
        }));

        const fromUnpaid = unpaidCheckouts.flatMap((o) =>
            o.items.map((it) => ({
                id: `ord-${o.id}-${it.id}`,
                partName: it.productName || it.part?.name || "Ismeretlen alkatrész",
                sku: it.part?.sku || "-",
                price: it.priceAtTime * it.quantity,
                quantity: it.quantity,
                stage: "Pénztárnál elhagyta" as const,
                createdAt: o.createdAt.toISOString(),
                image: it.part?.images?.split(",")[0]?.trim() || "",
            }))
        );

        abandonedItems = [...fromUnpaid, ...fromReservations]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 25);
    } catch (e) {
        console.error("Dashboard: Error fetching abandoned carts:", e);
    }

    // 5. Top searches with live zero-result check
    let trendingSearches: DashboardData["trendingSearches"] = [];
    try {
        const rawSearches = await prisma.searchLog.findMany({
            orderBy: { count: "desc" },
            take: 8,
        });

        trendingSearches = await Promise.all(
            rawSearches.map(async (s) => {
                let matchCount = 0;
                try {
                    matchCount = await prisma.part.count({
                        where: {
                            stock: { gt: 0 },
                            OR: [
                                { name: { contains: s.query, mode: "insensitive" } },
                                { sku: { contains: s.query, mode: "insensitive" } },
                                { productCode: { contains: s.query, mode: "insensitive" } },
                            ],
                        },
                    });
                } catch {
                    matchCount = 1;
                }
                return {
                    id: s.id,
                    query: s.query,
                    count: s.count,
                    matchCount,
                };
            })
        );
    } catch (e) {
        console.error("Dashboard: Error fetching trending searches:", e);
    }

    // 6. Top selling parts
    let topSellers: DashboardData["topSellers"] = [];
    try {
        const orderItems = await prisma.orderItem.findMany({
            include: { part: { select: { name: true, sku: true } } },
            take: 250,
            orderBy: { id: "desc" },
        });

        const salesByPart: Record<string, { name: string; sku: string; quantity: number; total: number }> = {};
        orderItems.forEach((item) => {
            const key = item.partId || item.productName || item.id;
            if (!salesByPart[key]) {
                salesByPart[key] = {
                    name: item.productName || item.part?.name || "Ismeretlen alkatrész",
                    sku: item.part?.sku || "",
                    quantity: 0,
                    total: 0,
                };
            }
            salesByPart[key].quantity += item.quantity;
            salesByPart[key].total += item.priceAtTime * item.quantity;
        });

        topSellers = Object.values(salesByPart)
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);
    } catch (e) {
        console.error("Dashboard: Error fetching top sellers:", e);
    }

    // 7. 100% Real Analytics Events (Page views, product views, add-to-cart, checkout, channels & live online)
    let analyticsEvents: DashboardData["analyticsEvents"] = [];
    let liveOnlineCount = 0;
    try {
        const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
        const [events, liveSessions] = await Promise.all([
            prisma.analyticsEvent.findMany({
                where: { createdAt: { gte: twoYearsAgo } },
                select: {
                    sessionId: true,
                    eventType: true,
                    channel: true,
                    createdAt: true,
                },
                orderBy: { createdAt: "desc" },
                take: 50000,
            }),
            prisma.analyticsEvent.findMany({
                where: { createdAt: { gte: fiveMinutesAgo } },
                distinct: ["sessionId"],
                select: { sessionId: true },
            }),
        ]);

        liveOnlineCount = liveSessions.length;
        analyticsEvents = events.map((ev) => ({
            sessionId: ev.sessionId,
            eventType: ev.eventType,
            channel: ev.channel,
            createdAt: ev.createdAt.toISOString(),
        }));
    } catch (e) {
        console.error("Dashboard: Error fetching analytics events:", e);
    }

    return {
        paidOrders,
        totalParts,
        activeListings,
        totalListings,
        totalInventoryValue,
        weeklyUploadedParts,
        totalUsers,
        pxpPendingCount,
        pendingApprovalCount,
        processingCount,
        abandonedItems,
        trendingSearches,
        topSellers,
        analyticsEvents,
        liveOnlineCount,
    };
}

export default async function AdminDashboardPage() {
    const data = await getDashboardData();
    return <AdminDashboardClient data={data} />;
}
