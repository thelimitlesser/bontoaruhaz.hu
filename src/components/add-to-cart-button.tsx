"use client";

import { useState, useRef } from "react";
import { ShoppingCart, Check, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useCart } from "@/context/cart-context";
import { Product } from "@/lib/mock-data";

interface ActiveReservationWindow {
    quantity: number;
    expiresAt: number;
}

interface AddToCartButtonProps {
    product: Product;
    totalStock?: number;
    activeReservations?: ActiveReservationWindow[];
}

export function AddToCartButton({ product, totalStock, activeReservations }: AddToCartButtonProps) {
    const { addItem, items } = useCart();
    const [status, setStatus] = useState<"idle" | "adding" | "added">("idle");
    const [flyCoords, setFlyCoords] = useState<{ startX: number; startY: number; endX: number; endY: number } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    const cartItem = items.find(i => i.id === product.id);
    const inCartQuantity = cartItem?.quantityInCart || 0;
    // Compute live non-expired reservations client-side so an expired 15-min reservation never locks a product in ISR cache,
    // and add back this visitor's own cart quantity without touching cookies() on the server.
    const maxStock = typeof totalStock === "number" ? totalStock : Math.max(product.quantity, inCartQuantity);
    const remainingFromLiveWindow = typeof totalStock === "number" && Array.isArray(activeReservations)
        ? Math.max(
            0,
            totalStock - activeReservations
                .filter(r => r.expiresAt > Date.now())
                .reduce((acc, r) => acc + r.quantity, 0)
        )
        : Math.max(0, product.quantity);
    const availableForThisUser = Math.min(maxStock, remainingFromLiveWindow + inCartQuantity);
    const isOutOfStock = availableForThisUser <= 0;
    const isFullInCart = availableForThisUser > 0 && inCartQuantity >= availableForThisUser;

    const handleAddToCart = async () => {
        if (status !== "idle") return;
        setStatus("adding");

        const rect = buttonRef.current?.getBoundingClientRect();
        const success = await addItem({ ...product, quantity: availableForThisUser });

        if (success) {
            setStatus("added");

            // Trigger flying product thumbnail animation toward top-right cart icon
            if (rect && typeof window !== "undefined") {
                setFlyCoords({
                    startX: rect.left + rect.width / 2,
                    startY: rect.top + rect.height / 2,
                    endX: window.innerWidth - 96,
                    endY: 36,
                });
                setTimeout(() => setFlyCoords(null), 550);
            }

            setTimeout(() => {
                setStatus("idle");
            }, 1400);
        } else {
            setStatus("idle");
        }
    };

    const isDisabled = isOutOfStock || isFullInCart || status === "adding";
    const isShowingAdded = status === "added";

    const buttonText = isShowingAdded
        ? "KOSÁRBA KERÜLT!"
        : status === "adding"
            ? "FOGLALÁS..."
            : isOutOfStock
                ? ((product as any).inStock === false ? "ELFOGYOTT" : "JELENLEG FOGLALT (MÁS KOSARÁBAN)")
                : isFullInCart
                    ? "MINDEN ELÉRHETŐ PÉLDÁNY A KOSÁRBAN"
                    : "KOSÁRBA TESZEM";

    return (
        <>
            <motion.button
                ref={buttonRef}
                data-testid="add-to-cart-button"
                onClick={handleAddToCart}
                disabled={isDisabled && !isShowingAdded}
                animate={isShowingAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className={`relative overflow-hidden w-full min-h-[4rem] px-4 text-white font-bold rounded-xl flex items-center justify-center gap-3 transition-all active:scale-[0.98] shadow-lg ${
                    isShowingAdded
                        ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.5)] text-lg"
                        : isDisabled
                            ? "bg-gray-500 cursor-not-allowed"
                            : "bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 hover:brightness-105 shadow-[0_8px_24px_-4px_rgba(249,115,22,0.5)] text-lg cursor-pointer"
                }`}
            >
                <AnimatePresence mode="wait" initial={false}>
                    {isShowingAdded ? (
                        <motion.span
                            key="added"
                            initial={{ opacity: 0, y: 10, scale: 0.85 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ type: "spring", stiffness: 420, damping: 22 }}
                            className="flex items-center gap-2.5"
                        >
                            <Check className="w-6 h-6 stroke-[3px] flex-shrink-0" />
                            <span className="text-lg text-center leading-tight uppercase">
                                {buttonText}
                            </span>
                        </motion.span>
                    ) : status === "adding" ? (
                        <motion.span
                            key="adding"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex items-center gap-2.5"
                        >
                            <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" />
                            <span className="text-base text-center leading-tight uppercase">
                                {buttonText}
                            </span>
                        </motion.span>
                    ) : (
                        <motion.span
                            key="idle"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            className="flex items-center gap-3"
                        >
                            <ShoppingCart className="w-5 h-5 flex-shrink-0" />
                            <span className={`${isDisabled ? "text-[13px]" : "text-lg"} text-center leading-tight uppercase`}>
                                {buttonText}
                            </span>
                        </motion.span>
                    )}
                </AnimatePresence>
            </motion.button>

            {/* Flying Product Thumbnail Animation toward Top-Right Cart Icon */}
            <AnimatePresence>
                {flyCoords && (
                    <motion.div
                        initial={{
                            position: "fixed",
                            left: flyCoords.startX - 24,
                            top: flyCoords.startY - 24,
                            width: 48,
                            height: 48,
                            scale: 1,
                            opacity: 1,
                            zIndex: 9999,
                        }}
                        animate={{
                            left: flyCoords.endX - 12,
                            top: flyCoords.endY - 12,
                            scale: 0.35,
                            opacity: 0.15,
                            rotate: 18,
                        }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        className="pointer-events-none rounded-xl overflow-hidden border-2 border-orange-500 shadow-[0_8px_24px_rgba(249,115,22,0.6)] bg-white"
                    >
                        <img
                            src={product.image}
                            alt=""
                            className="w-full h-full object-cover"
                        />
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
