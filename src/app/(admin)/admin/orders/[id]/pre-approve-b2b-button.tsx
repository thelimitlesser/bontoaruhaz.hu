"use client";

import { useState, useTransition } from "react";
import { PackageCheck, Loader2, AlertCircle, Copy, Check } from "lucide-react";
import { preApproveB2BOrderAction } from "@/app/actions/order";
import { useRouter } from "next/navigation";

interface PreApproveB2BButtonProps {
    orderId: string;
    status: string;
    b2bItems: { code: string; name: string; quantity: number }[];
}

export function PreApproveB2BButton({ orderId, status, b2bItems }: PreApproveB2BButtonProps) {
    const [isPending, startTransition] = useTransition();
    const [showConfirm, setShowConfirm] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const router = useRouter();

    if (status !== "PENDING" || b2bItems.length === 0) return null;

    const codesText = b2bItems.map(i => `${i.code} (${i.quantity} db)`).join(", ");

    const handleCopyCodes = () => {
        navigator.clipboard?.writeText(b2bItems.map(i => i.code).join("\n"));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handlePreApprove = () => {
        setError(null);
        startTransition(async () => {
            const res = await preApproveB2BOrderAction(orderId);
            if (res.success) {
                setShowConfirm(false);
                router.refresh();
            } else {
                setError(res.error || "Hiba történt az előzetes jóváhagyás során.");
            }
        });
    };

    return (
        <div className="w-full space-y-2">
            {!showConfirm ? (
                <button
                    onClick={() => setShowConfirm(true)}
                    className="w-full bg-purple-600 hover:bg-purple-700 text-white font-black py-4 px-6 rounded-2xl flex items-center justify-center gap-3 transition-all shadow-lg shadow-purple-600/20 active:scale-[0.98] text-sm uppercase tracking-wider"
                >
                    <PackageCheck className="w-5 h-5" />
                    1. Lépés: Előzetes Jóváhagyás (Berendelés Iharostól)
                </button>
            ) : (
                <div className="bg-purple-50 dark:bg-purple-950/30 border-2 border-purple-300 dark:border-purple-700 rounded-2xl p-5 space-y-4">
                    <div className="space-y-1">
                        <h3 className="font-black text-purple-900 dark:text-purple-200 text-sm uppercase tracking-wider flex items-center gap-2">
                            <PackageCheck className="w-4 h-4" />
                            Előzetes B2B jóváhagyás megerősítése
                        </h3>
                        <p className="text-xs text-purple-800 dark:text-purple-300 leading-relaxed">
                            A rendelés státusza <strong>„Beszállítótól megrendelve”</strong> állapotra vált, és a vevő értesítést kap, hogy az új alkatrész beérkezése folyamatban van (1–2 munkanap). <strong>PannonXP címke és számla még NEM készül</strong> — azokat majd akkor generálod a zöld Jóváhagyás gombbal, amikor megérkezett a csomag az Iharostól!
                        </p>
                    </div>

                    <div className="bg-white dark:bg-zinc-900 border border-purple-200 dark:border-purple-800 rounded-xl p-3 flex items-center justify-between gap-2">
                        <div className="text-xs font-mono text-gray-800 dark:text-gray-200 truncate">
                            <span className="font-bold text-purple-700 dark:text-purple-400">Iharos cikkszám(ok):</span> {codesText}
                        </div>
                        <button
                            type="button"
                            onClick={handleCopyCodes}
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 bg-purple-100 hover:bg-purple-200 text-purple-800 rounded-lg text-[11px] font-bold transition-colors"
                        >
                            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copied ? "Másolva" : "Másolás"}
                        </button>
                    </div>

                    <div className="flex gap-3">
                        <button
                            onClick={handlePreApprove}
                            disabled={isPending}
                            className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                        >
                            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
                            Megerősítés (Berendelve az Iharostól)
                        </button>
                        <button
                            onClick={() => { setShowConfirm(false); setError(null); }}
                            disabled={isPending}
                            className="px-4 py-3 bg-white dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 font-bold rounded-xl text-xs"
                        >
                            Mégse
                        </button>
                    </div>

                    {error && (
                        <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
