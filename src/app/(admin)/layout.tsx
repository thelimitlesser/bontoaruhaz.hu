export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureUserExists } from "@/app/actions/user";
import { AdminShell } from "@/components/admin/admin-nav";
import { prisma } from "@/lib/prisma";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    try {
        const dbUser = await ensureUserExists();

        if (!dbUser) {
            console.log("AdminLayout: No user session found. Redirecting to login.");
            redirect("/login");
        }

        if (dbUser.role !== "ADMIN") {
            console.warn(`AdminLayout: Unauthorized access attempt by ${dbUser.email}`);
            redirect("/");
        }

        // Fetch live sidebar badge counts (non-blocking fallback to 0)
        let pendingOrders = 0;
        let pendingShipments = 0;
        let pendingReturns = 0;
        try {
            [pendingOrders, pendingShipments, pendingReturns] = await Promise.all([
                prisma.order.count({
                    where: {
                        status: { notIn: ["DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"] },
                    },
                }),
                prisma.order.count({
                    where: {
                        shippingMethod: { in: ["DELIVERY", "PANNON_XP"] },
                        status: { in: ["PENDING", "CONFIRMED", "PROCESSING", "PAID"] },
                    },
                }),
                prisma.order.count({
                    where: {
                        status: { in: ["RETURN_REQUESTED", "RETURNED"] },
                    },
                }),
            ]);
        } catch (e) {
            console.error("AdminLayout: Failed to fetch badge counts:", e);
        }

        return (
            <AdminShell
                user={{ fullName: dbUser.fullName, email: dbUser.email }}
                badges={{ pendingOrders, pendingShipments, pendingReturns }}
            >
                {children}
            </AdminShell>
        );
    } catch (error) {
        console.error("ADMIN_LAYOUT_ERROR: Critical failure in admin shell:", error);
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6 text-center">
                <div className="max-w-md bg-white p-8 rounded-2xl shadow-xl border border-red-100">
                    <h1 className="text-xl font-bold text-red-600 mb-4">Hiba az Admin felület betöltésekor</h1>
                    <p className="text-gray-500 mb-6">Az adatbázis vagy a bejelentkezési rendszer átmenetileg nem elérhető.</p>
                    <Link href="/" className="bg-[var(--color-primary)] text-white px-6 py-2 rounded-lg font-bold">
                        Vissza a főoldalra
                    </Link>
                </div>
            </div>
        );
    }
}
