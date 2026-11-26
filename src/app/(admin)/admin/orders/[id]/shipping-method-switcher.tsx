"use client";

import { useState, useTransition } from "react";
import { Truck, Store, ArrowRightLeft, Loader2, AlertCircle } from "lucide-react";
import { changeOrderShippingMethod } from "@/app/actions/order";
import { useRouter } from "next/navigation";

interface ShippingMethodSwitcherProps {
    orderId: string;
    currentMethod: string;
    defaultShippingFee?: number;
    hasTrackingNumber: boolean;
}

export function ShippingMethodSwitcher({
    orderId,
    currentMethod,
    defaultShippingFee = 3800,
    hasTrackingNumber
}: ShippingMethodSwitcherProps) {
    const isPickup = currentMethod === "PICKUP";
    const [isOpen, setIsOpen] = useState(false);
    const [shippingFee, setShippingFee] = useState<number>(defaultShippingFee);
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    if (hasTrackingNumber) {
        return null; // Ha már van címke, nem módosítható
    }

    const handleSwitch = (newMethod: "PICKUP" | "PANNON_XP") => {
        setError(null);
        startTransition(async () => {
            const res = await changeOrderShippingMethod(
                orderId,
                newMethod,
                newMethod === "PANNON_XP" ? shippingFee : undefined
            );

            if (res.success) {
                setIsOpen(false);
                router.refresh();
            } else {
                setError(res.error || "Hiba történt a szállítási mód módosításakor.");
            }
        });
    };

    return (
        <div className="mt-2">
            {!isOpen ? (
                <button
                    onClick={() => setIsOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:text-orange-600 hover:underline transition-colors py-1"
                >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Szállítási mód módosítása ({isPickup ? "Váltás Futárra" : "Váltás Személyesre"})
                </button>
            ) : (
                <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5 space-y-3 mt-2 text-xs">
                    <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900">
                            {isPickup ? "Váltás PannonXP futárszállításra" : "Váltás személyes átvételre"}
                        </span>
                        <button
                            onClick={() => { setIsOpen(false); setError(null); }}
                            className="text-gray-400 hover:text-gray-600 font-bold px-1"
                        >
                            ✕
                        </button>
                    </div>

                    {isPickup ? (
                        <div className="space-y-2">
                            <p className="text-gray-600 leading-relaxed">
                                A megrendelés átvált futárszállításra (PannonXP). A jóváhagyáskor automatikusan létrejön a szállítási címke.
                            </p>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                    Felszámított szállítási díj (Ft):
                                </label>
                                <input
                                    type="number"
                                    value={shippingFee}
                                    onChange={(e) => setShippingFee(Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                                <span className="text-[10px] text-gray-500 mt-0.5 block">
                                    Ez a díj hozzáadódik a végösszeghez / utánvéthez.
                                </span>
                            </div>
                            <button
                                onClick={() => handleSwitch("PANNON_XP")}
                                disabled={isPending}
                                className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all shadow-sm"
                            >
                                {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                                Átváltás Futárra (+{shippingFee.toLocaleString('hu-HU')} Ft)
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-gray-600 leading-relaxed">
                                A megrendelés átvált személyes átvételre. A szállítási díj lekerül a végösszegről (0 Ft), és nem készül PannonXP fuvarlevél.
                            </p>
                            <button
                                onClick={() => handleSwitch("PICKUP")}
                                disabled={isPending}
                                className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all shadow-sm"
                            >
                                {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Store className="w-3.5 h-3.5" />}
                                Átváltás Személyes Átvételre (0 Ft szállítás)
                            </button>
                        </div>
                    )}

                    {error && (
                        <div className="p-2 bg-red-100 border border-red-200 text-red-700 rounded-lg flex items-center gap-1.5 text-[11px]">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
