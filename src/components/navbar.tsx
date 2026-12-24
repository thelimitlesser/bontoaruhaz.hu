"use client";

import Link from "next/link";
import Image from "next/image";
import { ShoppingCart, Menu, X, User, Home, Info, HelpCircle, ShieldCheck, Phone, LogOut } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/cart-context";
import { createClient } from "@/lib/supabase/client";
import { syncAndGetUserRole } from "@/app/actions/user";

export function Navbar() {
    const [isOpen, setIsOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isMounted, setIsMounted] = useState(false);

    const pathname = usePathname();
    const { totalItems, setIsCartOpen } = useCart();
    const dropdownRef = useRef<HTMLDivElement>(null);
    const syncedUserIdRef = useRef<string | null>(null);
    const supabase = createClient();

    useEffect(() => {
        setIsMounted(true);

        const resolveUserWithRole = async (authUser: any) => {
            if (!authUser) {
                syncedUserIdRef.current = null;
                setUser(null);
                setLoading(false);
                return;
            }

            // Reuse sessionStorage-cached role for this user ID to avoid duplicate Server Action invocations
            const storageKey = `bontoaruhaz-role-${authUser.id}`;
            const cachedRole = typeof window !== "undefined" ? sessionStorage.getItem(storageKey) : null;
            if (cachedRole) {
                syncedUserIdRef.current = authUser.id;
                setUser({ ...authUser, role: cachedRole });
                setLoading(false);
                return;
            }

            if (syncedUserIdRef.current === authUser.id) {
                setLoading(false);
                return;
            }
            syncedUserIdRef.current = authUser.id;

            try {
                const dbRole = await syncAndGetUserRole();
                if (dbRole && typeof window !== "undefined") {
                    sessionStorage.setItem(storageKey, dbRole);
                }
                setUser({ ...authUser, role: dbRole });
            } catch (e) {
                console.error("Failed to fetch user role", e);
                setUser(authUser);
            } finally {
                setLoading(false);
            }
        };

        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (event === "SIGNED_OUT" && typeof window !== "undefined") {
                Object.keys(sessionStorage)
                    .filter((k) => k.startsWith("bontoaruhaz-role-"))
                    .forEach((k) => sessionStorage.removeItem(k));
            }
            await resolveUserWithRole(session?.user || null);
        });

        return () => subscription.unsubscribe();
    }, []);

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsProfileOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        setIsProfileOpen(false);
        window.location.href = "/";
    };

    const links = [
        { href: "/", label: "Főoldal", icon: Home },
        { href: "/about", label: "Rólunk", icon: Info },
        { href: "/faq", label: "GYIK", icon: HelpCircle },
        { href: "/warranty", label: "Garancia", icon: ShieldCheck },
        { href: "/contact", label: "Kapcsolat", icon: Phone },
    ];

    // Do not show the main Navbar in the Admin section
    if (pathname?.startsWith("/admin")) {
        return null;
    }

    return (
        <>
            <nav className="fixed top-0 left-0 w-full z-50 transition-all font-[family-name:var(--font-geist-sans)] pt-[env(safe-area-inset-top)] pointer-events-none">
                {/* Mobile Solid Frosted Bar (< md) */}
                <div className="md:hidden pointer-events-auto w-full h-16 bg-white/95 backdrop-blur-xl border-b border-gray-200/80 shadow-sm px-3 flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-1.5 text-[17px] font-black tracking-tighter text-foreground group">
                        <div className="relative w-8 h-8 flex items-center justify-center">
                            <Image
                                src="/logo_orange.png" alt="Logo" fill priority unoptimized quality={100} sizes="32px" className="object-contain" style={{ imageRendering: 'crisp-edges' }}
                            />
                        </div>
                        <span className="whitespace-nowrap">
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400">BONTÓ</span>ÁRUHÁZ
                        </span>
                    </Link>

                    <div className="flex items-center gap-0.5">
                        <button
                            data-testid="cart-icon-mobile"
                            className="relative p-2 rounded-full hover:bg-foreground/5 transition-colors"
                            onClick={() => setIsCartOpen(true)}
                            aria-label="Kosár"
                        >
                            <ShoppingCart className="w-5 h-5 text-muted" />
                            {isMounted && totalItems > 0 && (
                                <span className="absolute top-0.5 right-0.5 w-4 h-4 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 rounded-full text-[9px] font-bold flex items-center justify-center text-white shadow-sm">
                                    {totalItems}
                                </span>
                            )}
                        </button>
                        <button
                            className="p-2 rounded-full hover:bg-foreground/5 transition-colors"
                            onClick={() => setIsProfileOpen(!isProfileOpen)}
                            aria-label="Profil"
                        >
                            <User className={clsx("w-5 h-5", user ? "text-[var(--color-primary)]" : "text-gray-500")} />
                        </button>
                        <button
                            className="text-foreground hover:text-[var(--color-primary)] p-2 rounded-full transition-colors"
                            onClick={() => setIsOpen(!isOpen)}
                            aria-label="Menü"
                        >
                            {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div>

                {/* Desktop Sculpted Curved Navbar (md+) */}
                <div className="hidden md:block relative w-full h-[94px]">
                    {/* Sculpted White Background Layer with Seamless Shadow */}
                    <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 flex items-start w-full pointer-events-none"
                        style={{ filter: "drop-shadow(0 8px 20px rgba(15, 23, 42, 0.07))" }}
                    >
                        {/* Left Wing */}
                        <div className="flex-1 h-[74px] bg-white/[0.97]" />

                        {/* Center Sculpted Ribbon with Arches & Orange Lip */}
                        <svg
                            viewBox="0 0 680 94"
                            className="w-[540px] lg:w-[640px] xl:w-[680px] h-[94px] shrink-0 block -mx-px"
                            preserveAspectRatio="none"
                        >
                            <defs>
                                <linearGradient id="navOrangeLip" x1="248" y1="74" x2="432" y2="74" gradientUnits="userSpaceOnUse">
                                    <stop offset="0%" stopColor="#FF6B00" stopOpacity="0" />
                                    <stop offset="22%" stopColor="#FF6B00" stopOpacity="0.9" />
                                    <stop offset="50%" stopColor="#FF5500" stopOpacity="1" />
                                    <stop offset="78%" stopColor="#F59E0B" stopOpacity="0.9" />
                                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            {/* 3 Sculpted Islands with Generous Soft Rounded Bottom Corners */}
                            <path
                                d="M 0,0 L 58,0 C 32,0 44,74 0,74 Z M 84,0 L 596,0 C 566,0 572,74 522,74 L 392,74 C 380,74 378,85 366,85 L 314,85 C 302,85 300,74 288,74 L 158,74 C 108,74 114,0 84,0 Z M 622,0 L 680,0 L 680,74 C 636,74 648,0 622,0 Z"
                                fill="rgba(255, 255, 255, 0.97)"
                            />
                            {/* Subtle Orange Curved Accent Lip at Bottom Center */}
                            <path
                                d="M 248,74 L 288,74 C 300,74 302,85 314,85 L 366,85 C 378,85 380,74 392,74 L 432,74"
                                fill="none"
                                stroke="url(#navOrangeLip)"
                                strokeWidth="3.2"
                                strokeLinecap="round"
                            />
                        </svg>

                        {/* Right Wing */}
                        <div className="flex-1 h-[74px] bg-white/[0.97]" />
                    </div>

                    {/* Interactive Foreground Content */}
                    <div className="relative z-10 w-full h-[74px] px-6 flex items-center justify-between max-w-7xl mx-auto pointer-events-none">
                        {/* Logo (Left Wing) */}
                        <Link
                            href="/"
                            className="pointer-events-auto flex items-center gap-2.5 text-[24px] lg:text-[26px] font-black tracking-tighter text-foreground group"
                        >
                            <div className="relative w-11 h-11 lg:w-12 lg:h-12 flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                                <Image
                                    src="/logo_orange.png" alt="Logo" fill priority unoptimized quality={100} sizes="48px" className="object-contain" style={{ imageRendering: 'crisp-edges' }}
                                />
                            </div>
                            <span className="group-hover:text-orange-600 transition-colors duration-300 whitespace-nowrap">
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400">BONTÓ</span>ÁRUHÁZ
                            </span>
                        </Link>

                        {/* Center Sculpted Menu */}
                        <div className="pointer-events-auto flex items-center gap-6 lg:gap-8 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                            {links.map((link) => {
                                const isActive = pathname === link.href;
                                return (
                                    <Link
                                        key={link.href}
                                        href={link.href}
                                        className={clsx(
                                            "text-sm font-bold transition-colors hover:text-[#FF5500] whitespace-nowrap",
                                            isActive ? "text-gray-950 font-extrabold" : "text-gray-600"
                                        )}
                                    >
                                        {link.label}
                                    </Link>
                                );
                            })}
                        </div>

                        {/* Actions (Right Wing) */}
                        <div className="pointer-events-auto flex items-center gap-3">
                            <button
                                data-testid="cart-icon"
                                className="relative group p-2.5 rounded-full hover:bg-orange-50 transition-colors cursor-pointer"
                                onClick={() => setIsCartOpen(true)}
                                aria-label="Kosár"
                            >
                                <ShoppingCart className="w-6 h-6 text-gray-600 group-hover:text-[#FF5500] transition-colors" />
                                {isMounted && totalItems > 0 && (
                                    <span className="absolute top-0.5 right-0.5 w-5 h-5 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 rounded-full text-[10px] font-bold flex items-center justify-center text-white shadow-[0_2px_8px_rgba(249,115,22,0.5)]">
                                        {totalItems}
                                    </span>
                                )}
                            </button>

                            <button
                                className="relative group p-2.5 rounded-full hover:bg-orange-50 transition-colors flex items-center justify-center cursor-pointer"
                                onClick={() => setIsProfileOpen(!isProfileOpen)}
                                aria-label="Profil"
                            >
                                <User className={clsx("w-6 h-6 transition-colors", user ? "text-[#FF5500]" : "text-gray-500 group-hover:text-[#FF5500]")} />
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Profile Side Drawer */}
            <AnimatePresence>
                {isProfileOpen && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsProfileOpen(false)}
                            className="fixed inset-0 bg-background/60 backdrop-blur-sm z-[65]" />

                        {/* Drawer */}
                        <motion.div
                            initial={{ x: "100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "100%" }}
                            transition={{ type: "spring", damping: 25, stiffness: 200 }}
                            className="fixed right-0 top-0 bottom-0 h-screen h-[100dvh] w-full sm:w-[400px] bg-background/90 backdrop-blur-2xl border-l border-border z-[70] flex flex-col shadow-2xl overflow-hidden" >
                            <div className="h-[72px] shrink-0 flex items-center justify-between px-6 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-md">
                                <span className="font-black text-lg uppercase tracking-wider text-white">Profil</span>
                                <button
                                    onClick={() => setIsProfileOpen(false)}
                                    className="p-2 rounded-full text-white hover:bg-white/20 transition-colors cursor-pointer"
                                    aria-label="Profil bezárása"
                                >
                                    <X className="w-6 h-6" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
                                {!user ? (
                                    <div className="flex flex-col gap-4">
                                        <div>
                                            <p className="text-lg font-bold text-foreground">Kedves Vásárlónk!</p>
                                            <p className="text-sm text-gray-600 mt-1">Lépj be a fiókodba a vásárláshoz.</p>
                                        </div>
                                        <Link
                                            href="/login" className="w-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 hover:brightness-105 text-white font-bold py-3 sm:py-4 rounded-xl transition-all shadow-[0_8px_20px_-4px_rgba(249,115,22,0.45)] flex items-center justify-center" onClick={() => setIsProfileOpen(false)}
                                        >
                                            Bejelentkezés / Regisztráció
                                        </Link>
                                    </div>
                                ) : (
                                    <div className="flex flex-col h-full gap-6">
                                        <div className="p-4 rounded-2xl bg-foreground/[0.02] border border-border">
                                            <div className="w-12 h-12 rounded-full bg-[var(--color-primary)]/10 flex items-center justify-center mb-3">
                                                <User className="w-6 h-6 text-[var(--color-primary)]" />
                                            </div>
                                            <p className="text-lg font-bold text-foreground">
                                                {user.user_metadata?.full_name || user.email?.split('@')[0]}
                                            </p>
                                            <p className="text-sm text-gray-600 break-all">{user.email}</p>
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <Link
                                                href="/profile" className="flex items-center gap-3 p-4 rounded-xl hover:bg-[var(--color-primary)]/5 transition-colors group" onClick={() => setIsProfileOpen(false)}
                                            >
                                                <div className="w-10 h-10 rounded-lg bg-[var(--color-primary)]/10 flex items-center justify-center group-hover:bg-[var(--color-primary)] group-hover:text-white text-[var(--color-primary)] transition-colors">
                                                    <User className="w-5 h-5" />
                                                </div>
                                                <span className="font-bold text-foreground">Profil adatok</span>
                                            </Link>

                                            {(user.app_metadata?.role === 'admin' || user.role === 'ADMIN') && (
                                                <Link
                                                    href="/admin" className="flex items-center gap-3 p-4 rounded-xl hover:bg-red-500/5 transition-colors group" onClick={() => setIsProfileOpen(false)}
                                                >
                                                    <div className="w-10 h-10 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center group-hover:bg-red-500 group-hover:text-white transition-colors">
                                                        <ShieldCheck className="w-5 h-5" />
                                                    </div>
                                                    <span className="font-bold text-red-500">Admin Panel</span>
                                                </Link>
                                            )}
                                        </div>

                                        <div className="mt-auto pt-6 border-t border-border">
                                            <button
                                                className="w-full flex items-center justify-center gap-2 p-4 rounded-xl text-red-500 hover:bg-red-500/10 font-bold transition-colors border border-red-500/20" onClick={handleSignOut}
                                            >
                                                <LogOut className="w-5 h-5" />
                                                Kijelentkezés
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Mobile Menu Side Drawer - Outside nav to prevent clipping by backdrop-blur */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        className="fixed right-0 top-0 bottom-0 h-screen h-[100dvh] w-[300px] bg-background/60 backdrop-blur-2xl border-l border-border z-[70] md:hidden flex flex-col shadow-2xl overflow-hidden" >
                        {/* Drawer Header */}
                        <div className="h-20 flex items-center justify-between px-6 border-b border-border bg-background/20 backdrop-blur-md">
                            <span className="font-bold text-lg uppercase tracking-widest text-[var(--color-primary)]">Menü</span>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-2 rounded-full hover:bg-foreground/5 transition-colors"
                                aria-label="Menü bezárása"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* Menu Links */}
                        <div className="flex flex-col p-4 gap-2 overflow-y-auto mt-2">
                            {links.map((link) => (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    className={clsx("flex items-center gap-4 px-4 py-4 rounded-2xl text-lg font-bold transition-all duration-200 relative group",
                                        pathname === link.href
                                            ? "text-[var(--color-primary)] bg-[var(--color-primary)]/10 shadow-sm" : "text-foreground hover:bg-[var(--color-primary)]/5")}
                                    onClick={() => setIsOpen(false)}
                                >
                                    <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300",
                                        pathname === link.href
                                            ? "bg-[var(--color-primary)] text-white shadow-lg shadow-[var(--color-primary)]/20" : "bg-foreground/10 text-foreground group-hover:bg-[var(--color-primary)] group-hover:text-white")}>
                                        <link.icon className="w-5 h-5" />
                                    </div>
                                    <span className="font-bold">{link.label}</span>
                                </Link>
                            ))}

                            {(user?.app_metadata?.role === 'admin' || user?.role === 'ADMIN') && (
                                <Link
                                    href="/admin"
                                    className={clsx("flex items-center gap-4 px-4 py-4 rounded-2xl text-lg font-bold transition-all duration-200 relative group mt-4 border border-red-500/20 text-red-500 hover:bg-red-500/10",
                                        pathname.startsWith('/admin') ? "bg-red-500/10 shadow-sm" : "")}
                                    onClick={() => setIsOpen(false)}
                                >
                                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/10 text-red-500 group-hover:bg-red-500 group-hover:text-white transition-all duration-300">
                                        <ShieldCheck className="w-5 h-5" />
                                    </div>
                                    <span className="font-bold">Admin Panel</span>
                                </Link>
                            )}
                        </div>

                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
