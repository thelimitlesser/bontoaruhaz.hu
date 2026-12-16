"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
    LayoutDashboard,
    Package,
    ShoppingCart,
    Users,
    RotateCcw,
    Menu,
    X,
    Database,
    Truck,
    ChevronsRight,
    ChevronsLeft,
    ExternalLink,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export interface AdminNavBadges {
    pendingOrders: number;
    pendingShipments: number;
    pendingReturns: number;
}

interface AdminShellProps {
    user: {
        fullName: string | null;
        email: string;
    };
    badges: AdminNavBadges;
    children: React.ReactNode;
}

interface NavItemConfig {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    section: "main" | "system";
}

export function AdminShell({ user, badges, children }: AdminShellProps) {
    const pathname = usePathname();
    // Default collapsed (72px) on desktop per spec, expandable to 240px
    const [isCollapsed, setIsCollapsed] = useState(true);
    const [isMobileOpen, setIsMobileOpen] = useState(false);

    const navItems: NavItemConfig[] = [
        { href: "/admin", label: "Áttekintés", icon: LayoutDashboard, section: "main" },
        { href: "/admin/inventory", label: "Készlet & Raktár", icon: Package, section: "main" },
        { href: "/admin/orders", label: "Rendelések", icon: ShoppingCart, badge: badges.pendingOrders, section: "main" },
        { href: "/admin/shipping", label: "Szállítás (PXP)", icon: Truck, badge: badges.pendingShipments, section: "main" },
        { href: "/admin/returns", label: "Visszáru (RMA)", icon: RotateCcw, badge: badges.pendingReturns, section: "main" },
        { href: "/admin/users", label: "Felhasználók", icon: Users, section: "system" },
        { href: "/admin/dictionary", label: "Szótárak", icon: Database, section: "system" },
    ];

    const isItemActive = (href: string) =>
        pathname === href || (href !== "/admin" && pathname.startsWith(href));

    const mainItems = navItems.filter((i) => i.section === "main");
    const systemItems = navItems.filter((i) => i.section === "system");

    return (
        <div
            className="min-h-screen w-full text-gray-900 font-sans relative overflow-x-clip"
            style={{
                backgroundColor: "#f7f6f4",
                backgroundImage:
                    "radial-gradient(ellipse 65% 50% at 8% 10%, rgba(255, 107, 0, 0.08) 0%, transparent 60%), radial-gradient(ellipse 55% 45% at 92% 20%, rgba(251, 146, 60, 0.07) 0%, transparent 60%), radial-gradient(ellipse 50% 45% at 75% 88%, rgba(59, 130, 246, 0.05) 0%, transparent 60%)",
            }}
        >
            {/* Mobile Top Header */}
            <header
                className="lg:hidden fixed top-3 left-3 right-3 h-14 rounded-full z-[100] flex items-center justify-between px-4 border border-white/80 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12)]"
                style={{
                    background: "rgba(255, 255, 255, 0.78)",
                    backdropFilter: "blur(16px)",
                    WebkitBackdropFilter: "blur(16px)",
                }}
            >
                <Link href="/" className="flex items-center gap-2">
                    <div className="relative w-8 h-8">
                        <Image
                            src="/logo_orange.png"
                            alt="Logo"
                            fill
                            unoptimized
                            quality={100}
                            className="object-contain"
                            style={{ imageRendering: "crisp-edges" }}
                        />
                    </div>
                    <span className="font-black text-base tracking-tighter text-gray-900">
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF6B00] to-[#FF4500]">
                            BONTÓ
                        </span>
                        ÁRUHÁZ
                    </span>
                </Link>
                <button
                    type="button"
                    onClick={() => setIsMobileOpen(!isMobileOpen)}
                    aria-label="Menü"
                    className="w-10 h-10 rounded-full bg-white/80 hover:bg-orange-50 text-gray-700 hover:text-[#FF5500] flex items-center justify-center transition-colors border border-gray-200/70"
                >
                    {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
            </header>

            {/* Mobile Drawer */}
            <AnimatePresence>
                {isMobileOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsMobileOpen(false)}
                            className="lg:hidden fixed inset-0 bg-black/35 backdrop-blur-sm z-[105]"
                        />
                        <motion.aside
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 30 }}
                            className="lg:hidden fixed top-3 left-3 bottom-3 w-[264px] rounded-[28px] border border-white/80 shadow-2xl z-[110] flex flex-col p-4"
                            style={{
                                background: "rgba(255, 255, 255, 0.90)",
                                backdropFilter: "blur(20px)",
                                WebkitBackdropFilter: "blur(20px)",
                            }}
                        >
                            <div className="flex items-center justify-between pb-4 mb-3 border-b border-gray-200/60">
                                <Link href="/" onClick={() => setIsMobileOpen(false)} className="flex items-center gap-2.5">
                                    <div className="relative w-9 h-9">
                                        <Image src="/logo_orange.png" alt="Logo" fill unoptimized quality={100} className="object-contain" />
                                    </div>
                                    <span className="font-black text-lg tracking-tighter text-gray-900">
                                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF6B00] to-[#FF4500]">
                                            BONTÓ
                                        </span>
                                        ÁRUHÁZ
                                    </span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => setIsMobileOpen(false)}
                                    className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <nav className="flex-1 overflow-y-auto space-y-1.5">
                                {navItems.map((item) => {
                                    const Icon = item.icon;
                                    const active = isItemActive(item.href);
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setIsMobileOpen(false)}
                                            className={`relative flex items-center gap-3 px-4 py-3 rounded-full font-bold text-sm transition-colors ${
                                                active ? "text-white" : "text-gray-600 hover:text-gray-900 hover:bg-white/80"
                                            }`}
                                        >
                                            {active && (
                                                <motion.div
                                                    layoutId="activeNavPillMobile"
                                                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                                                    className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] shadow-[0_8px_20px_-4px_rgba(255,85,0,0.45)]"
                                                />
                                            )}
                                            <Icon className="w-5 h-5 relative z-10 shrink-0" />
                                            <span className="relative z-10 flex-1 truncate">{item.label}</span>
                                            {item.badge !== undefined && item.badge > 0 && (
                                                <span
                                                    className={`relative z-10 text-[11px] font-black px-2 py-0.5 rounded-full ${
                                                        active ? "bg-white/25 text-white" : "bg-orange-100 text-[#FF5500]"
                                                    }`}
                                                >
                                                    {item.badge}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </nav>

                            <div className="pt-3 mt-3 border-t border-gray-200/60">
                                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/80 border border-gray-100">
                                    <div className="w-9 h-9 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] flex items-center justify-center text-white font-black text-sm shrink-0">
                                        {user.fullName ? user.fullName.charAt(0).toUpperCase() : "A"}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-black text-gray-900 truncate">{user.fullName || "Adminisztrátor"}</p>
                                        <p className="text-[10px] font-semibold text-gray-400 truncate">{user.email}</p>
                                    </div>
                                </div>
                            </div>
                        </motion.aside>
                    </>
                )}
            </AnimatePresence>

            {/* Desktop Floating Glassmorphism Sidebar */}
            <motion.aside
                initial={false}
                animate={{ width: isCollapsed ? 72 : 240 }}
                transition={{ type: "spring", stiffness: 340, damping: 32 }}
                className="hidden lg:flex fixed top-4 left-4 bottom-4 rounded-[28px] border border-white/80 shadow-[0_16px_48px_-12px_rgba(15,23,42,0.12)] z-[80] flex-col py-4 px-2.5 select-none"
                style={{
                    background: "rgba(255, 255, 255, 0.72)",
                    backdropFilter: "blur(16px)",
                    WebkitBackdropFilter: "blur(16px)",
                }}
            >
                {/* Floating Collapse / Expand Toggle Button */}
                <button
                    type="button"
                    onClick={() => setIsCollapsed((c) => !c)}
                    title={isCollapsed ? "Menü kinyitása" : "Menü összecsukása"}
                    aria-label={isCollapsed ? "Menü kinyitása" : "Menü összecsukása"}
                    className="absolute -right-3.5 top-7 w-7 h-7 rounded-full bg-white border border-orange-200/80 shadow-[0_4px_14px_-2px_rgba(255,85,0,0.28)] text-gray-600 hover:text-[#FF5500] hover:border-[#FF5500] flex items-center justify-center transition-all cursor-pointer z-30 hover:scale-110 active:scale-95"
                >
                    {isCollapsed ? (
                        <ChevronsRight className="w-4 h-4" />
                    ) : (
                        <ChevronsLeft className="w-4 h-4" />
                    )}
                </button>

                {/* Top Logo */}
                <Link
                    href="/"
                    className={`flex items-center gap-2.5 mb-6 group ${isCollapsed ? "justify-center px-0" : "px-2.5"}`}
                >
                    <div className="relative w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200/70 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                        <Image
                            src="/logo_orange.png"
                            alt="Bontóáruház"
                            width={28}
                            height={28}
                            unoptimized
                            className="object-contain"
                            style={{ imageRendering: "crisp-edges" }}
                        />
                    </div>
                    {!isCollapsed && (
                        <motion.span
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="text-lg font-black tracking-tighter text-gray-900 whitespace-nowrap overflow-hidden"
                        >
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF6B00] to-[#FF4500]">
                                BONTÓ
                            </span>
                            ÁRUHÁZ
                        </motion.span>
                    )}
                </Link>

                {/* Navigation */}
                <nav className="flex-1 flex flex-col gap-1.5 overflow-visible">
                    {!isCollapsed && (
                        <div className="px-3 pb-1 text-[10px] font-black text-gray-400 uppercase tracking-[0.18em]">
                            Menü
                        </div>
                    )}
                    {mainItems.map((item) => (
                        <DesktopNavItem
                            key={item.href}
                            item={item}
                            active={isItemActive(item.href)}
                            isCollapsed={isCollapsed}
                        />
                    ))}

                    <div className="my-2.5 mx-2 h-px bg-gray-200/70" />

                    {!isCollapsed && (
                        <div className="px-3 pb-1 text-[10px] font-black text-gray-400 uppercase tracking-[0.18em]">
                            Rendszer
                        </div>
                    )}
                    {systemItems.map((item) => (
                        <DesktopNavItem
                            key={item.href}
                            item={item}
                            active={isItemActive(item.href)}
                            isCollapsed={isCollapsed}
                        />
                    ))}
                </nav>

                {/* Bottom Storefront Link + User Profile */}
                <div className="mt-auto pt-3 border-t border-gray-200/60 space-y-2">
                    <Link
                        href="/"
                        className={`group relative flex items-center rounded-full text-gray-500 hover:text-[#FF5500] hover:bg-white/80 transition-colors ${
                            isCollapsed ? "justify-center w-11 h-11 mx-auto" : "gap-3 px-3.5 py-2.5"
                        }`}
                    >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        {!isCollapsed && <span className="text-xs font-bold whitespace-nowrap">Webshop megnyitása</span>}
                        {isCollapsed && (
                            <span className="pointer-events-none opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 bg-[#1E2229] text-white text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap shadow-xl z-50">
                                Webshop megnyitása
                            </span>
                        )}
                    </Link>

                    <div
                        className={`group relative flex items-center rounded-full bg-white/80 border border-white shadow-sm ${
                            isCollapsed ? "justify-center w-11 h-11 mx-auto p-0" : "gap-2.5 p-1.5 pr-3"
                        }`}
                    >
                        <div className="w-9 h-9 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] flex items-center justify-center text-white font-black text-sm shrink-0 shadow-[0_4px_12px_-2px_rgba(255,85,0,0.45)]">
                            {user.fullName ? user.fullName.charAt(0).toUpperCase() : "A"}
                        </div>
                        {!isCollapsed && (
                            <div className="min-w-0 overflow-hidden">
                                <p className="text-xs font-black text-gray-900 truncate leading-tight">
                                    {user.fullName || "Adminisztrátor"}
                                </p>
                                <p className="text-[10px] font-semibold text-gray-400 truncate">
                                    {user.email}
                                </p>
                            </div>
                        )}
                        {isCollapsed && (
                            <span className="pointer-events-none opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 bg-[#1E2229] text-white text-xs font-bold px-3 py-1.5 rounded-full whitespace-nowrap shadow-xl z-50">
                                {user.fullName || user.email}
                            </span>
                        )}
                    </div>
                </div>
            </motion.aside>

            {/* Full-Width Main Content Area with Page Transition */}
            <motion.main
                initial={false}
                animate={{ paddingLeft: isCollapsed ? 104 : 272 }}
                transition={{ type: "spring", stiffness: 340, damping: 32 }}
                className="w-full min-h-screen pt-20 pb-10 px-4 sm:px-6 lg:pt-6 lg:pr-6 max-lg:!pl-4 sm:max-lg:!pl-6"
            >
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                        key={pathname}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="w-full"
                    >
                        {children}
                    </motion.div>
                </AnimatePresence>
            </motion.main>
        </div>
    );
}

