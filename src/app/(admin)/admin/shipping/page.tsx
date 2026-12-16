'use client';

import { useState, useEffect } from "react";
import {
    Printer,
    Download,
    Truck,
    Package,
    CheckCircle2,
    AlertCircle,
    FileText,
    Loader2,
    X,
    Copy,
    Check,
    Eye,
    ChevronDown,
    Tag,
} from "lucide-react";
import { closePxpDay, getManifestHistory } from "@/app/actions/shipping";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";

interface ShippingOrder {
    id: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    trackingNumber: string;
    shippingAddress: string;
}

export default function ShippingPage() {
    const [orders, setOrders] = useState<ShippingOrder[]>([]);
    const [manifests, setManifests] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isClosing, setIsClosing] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [isPrinting, setIsPrinting] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [manifestResult, setManifestResult] = useState<{ count: number; pdfBase64: string } | null>(null);
    const [copiedTracking, setCopiedTracking] = useState<string | null>(null);
    const [showAllManifests, setShowAllManifests] = useState(false);

    useEffect(() => {
        fetchOrders();
    }, []);

    const fetchOrders = async () => {
        try {
            const res = await fetch('/api/admin/orders?status=PROCESSING');
            const data = await res.json();
            // Filter only those with tracking number
            const readyOrders = data.filter((o: any) => o.trackingNumber);
            setOrders(readyOrders);

            const manifestRes = await getManifestHistory();
            if (manifestRes.success) {
                setManifests(manifestRes.manifests || []);
            }
        } catch (error) {
            console.error("Order fetch error:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleManifest = async () => {
        setShowConfirmModal(false);
        setIsClosing(true);
        setMessage(null);
        setManifestResult(null);

        try {
            const result = await closePxpDay();
            if (result.success) {
                setManifestResult({
                    count: result.count || 0,
                    pdfBase64: result.pdfBase64 || ''
                });

                if (result.success && result.count && result.count > 0) {
                    setMessage({ type: 'success', text: "Napi zárás sikeres!" });
                }

                fetchOrders();
            } else {
                setMessage({ type: 'error', text: result.error || "Hiba történt a zárás során." });
            }
        } catch (error: any) {
            setMessage({ type: 'error', text: error.message });
        } finally {
            setIsClosing(false);
        }
    };

    const handleDownloadManifest = async (id: string) => {
        window.open(`/api/admin/shipping/manifest/${id}`, '_blank');
    };

    const handleBulkLabels = async () => {
        const trackingNumbers = orders.map(o => o.trackingNumber).filter(Boolean);
        if (trackingNumbers.length === 0) return;

        setIsPrinting(true);
        try {
            const ids = trackingNumbers.join(',');
            window.open(`/api/admin/shipping/bulk-labels?ids=${ids}`, '_blank');
            setMessage({ type: 'success', text: "Címkék megnyitása folyamatban..." });
        } catch (error: any) {
            setMessage({ type: 'error', text: error.message });
        } finally {
            setIsPrinting(false);
        }
    };

    const handleSingleLabel = (trackingNumber: string) => {
        if (!trackingNumber) return;
        window.open(`/api/admin/shipping/bulk-labels?ids=${trackingNumber}`, '_blank');
    };

    const handleCopyTracking = async (trackingNumber: string) => {
        try {
            await navigator.clipboard.writeText(trackingNumber);
            setCopiedTracking(trackingNumber);
            setTimeout(() => setCopiedTracking(null), 1800);
        } catch {
            // fallback ignored
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <p className="text-gray-500 font-semibold text-sm">Betöltés...</p>
            </div>
        );
    }

    const cappedManifests = manifests.slice(0, 20);
    const visibleManifests = showAllManifests ? cappedManifests : cappedManifests.slice(0, 3);

    return (
        <div className="w-full space-y-6 text-gray-900 pb-12">
            {/* 1. Floating Glassmorphism Header Card (Clean & Compact) */}
            <header className="w-full bg-white/85 backdrop-blur-xl border border-white rounded-3xl px-5 py-4 sm:px-6 sm:py-5 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-900 leading-none">
                    Szállításkezelő
                </h1>

                {/* Right Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={handleBulkLabels}
                        disabled={orders.length === 0 || isPrinting || isClosing}
                        className="inline-flex items-center gap-2 bg-white hover:bg-blue-50/70 text-gray-700 hover:text-blue-700 border border-gray-200 hover:border-blue-300 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                        {isPrinting ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> : <Printer className="w-4 h-4 text-blue-600" />}
                        <span>Címkék nyomtatása ({orders.length})</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowConfirmModal(true)}
                        disabled={orders.length === 0 || isClosing || isPrinting}
                        className="inline-flex items-center gap-2 bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] hover:brightness-105 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider shadow-[0_10px_24px_-6px_rgba(37,99,235,0.5)] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                        {isClosing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />}
                        <span>NAPI ZÁRÁS INDÍTÁSA ({orders.length})</span>
                    </button>
                </div>
            </header>

            {/* Modals & Loading Overlay (100% original behavior preserved) */}
            <AnimatePresence>
                {showConfirmModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl space-y-6"
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
                                    <Printer className="w-6 h-6" />
                                </div>
                                <button
                                    onClick={() => setShowConfirmModal(false)}
                                    className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black text-gray-900">Biztosan lezárod a napot?</h3>
                                <p className="text-gray-500 leading-relaxed text-sm">
                                    Ez a folyamat összesíti a jelenlegi <span className="font-bold text-blue-600">{orders.length} db</span> csomagot, és elküldi a PannonXP-nek. Ezután generálódik a gyűjtőlista.
                                </p>
                            </div>
                            <div className="flex flex-col gap-3 pt-2">
                                <button
                                    onClick={handleManifest}
                                    className="w-full bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] hover:brightness-105 text-white py-4 rounded-2xl font-black shadow-lg shadow-blue-500/25 transition-all active:scale-95 cursor-pointer"
                                >
                                    IGEN, ZÁRÁS INDÍTÁSA
                                </button>
                                <button
                                    onClick={() => setShowConfirmModal(false)}
                                    className="w-full bg-gray-100 hover:bg-gray-200/80 text-gray-600 py-3.5 rounded-2xl font-bold transition-all cursor-pointer"
                                >
                                    MÉGSEM
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}

                {manifestResult && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-emerald-900/60 backdrop-blur-sm"
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center space-y-6"
                        >
                            <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mx-auto">
                                <CheckCircle2 className="w-10 h-10" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black text-gray-900">Sikeres napi zárás!</h3>
                                <p className="text-gray-500 text-sm">
                                    <span className="font-bold text-emerald-600">{manifestResult.count} db</span> rendelés állapota &quot;Kiszállítás alatt&quot;-ra váltott.
                                </p>
                            </div>

                            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 text-emerald-800 text-sm flex items-start gap-3 text-left">
                                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                                <p>A gyűjtőlista letöltése elindult. Ha nem látod a letöltést, kattints az alábbi gombra!</p>
                            </div>

                            <div className="flex flex-col gap-3 pt-2">
                                <button
                                    onClick={() => window.open(`/api/admin/shipping/bulk-labels?ids=${orders.map(o => o.trackingNumber).join(',')}`, '_blank')}
                                    className="w-full bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] hover:brightness-105 text-white py-4 rounded-2xl font-bold shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                                >
                                    <Printer className="w-5 h-5" />
                                    CÍMKÉK MEGNYITÁSA ÚJ ABLAKBAN
                                </button>
                                <button
                                    onClick={() => setManifestResult(null)}
                                    className="w-full bg-gray-100 hover:bg-gray-200/80 text-gray-600 py-3.5 rounded-2xl font-bold transition-all cursor-pointer"
                                >
                                    RENDBEN
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}

                {isClosing && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[110] flex items-center justify-center bg-white/80 backdrop-blur-md cursor-wait"
                    >
                        <div className="flex flex-col items-center gap-6 text-center">
                            <div className="relative">
                                <div className="absolute inset-0 bg-blue-500/20 blur-2xl rounded-full animate-pulse" />
                                <Loader2 className="w-20 h-20 text-blue-600 animate-spin relative z-10" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black text-gray-900">Napi zárás folyamatban...</h3>
                                <p className="text-gray-500 font-medium">Kapcsolódás a PannonXP szerveréhez. Kérjük ne zárd be az ablakot!</p>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {message && (
                <div
                    className={`p-4 rounded-2xl flex items-center gap-3 border ${
                        message.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                >
                    {message.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <p className="text-sm font-bold">{message.text}</p>
                </div>
            )}

            {/* 3. Main 2-Column Content: Packages Table (Left) + Manifests List (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {/* Left (2/3): Feladásra váró csomagok */}
                <section className="lg:col-span-2 bg-white/90 backdrop-blur-md border border-white rounded-3xl shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] overflow-hidden">
                    {/* Subtle Top Blue Gradient Strip */}
                    <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-sky-400" />

                    <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between gap-3">
                        <h2 className="text-lg font-black text-gray-900 flex items-center gap-2.5">
                            <Package className="w-5 h-5 text-blue-600" />
                            <span>Feladásra váró csomagok</span>
                        </h2>
                        <span className="text-[11px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200/70 px-3 py-1 rounded-full">
                            {orders.length} db kész
                        </span>
                    </div>

                    {orders.length === 0 ? (
                        <div className="p-14 text-center space-y-3">
                            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto text-blue-400">
                                <Truck className="w-8 h-8" />
                            </div>
                            <h3 className="text-lg font-black text-gray-900">Nincsenek lezárható csomagok</h3>
                            <p className="text-gray-500 max-w-xs mx-auto text-sm font-medium">
                                Előbb generálj fuvarlevelet a rendelés részletei oldalon.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="bg-gray-50/80 border-b border-gray-100">
                                        <th className="px-6 py-3.5 text-[11px] font-extrabold uppercase text-gray-400 tracking-wider text-left">
                                            Rendelés ID
                                        </th>
                                        <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase text-gray-400 tracking-wider text-left">
                                            Címzett
                                        </th>
                                        <th className="px-5 py-3.5 text-[11px] font-extrabold uppercase text-gray-400 tracking-wider text-left">
                                            Követési szám
                                        </th>
                                        <th className="px-6 py-3.5 text-[11px] font-extrabold uppercase text-gray-400 tracking-wider text-left">
                                            Műveletek
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {orders.map((order) => {
                                        let address: any = {};
                                        try {
                                            address = JSON.parse(order.shippingAddress || "{}");
                                        } catch {
                                            address = {};
                                        }
                                        const isCopied = copiedTracking === order.trackingNumber;

                                        return (
                                            <tr key={order.id} className="hover:bg-blue-50/30 transition-colors">
                                                <td className="px-6 py-4 align-middle whitespace-nowrap">
                                                    <div className="font-mono text-xs px-2.5 py-1 bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 text-white rounded-lg w-fit font-black uppercase shadow-sm">
                                                        #{order.id.slice(0, 8)}
                                                    </div>
                                                    <div className="text-[11px] text-gray-400 font-semibold mt-1">
                                                        {new Date(order.createdAt).toLocaleDateString('hu-HU', {
                                                            year: 'numeric',
                                                            month: '2-digit',
                                                            day: '2-digit',
                                                        })}
                                                    </div>
                                                </td>

                                                <td className="px-5 py-4 align-middle">
                                                    <div className="font-extrabold text-sm text-gray-900">
                                                        {address.name || "Ismeretlen"}
                                                    </div>
                                                    <div className="text-xs text-gray-500 font-medium">
                                                        {address.postalCode} {address.city}
                                                    </div>
                                                </td>

                                                <td className="px-5 py-4 align-middle whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyTracking(order.trackingNumber)}
                                                        title="Követési szám másolása"
                                                        className="inline-flex items-center gap-2 font-mono text-xs text-blue-700 font-bold bg-blue-50 hover:bg-blue-100 border border-blue-200/70 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                                                    >
                                                        <span>{order.trackingNumber}</span>
                                                        {isCopied ? (
                                                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                        ) : (
                                                            <Copy className="w-3.5 h-3.5 text-blue-500" />
                                                        )}
                                                    </button>
                                                </td>

                                                <td className="px-6 py-4 align-middle whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSingleLabel(order.trackingNumber)}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-extrabold transition-all cursor-pointer"
                                                        >
                                                            <Printer className="w-3.5 h-3.5" />
                                                            <span>Címke</span>
                                                        </button>
                                                        <Link
                                                            href={`/admin/orders/${order.id}`}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gray-100 hover:bg-gray-200/80 text-gray-700 hover:text-gray-900 border border-gray-200/80 text-xs font-bold transition-all"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                            <span>Részletek</span>
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* Right (1/3): Utolsó gyűjtőlisták (Top of right column, default 3, expandable up to 20) */}
                <section className="bg-white/90 backdrop-blur-md border border-white rounded-3xl p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)]">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-blue-600" />
                            <span>Utolsó gyűjtőlisták</span>
                        </h3>
                        {cappedManifests.length > 0 && (
                            <span className="text-[11px] font-bold text-gray-400">
                                {cappedManifests.length} db
                            </span>
                        )}
                    </div>

                    {cappedManifests.length === 0 ? (
                        <p className="text-xs text-gray-400 text-center py-8 font-medium italic">
                            Jelenleg nincs korábbi zárási adat.
                        </p>
                    ) : (
                        <>
                            <div className="space-y-2.5">
                                <AnimatePresence initial={false}>
                                    {visibleManifests.map((m) => (
                                        <motion.div
                                            key={m.id}
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: "auto" }}
                                            exit={{ opacity: 0, height: 0 }}
                                            transition={{ duration: 0.22 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="flex items-center justify-between p-3.5 rounded-2xl border border-gray-100 bg-gray-50/80 hover:bg-blue-50/50 hover:border-blue-200/70 transition-colors">
                                                <div>
                                                    <div className="text-xs sm:text-sm font-extrabold text-gray-900">
                                                        {new Date(m.createdAt).toLocaleDateString('hu-HU', {
                                                            year: 'numeric',
                                                            month: 'short',
                                                            day: 'numeric',
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                        })}
                                                    </div>
                                                    <div className="text-[11px] font-bold text-blue-600 mt-0.5">
                                                        {m.itemCount} csomag
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadManifest(m.id)}
                                                    className="w-9 h-9 bg-white rounded-full shadow-sm border border-gray-200 text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 flex items-center justify-center transition-all cursor-pointer shrink-0"
                                                    title="PDF letöltése"
                                                    aria-label="PDF letöltése"
                                                >
                                                    <Download className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>

                            {cappedManifests.length > 3 && (
                                <button
                                    type="button"
                                    onClick={() => setShowAllManifests((s) => !s)}
                                    className="mt-4 w-full py-2.5 px-4 rounded-2xl bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/70 text-blue-700 text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer"
                                >
                                    <span>
                                        {showAllManifests
                                            ? "Kevesebb gyűjtőlista mutatása"
                                            : `Összes gyűjtőlista megtekintése (max. 20 db)`}
                                    </span>
                                    <ChevronDown
                                        className={`w-4 h-4 transition-transform duration-300 ${
                                            showAllManifests ? "rotate-180" : ""
                                        }`}
                                    />
                                </button>
                            )}
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}
