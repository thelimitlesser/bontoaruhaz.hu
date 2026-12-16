"use client";

import { X, Trash2, ShoppingBag, Minus, Plus, Clock, ShieldCheck, Truck, ArrowRight } from "lucide-react";
import { useCart } from "@/context/cart-context";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

function CountdownTimer({ expiresAt }: { expiresAt: number }) {
    const [timeLeft, setTimeLeft] = useState(expiresAt - Date.now());

    useEffect(() => {
        const interval = setInterval(() => {
            setTimeLeft(expiresAt - Date.now());
        }, 1000);
        return () => clearInterval(interval);
    }, [expiresAt]);

    if (timeLeft <= 0) return <span className="text-red-600 font-extrabold">Lejárt</span>;

    const minutes = Math.floor((timeLeft / 1000) / 60);
    const seconds = Math.floor((timeLeft / 1000) % 60);

    return (
        <span className={`${minutes < 3 ? 'text-red-600 animate-pulse' : 'text-orange-600'} font-black tabular-nums`}>
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
        </span>
    );
}


export function CartDrawer() {
    const { items, removeItem, updateQuantity, totalPrice, isCartOpen, setIsCartOpen } = useCart();

    // Earliest active reservation timestamp for the urgency banner
    const earliestExpiry = items.reduce<number | null>((min, item) => {
        if (!item.reservedUntil) return min;
        return min === null ? item.reservedUntil : Math.min(min, item.reservedUntil);
    }, null);

    // Prevent scrolling when cart is open
    useEffect(() => {
        if (isCartOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
        return () => {
            document.body.style.overflow = "unset";
        };
    }, [isCartOpen]);

    return (
        <AnimatePresence>
            {isCartOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/35 backdrop-blur-sm z-[65]"
                        onClick={() => setIsCartOpen(false)}
                    />

                    {/* Drawer */}
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", damping: 26, stiffness: 220 }}
                        className="fixed right-0 top-0 bottom-0 w-full sm:w-[450px] sm:rounded-l-[28px] bg-[#fffaf6] border-l border-orange-200/80 z-[70] flex flex-col shadow-2xl overflow-hidden"
                    >
                        {/* Orange Gradient Header */}
                        <div className="h-[72px] shrink-0 flex items-center justify-between px-6 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 text-white shadow-md">
                            <h2 className="text-lg font-black text-white flex items-center gap-2.5 uppercase tracking-wider">
                                <ShoppingBag className="w-5 h-5 text-white shrink-0" />
                                Kosár
                                <span className="text-xs font-bold text-white/90 bg-white/20 px-2.5 py-0.5 rounded-full tracking-normal normal-case">
                                    {items.length} termék
                                </span>
                            </h2>
                            <button
                                onClick={() => setIsCartOpen(false)}
                                aria-label="Kosár bezárása"
                                className="p-2 rounded-full text-white hover:bg-white/20 transition-colors cursor-pointer"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* Urgency Reservation Banner */}
                        {items.length > 0 && earliestExpiry && (
                            <div className="shrink-0 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-b border-orange-200/80 px-5 py-3 flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                                    <Clock className="w-4 h-4 text-orange-600" />
                                </div>
                                <p className="text-xs sm:text-[13px] font-semibold text-orange-950 leading-snug">
                                    {items.length === 1 ? "A terméket " : "A termékeket "}
                                    <CountdownTimer expiresAt={earliestExpiry} />
                                    {" percig fenntartjuk számodra!"}
                                </p>
                            </div>
                        )}

                        {/* Items */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-4">
                            {items.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                                    <div className="w-16 h-16 rounded-full bg-orange-100/70 flex items-center justify-center">
                                        <ShoppingBag className="w-8 h-8 text-orange-500" />
                                    </div>
                                    <p className="text-gray-500 font-semibold">A kosarad jelenleg üres.</p>
                                    <button
                                        onClick={() => setIsCartOpen(false)}
                                        className="text-orange-600 font-bold hover:underline cursor-pointer"
                                    >
                                        Vásárlás folytatása
                                    </button>
                                </div>
                            ) : (
                                <AnimatePresence initial={false}>
                                    {items.map((item) => (
                                        <motion.div
                                            key={item.id}
                                            layout
                                            initial={{ opacity: 0, y: 16, scale: 0.96 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, x: 40, scale: 0.95 }}
                                            transition={{ type: "spring", stiffness: 320, damping: 24 }}
                                            className="flex gap-4 group relative bg-white p-3.5 rounded-2xl border border-orange-200/70 shadow-[0_4px_16px_-6px_rgba(249,115,22,0.12)] hover:border-orange-300 transition-colors"
                                        >
                                            {/* Image */}
                                            <div className="w-20 h-20 bg-white rounded-xl border border-gray-200 overflow-hidden shrink-0 relative">
                                                <Image
                                                    src={item.image}
                                                    alt={item.name}
                                                    fill
                                                    className="object-cover"
                                                    sizes="80px"
                                                />
                                            </div>

                                            {/* Info */}
                                            <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                                                <div>
                                                    <h3 className="text-gray-900 font-bold text-xs sm:text-sm leading-tight line-clamp-2">
                                                        {item.name}
                                                    </h3>
                                                    {item.sku && (
                                                        <p className="text-[10px] sm:text-xs text-gray-500 mt-1 font-mono">{item.sku}</p>
                                                    )}
                                                </div>
                                                <div className="flex items-end justify-between mt-2.5 gap-2">
                                                    <div className="flex flex-col gap-1.5">
                                                        <div className="flex items-center flex-wrap gap-2">
                                                            <div className="flex items-center bg-gray-100/80 border border-gray-200 rounded-lg overflow-hidden h-8">
                                                                <button
                                                                    onClick={() => updateQuantity(item.id, item.quantityInCart - 1)}
                                                                    className="px-2.5 hover:bg-orange-500/10 text-gray-600 hover:text-orange-600 transition-colors h-full flex items-center justify-center border-r border-gray-200 cursor-pointer"
                                                                >
                                                                    <Minus className="w-3 h-3" />
                                                                </button>
                                                                <div className="px-3 text-xs sm:text-sm font-bold text-gray-900 min-w-[32px] text-center bg-white h-full flex items-center justify-center">
                                                                    {item.quantityInCart}
                                                                </div>
                                                                <button
                                                                    onClick={() => updateQuantity(item.id, item.quantityInCart + 1)}
                                                                    disabled={item.quantityInCart >= item.quantity}
                                                                    className={`px-2.5 h-full flex items-center justify-center border-l border-gray-200 transition-colors ${
                                                                        item.quantityInCart >= item.quantity
                                                                            ? "text-gray-300 cursor-not-allowed bg-gray-50"
                                                                            : "hover:bg-orange-500/10 text-gray-600 hover:text-orange-600 cursor-pointer"
                                                                    }`}
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                            {item.quantityInCart >= item.quantity && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200/80 whitespace-nowrap">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                                                                    {item.quantity === 1 ? "Utolsó darab" : `${item.quantity} db készleten`}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 to-amber-500 font-black text-sm sm:text-base">
                                                            {item.price.toLocaleString("hu-HU")} Ft
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => removeItem(item.id)}
                                                        className="text-gray-400 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-lg cursor-pointer"
                                                        title="Törlés"
                                                    >
                                                        <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            )}
                        </div>

                        {/* Footer */}
                        {items.length > 0 && (
                            <div className="p-5 border-t border-orange-200/70 bg-white shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.08)]">
                                {/* Compact Trust Block */}
                                <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-xl px-3.5 py-2.5 space-y-1.5 mb-4">
                                    <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
                                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>14 napos pénzvisszafizetési garancia</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
                                        <Truck className="w-4 h-4 text-orange-500 shrink-0" />
                                        <span>1–2 munkanapos gyors kiszállítás</span>
                                    </div>
                                </div>

                                <div className="space-y-2.5 mb-5">
                                    <div className="flex items-center justify-between text-sm text-gray-500 font-medium">
                                        <span>Részösszeg</span>
                                        <span>{totalPrice.toLocaleString("hu-HU")} Ft</span>
                                    </div>
                                    <div className="flex items-center justify-between text-gray-900 text-lg font-black">
                                        <span>Összesen</span>
                                        <span>{totalPrice.toLocaleString("hu-HU")} Ft</span>
                                    </div>
                                    <p className="text-[11px] text-gray-500 text-center pt-0.5">
                                        A szállítási költség a következő lépésben kerül kiszámításra.
                                    </p>
                                </div>

                                <Link
                                    href="/checkout"
                                    onClick={() => setIsCartOpen(false)}
                                    className="group w-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 hover:brightness-105 text-white text-center font-black py-4 px-6 rounded-xl transition-all active:scale-[0.98] shadow-[0_8px_24px_-4px_rgba(249,115,22,0.5)] flex items-center justify-center gap-2 uppercase tracking-wider text-sm"
                                >
                                    <span>TOVÁBB A PÉNZTÁRHOZ</span>
                                    <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1" />
                                </Link>
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