function DesktopNavItem({
    item,
    active,
    isCollapsed,
}: {
    item: NavItemConfig;
    active: boolean;
    isCollapsed: boolean;
}) {
    const Icon = item.icon;
    return (
        <Link
            href={item.href}
            className={`group relative flex items-center rounded-full transition-colors duration-200 ${
                isCollapsed
                    ? "justify-center w-11 h-11 mx-auto"
                    : "gap-3 px-3.5 py-2.5 w-full"
            } ${active ? "text-white" : "text-gray-600 hover:text-gray-900 hover:bg-white/75"}`}
        >
            {/* Sliding Active Orange Gradient Pill */}
            {active && (
                <motion.div
                    layoutId="activeNavPill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] shadow-[0_8px_20px_-4px_rgba(255,85,0,0.5)]"
                />
            )}

            <span className="relative z-10 flex items-center justify-center shrink-0">
                <Icon className="w-[19px] h-[19px]" />
            </span>

            {!isCollapsed && (
                <span className="relative z-10 font-bold text-[13px] tracking-tight truncate flex-1">
                    {item.label}
                </span>
            )}

            {/* Badge count when expanded */}
            {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                <span
                    className={`relative z-10 text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                        active ? "bg-white/25 text-white" : "bg-orange-100 text-[#FF5500]"
                    }`}
                >
                    {item.badge}
                </span>
            )}

            {/* Tiny notification dot when collapsed */}
            {isCollapsed && item.badge !== undefined && item.badge > 0 && (
                <span
                    className={`absolute top-1 right-1 z-20 w-2.5 h-2.5 rounded-full border-2 ${
                        active ? "bg-white border-[#FF5500]" : "bg-[#FF5500] border-white"
                    }`}
                />
            )}

            {/* Dark Anthracite Floating Tooltip Pill when collapsed */}
            {isCollapsed && (
                <span className="pointer-events-none opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 bg-[#1E2229] text-white text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap shadow-[0_8px_24px_-4px_rgba(0,0,0,0.35)] z-50 flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                        <span className="bg-[#FF5500] text-white text-[10px] font-black px-1.5 py-0.5 rounded-full leading-none">
                            {item.badge}
                        </span>
                    )}
                </span>
            )}
        </Link>
    );
}

// Keep backward-compatible export alias if anything imports AdminSidebar
export const AdminSidebar = AdminShell;
