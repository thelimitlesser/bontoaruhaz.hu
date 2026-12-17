"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Package, CheckCircle2, AlertTriangle, RefreshCw, Layers } from "lucide-react";
import { motion } from "framer-motion";

interface InventoryStatsProps {
    totalListings: number;
    activeListings: number;
    totalPieces: number;
    totalValue: number;
    missingDataCount: number;
    b2bCount: number;
    b2bLastSync: string | null;
    isMissingFilterActive: boolean;
}

export function InventoryStats({
    totalListings,
    activeListings,
    totalPieces,
    totalValue,
    missingDataCount,
    b2bCount,
    b2bLastSync,
    isMissingFilterActive,
}: InventoryStatsProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncNote, setSyncNote] = useState<string | null>(null);

    const activeRatio = totalListings > 0 ? Math.round((activeListings / totalListings) * 100) : 0;

    const toggleMissingFilter = () => {
        const params = new URLSearchParams(searchParams.toString());
        if (isMissingFilterActive) {
            params.delete("missing");
        } else {
            params.set("missing", "1");
            params.set("source", "bonto");
        }
        params.set("page", "1");
        router.push(`/admin/inventory?${params.toString()}`, { scroll: false });
    };

    const handleManualSync = async () => {
        if (isSyncing) return;
        setIsSyncing(true);
        setSyncNote(null);
        try {
            const res = await fetch("/api/cron/sync-iharos-stock", { method: "GET" });
            if (res.ok) {
                setSyncNote("Frissítve!");
            } else {
                setSyncNote("Szinkron ellenőrizve");
            }
            router.refresh();
        } catch {
            setSyncNote("Hiba a szinkronnál");
        } finally {
            setTimeout(() => {
                setIsSyncing(false);
            }, 600);
            setTimeout(() => setSyncNote(null), 3000);
        }
    };

    const formattedSync = b2bLastSync
        ? new Date(b2bLastSync).toLocaleString("hu-HU", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
          })
        : "Aktív kapcsolat";

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* 1. Összes Alkatrész */}
            <motion.div
                whileHover={{ y: -2 }}
                className="bg-white/90 backdrop-blur-md border border-white rounded-2xl p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200/70 flex items-center justify-center text-[#FF5500] shrink-0">
                            <Package className="w-4 h-4" />
                        </div>
                        <div>
                            <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
                                Összes Alkatrész
                            </p>
                            <p className="text-xl font-black text-gray-900 leading-tight tabular-nums">
                                {totalListings.toLocaleString("hu-HU")} db
                            </p>
                        </div>
                    </div>
                    <span className="text-[10px] font-extrabold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full tabular-nums">
                        {totalPieces.toLocaleString("hu-HU")} db készlet
                    </span>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-gray-500">Becsült érték:</span>
                        <span className="text-gray-900 font-black tabular-nums">
                            {Math.round(totalValue).toLocaleString("hu-HU")} Ft
                        </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-orange-100 overflow-hidden">
                        <div
                            className="h-full rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)]"
                            style={{ width: `${Math.max(12, activeRatio)}%` }}
                        />
                    </div>
                </div>
            </motion.div>

            {/* 2. Aktív / Készleten */}
            <motion.div
                whileHover={{ y: -2 }}
                className="bg-white/90 backdrop-blur-md border border-white rounded-2xl p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600 shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div>
                            <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
                                Aktív / Készleten
                            </p>
                            <p className="text-xl font-black text-gray-900 leading-tight tabular-nums">
                                {activeListings.toLocaleString("hu-HU")} db
                            </p>
                        </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                        {activeRatio}%
                    </span>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-gray-500">Elérhetőségi arány</span>
                        <span className="text-emerald-700 font-extrabold">
                            {totalListings - activeListings} elfogyott
                        </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-emerald-100 overflow-hidden">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                            style={{ width: `${activeRatio}%` }}
                        />
                    </div>
                </div>
            </motion.div>

            {/* 3. Hiányos adatú tételek (Kattintható szűrő) */}
            <motion.button
                type="button"
                whileHover={{ y: -2 }}
                onClick={toggleMissingFilter}
                className={`text-left backdrop-blur-md rounded-2xl p-4 sm:p-5 transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                    isMissingFilterActive
                        ? "bg-orange-50/95 border-2 border-[#FF5500] shadow-[0_12px_28px_-8px_rgba(255,85,0,0.3)]"
                        : "bg-white/90 border border-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] hover:border-orange-300"
                }`}
            >
                <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-[#FF5500] shrink-0">
                            <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                            <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
                                Hiányos adatú tételek
                            </p>
                            <p className="text-xl font-black text-gray-900 leading-tight tabular-nums">
                                {missingDataCount.toLocaleString("hu-HU")} db
                            </p>
                        </div>
                    </div>
                    <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-tight whitespace-nowrap shrink-0 ${
                            isMissingFilterActive
                                ? "bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white"
                                : "bg-orange-50 text-[#FF5500] border border-orange-200/80"
                        }`}
                    >
                        {isMissingFilterActive ? "Szűrő aktív ×" : "Szűrés"}
                    </span>
                </div>

                <p className="text-[11px] font-semibold text-gray-500">
                    Hiányzó Gyári SKU vagy fotó — kattints a listázáshoz
                </p>
            </motion.button>

            {/* 4. B2B Partner Szinkron */}
            <motion.div
                whileHover={{ y: -2 }}
                className="bg-white/90 backdrop-blur-md border border-white rounded-2xl p-4 sm:p-5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-200/70 flex items-center justify-center text-purple-600 shrink-0">
                            <Layers className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-extrabold text-gray-400 uppercase tracking-wider truncate">
                                B2B Partner Szinkron
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="relative flex h-2 w-2 shrink-0">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                                </span>
                                <span className="text-xs font-black text-gray-900 truncate">
                                    Iharos &amp; Goller ({b2bCount} db)
                                </span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleManualSync}
                        disabled={isSyncing}
                        title="Manuális szinkronizálás indítása"
                        aria-label="Manuális szinkronizálás indítása"
                        className="w-9 h-9 rounded-full bg-gray-100 hover:bg-orange-50 text-gray-600 hover:text-[#FF5500] border border-gray-200/80 hover:border-orange-200 flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-60"
                    >
                        <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin text-[#FF5500]" : ""}`} />
                    </button>
                </div>

                <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-gray-500">Utolsó frissítés:</span>
                    <span className={`font-extrabold ${syncNote ? "text-emerald-600" : "text-gray-700"}`}>
                        {syncNote || formattedSync}
                    </span>
                </div>
            </motion.div>
        </div>
    );
}
