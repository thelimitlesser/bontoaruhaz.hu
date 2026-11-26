"use client";

import { useState, useTransition } from "react";
import { RefreshCw, Loader2, AlertCircle } from "lucide-react";
import { regeneratePxpLabelAction } from "@/app/actions/shipping";
import { useRouter } from "next/navigation";

export function RegenerateLabelButton({ orderId }: { orderId: string }) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);
    const router = useRouter();

    const handleRegenerate = () => {
        setError(null);
        startTransition(async () => {
            const res = await regeneratePxpLabelAction(orderId);
            if (res.success) {
                setConfirming(false);
                router.refresh();
            } else {
                setError(res.error || "Hiba történt az új címke generálásakor.");
            }
        });
    };

    return (
        <div className="space-y-2">
            {!confirming ? (
                <button
                    onClick={() => setConfirming(true)}
                    className="w-full py-2 bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all border border-gray-200 dark:border-white/10"
                >
                    <RefreshCw className="w-3 h-3" /> Új PXP Címke Generálása
                </button>
            ) : (
                <div className="p-2.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg space-y-2">
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-tight font-medium">
                        Új PannonXP fuvarlevelet generál (számla és fizetés érintetlen marad), és a csomag újra feladásra váró lesz a napi zárásnál. Biztosan mehet?
                    </p>
                    <div className="flex gap-2">
                        <button
                            onClick={handleRegenerate}
                            disabled={isPending}
                            className="flex-1 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded text-[10px] font-bold uppercase flex items-center justify-center gap-1"
                        >
                            {isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                            Igen, új címke
                        </button>
                        <button
                            onClick={() => { setConfirming(false); setError(null); }}
                            disabled={isPending}
                            className="px-2.5 py-1.5 bg-white dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 rounded text-[10px] font-bold"
                        >
                            Mégse
                        </button>
                    </div>
                </div>
            )}
            {error && (
                <div className="p-2 bg-red-50 border border-red-200 text-red-700 rounded text-[10px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}
        </div>
    );
}
