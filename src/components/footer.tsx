"use client";

import Link from "next/link";
import { Mail, Phone, MapPin } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";

export function Footer() {
    const pathname = usePathname();

    if (pathname?.startsWith("/admin")) {
        return null; // Don't show footer on admin pages
    }

    return (
        <footer
            className="relative shrink-0 w-full bg-[#0b132b] text-gray-200 font-[family-name:var(--font-geist-sans)]"
            style={{ backgroundImage: "linear-gradient(135deg, #0b132b 0%, #162850 50%, #070d1d 100%)" }}
        >
            {/* Top Orange-Amber Gradient Accent Line */}
            <div className="h-1 w-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400" />

            {/* Subtle Ambient Deep Blue & Warm Glows (clipped inside absolute wrapper so footer never collapses in Safari flex) */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-blue-500/10 blur-[120px]" />
                <div className="absolute -bottom-24 right-1/4 w-96 h-72 rounded-full bg-orange-500/10 blur-[120px]" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto px-6 pt-16 pb-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-12 border-b border-white/10 pb-12">

                    {/* Brand Info */}
                    <div className="space-y-4 text-center sm:text-left">
                        <Link href="/" className="inline-flex items-center gap-2 text-xl sm:text-2xl font-black tracking-tighter text-white group mx-auto sm:mx-0">
                            <div className="relative w-10 h-10 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                <Image
                                    src="/logo_orange.png"
                                    alt="Logo"
                                    width={40}
                                    height={40}
                                    className="object-contain"
                                    style={{ imageRendering: 'crisp-edges' }}
                                />
                            </div>
                            <span className="whitespace-nowrap">
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 via-orange-400 to-amber-300">BONTÓ</span>ÁRUHÁZ
                            </span>
                        </Link>
                        <p className="text-sm text-slate-300/80 leading-relaxed max-w-xs mx-auto sm:mx-0">
                            Kiváló minőségű bontott autóalkatrészek, megbízható forrásból, garanciával, egyenesen a raktárunkból.
                        </p>
                    </div>

                    {/* Quick Links */}
                    <div className="flex flex-col items-center sm:items-start space-y-1">
                        <h4 className="text-white font-bold uppercase tracking-wider text-sm mb-4 text-center sm:text-left">Információk</h4>
                        <div className="flex flex-col items-center sm:items-start w-full">
                            <Link href="/about" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Rólunk</Link>
                            <Link href="/faq" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Gyakori Kérdések</Link>
                            <Link href="/warranty" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Garancia és Visszaküldés</Link>
                            <Link href="/shipping" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Szállítási Információk</Link>
                            <Link href="/terms" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Általános Szerződési Feltételek</Link>
                            <Link href="/privacy" className="text-slate-300 hover:text-amber-400 transition-colors text-sm py-2 px-2 sm:-ml-2 rounded-lg text-center sm:text-left w-full sm:w-auto">Adatvédelmi Tájékoztató</Link>
                        </div>
                    </div>

                    {/* Contact */}
                    <div className="flex flex-col items-center sm:items-start space-y-3.5">
                        <h4 className="text-white font-bold uppercase tracking-wider text-sm mb-2">Kapcsolat</h4>
                        <a href="tel:+36706121277" className="flex items-center gap-3 text-sm text-slate-200 hover:text-amber-400 transition-colors group">
                            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-600 via-orange-500 to-amber-400 flex items-center justify-center shadow-[0_4px_12px_-2px_rgba(249,115,22,0.45)] shrink-0 group-hover:scale-105 transition-transform">
                                <Phone className="w-4 h-4 text-white" />
                            </span>
                            <span>+36 70 612 1277</span>
                        </a>
                        <a href="mailto:bontoaruhaz@gmail.com" className="flex items-center gap-3 text-sm text-slate-200 hover:text-amber-400 transition-colors group">
                            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-600 via-orange-500 to-amber-400 flex items-center justify-center shadow-[0_4px_12px_-2px_rgba(249,115,22,0.45)] shrink-0 group-hover:scale-105 transition-transform">
                                <Mail className="w-4 h-4 text-white" />
                            </span>
                            <span>bontoaruhaz@gmail.com</span>
                        </a>
                        <div className="flex items-center gap-3 text-sm text-slate-200">
                            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-600 via-orange-500 to-amber-400 flex items-center justify-center shadow-[0_4px_12px_-2px_rgba(249,115,22,0.45)] shrink-0">
                                <MapPin className="w-4 h-4 text-white" />
                            </span>
                            <span>8111 Seregélyes-Jánosmajor</span>
                        </div>
                    </div>

                </div>

                {/* Copyright */}
                <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4 text-center sm:text-left">
                    <p>© {new Date().getFullYear()} BONTÓÁRUHÁZ. Minden jog fenntartva.</p>
                    <div className="flex flex-wrap items-center justify-center gap-6">
                        <Link href="/shipping" className="hover:text-white transition-colors py-2 px-3 -my-2 rounded-md">Szállítás</Link>
                        <Link href="/terms" className="hover:text-white transition-colors py-2 px-3 -my-2 rounded-md">ÁSZF</Link>
                        <Link href="/privacy" className="hover:text-white transition-colors py-2 px-3 -my-2 rounded-md">Adatvédelem</Link>
                        <Link href="/impressum" className="hover:text-white transition-colors py-2 px-3 -my-2 rounded-md">Impresszum</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
