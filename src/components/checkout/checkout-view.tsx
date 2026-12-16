"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CreditCard, Truck, ShieldCheck, Mail, MapPin, User, Phone, Building2, Home, Minus, Plus, ShoppingBag, ShoppingCart, Loader2, AlertCircle, Lock, Check } from "lucide-react";
import { useCart } from "@/context/cart-context";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements } from "@stripe/react-stripe-js";
import { PaymentForm } from "./payment-form";
import { createPaymentIntent, updatePaymentIntent } from "@/app/actions/payment";
import { calculateShippingPriceForItems, ShippingCalculationResult } from "@/lib/shipping/pxp-rates";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "");

// Feature toggle for corporate invoice - Set to true to show the option again
const SHOW_CORPORATE_INVOICE = false;

export default function CheckoutView() {
    const { items, totalPrice, totalItems, updateQuantity } = useCart();
    const router = useRouter();

    // Basic form state
    const [formData, setFormData] = useState({
        email: "",
        firstName: "",
        lastName: "",
        address: "",
        city: "",
        postalCode: "",
        phone: "",
        companyName: "",
        taxNumber: "",
        billingPostalCode: "",
        billingCity: "",
        billingAddress: ""
    });

    const [isCompany, setIsCompany] = useState(false);
    const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
    const [shippingMethod, setShippingMethod] = useState<'delivery' | 'pickup'>('delivery');
    const [paymentMethod, setPaymentMethod] = useState<'card' | 'cod'>('card');
    const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
    const [clientSecret, setClientSecret] = useState<string | null>(null);
    const [mounted, setMounted] = useState(false);

    const [shippingData, setShippingData] = useState<ShippingCalculationResult>({ finalCost: 0, originalTotal: 0, savings: 0, totalQuantity: 0 });

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (items.length > 0) {
            setShippingData(calculateShippingPriceForItems(items));
        } else {
            setShippingData({ finalCost: 0, originalTotal: 0, savings: 0, totalQuantity: 0 });
        }
    }, [items]);

    const shippingCost = shippingData.finalCost;
    const grandTotal = totalPrice + (shippingMethod === 'delivery' ? shippingCost : 0);
    const hasExternalB2B = items.some((it: any) => (it.condition || "").toString().toLowerCase() === "új" || (it.condition || "").toString().toUpperCase() === "NEW");

    const validateTaxNumber = (tax: string) => /^\d{8}-\d{1}-\d{2}$/.test(tax);

    // Form validity check (computed every render)
    const isCurrentlyValid = !!(
        formData.lastName && 
        formData.firstName && 
        formData.email && 
        formData.phone && 
        formData.postalCode && 
        formData.city && 
        formData.address &&
        (!isCompany || (formData.companyName && formData.taxNumber && validateTaxNumber(formData.taxNumber))) &&
        (billingSameAsShipping || (formData.billingPostalCode && formData.billingCity && formData.billingAddress))
    );

    const [lastIntentAmount, setLastIntentAmount] = useState(0);
    const [isFetchingSecret, setIsFetchingSecret] = useState(false);
    const [paymentIntentError, setPaymentIntentError] = useState<string | null>(null);
    const syncInFlight = useRef(false);

    // Automatically switch to COD if Pickup is selected
    useEffect(() => {
        if (shippingMethod === 'pickup') {
            setPaymentMethod('cod');
        }
    }, [shippingMethod]);

    // Fetch or Update PaymentIntent when the form becomes valid OR when the total changes
    useEffect(() => {
        // Stripe is only for delivery
        const shouldSync = shippingMethod === 'delivery' && isCurrentlyValid && grandTotal > 0 && paymentMethod === 'card';
        
        if (shouldSync && !isFetchingSecret && !syncInFlight.current) {
            // If we have an ID AND amount is the same, do nothing
            if (paymentIntentId && Math.abs(grandTotal - lastIntentAmount) < 1) return;

            const syncSecret = async () => {
                if (syncInFlight.current) return;
                syncInFlight.current = true;
                
                setIsFetchingSecret(true);
                setPaymentIntentError(null);
                try {
                    console.log(paymentIntentId ? "UPDATING" : "FETCHING", "PAYMENT INTENT for amount:", grandTotal);
                    
                    const res = paymentIntentId 
                        ? await updatePaymentIntent(paymentIntentId, grandTotal)
                        : await createPaymentIntent(grandTotal);

                    if (res.error) throw new Error(res.error);
                    
                    if (res.clientSecret) {
                        setClientSecret(res.clientSecret);
                        setPaymentIntentId(res.paymentIntentId || null);
                        setLastIntentAmount(grandTotal);
                    }
                } catch (err: any) {
                    console.error("Failed to sync client secret:", err);
                    setPaymentIntentError(err.message || "Hiba történt a fizetés előkészítésekor.");
                } finally {
                    setIsFetchingSecret(false);
                    syncInFlight.current = false;
                }
            };
            
            const timer = setTimeout(syncSecret, 800); 
            return () => {
                clearTimeout(timer);
                // We DON'T reset syncInFlight here because the async task might still be running
            };
        }
    }, [isCurrentlyValid, grandTotal, paymentMethod, paymentIntentId, lastIntentAmount, isFetchingSecret, shippingMethod]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const focusFirstMissingField = () => {
        const requiredFields: Array<keyof typeof formData> = [
            "lastName",
            "firstName",
            "email",
            "phone",
            "postalCode",
            "city",
            "address",
        ];
        for (const field of requiredFields) {
            if (!formData[field]) {
                const el = document.querySelector<HTMLInputElement>(`input[name="${field}"]`);
                if (el) {
                    el.scrollIntoView({ behavior: "smooth", block: "center" });
                    el.focus();
                }
                return;
            }
        }
    };

    const isPaymentStepActive = paymentMethod === 'card' && !!clientSecret;

    if (!mounted) {
        return (
            <div className="min-h-screen pt-32 pb-20 flex flex-col items-center justify-center text-center px-4">
                <Loader2 className="w-12 h-12 text-[var(--color-primary)] animate-spin mb-4" />
                <p className="text-gray-400 font-bold uppercase tracking-widest text-xs animate-pulse">Pénztár töltése...</p>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="min-h-screen pt-32 pb-20 flex flex-col items-center justify-center px-4">
                <div className="w-full max-w-[480px] bg-white/95 backdrop-blur-sm rounded-[16px] border border-orange-200/60 shadow-[0_16px_44px_-12px_rgba(249,115,22,0.16)] overflow-hidden text-center">
                    {/* Top Thin Orange Gradient Strip */}
                    <div className="h-1.5 w-full bg-gradient-to-r from-[#FF6B00] via-[#FF5500] to-amber-400" />

                    <div className="px-8 py-10 sm:px-10 sm:py-12 flex flex-col items-center">
                        {/* Orange Gradient Circle with White Shopping Cart Icon */}
                        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#FF6B00] via-[#FF5500] to-amber-400 shadow-[0_10px_24px_-6px_rgba(255,85,0,0.45)] flex items-center justify-center mb-6">
                            <ShoppingCart className="w-9 h-9 text-white stroke-[2.2]" />
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mb-3">
                            A kosarad üres
                        </h1>
                        <p className="text-gray-500 text-sm sm:text-base font-medium mb-8 max-w-sm leading-relaxed">
                            Nincs még termék a kosaradban. Nézz körbe kínálatunkban!
                        </p>

                        <Link
                            href="/#markak"
                            className="group inline-flex items-center justify-center gap-2 bg-[linear-gradient(135deg,#FF6B00,#FF4500)] hover:brightness-105 text-white font-bold text-sm sm:text-base py-3.5 px-7 rounded-full shadow-[0_10px_24px_-6px_rgba(255,85,0,0.45)] transition-all active:scale-[0.98]"
                        >
                            <span>Böngészés autómárka alapján</span>
                            <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen pt-28 sm:pt-32 pb-20 px-4 md:px-8 relative z-0">
            <div className="max-w-7xl mx-auto">

                {/* Header + 3-Step Progress Indicator */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div className="flex items-center gap-5">
                        <button
                            type="button"
                            onClick={() => router.back()}
                            className="flex items-center gap-1.5 text-gray-600 hover:text-gray-950 transition-colors text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                            <ArrowLeft className="w-4 h-4 stroke-[2.5]" /> Vissza
                        </button>
                        <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">Pénztár</h1>
                    </div>

                    {/* 3-Step Progress Bar */}
                    <div className="flex items-center flex-wrap gap-2 sm:gap-3 text-xs sm:text-[13px]">
                        {/* Step 1: Kosár (Completed) */}
                        <div className="flex items-center gap-1.5 text-emerald-600 font-bold">
                            <span>1. Kosár</span>
                            <Check className="w-4 h-4 stroke-[2.75]" />
                        </div>

                        <div className="w-6 sm:w-10 h-px bg-gray-300" />

                        {/* Step 2: Adatok & Szállítás */}
                        {isPaymentStepActive ? (
                            <div className="flex items-center gap-1.5 text-emerald-600 font-bold">
                                <span>2. Adatok &amp; Szállítás</span>
                                <Check className="w-4 h-4 stroke-[2.75]" />
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 bg-[#FF5500] bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white font-bold px-3.5 py-1.5 rounded-full shadow-[0_4px_14px_-2px_rgba(255,85,0,0.45)]">
                                <span>2. Adatok &amp; Szállítás</span>
                                <span className="w-3.5 h-3.5 rounded-full border-2 border-white/80 flex items-center justify-center">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                </span>
                            </div>
                        )}

                        <div className="w-6 sm:w-10 h-px bg-gray-300" />

                        {/* Step 3: Fizetés */}
                        {isPaymentStepActive ? (
                            <div className="flex items-center gap-2 bg-[#FF5500] bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white font-bold px-3.5 py-1.5 rounded-full shadow-[0_4px_14px_-2px_rgba(255,85,0,0.45)]">
                                <span>3. Fizetés</span>
                                <span className="w-3.5 h-3.5 rounded-full border-2 border-white/80 flex items-center justify-center">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                </span>
                            </div>
                        ) : (
                            <div className="text-gray-400 font-semibold">
                                3. Fizetés
                            </div>
                        )}
                    </div>

                    <div className="hidden lg:block w-16" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

                    {/* LEFT COLUMN: Forms */}
                    <div className="lg:col-span-7 space-y-6">

                        {/* 1. Contact Info */}
                        <section className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)]">
                            <h2 className="text-lg font-extrabold text-gray-900 mb-5 flex items-center gap-2.5">
                                <User className="w-5 h-5 text-[#FF5500]" />
                                1. Kapcsolattartás
                            </h2>
                            <div className="space-y-4">
                                <div className="flex flex-col md:flex-row gap-4">
                                    <div className="flex-1 space-y-1.5">
                                        <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                            Vezetéknév <span className="text-red-500">*</span>
                                        </label>
                                        <div className="relative group">
                                            <User className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="text" name="lastName" value={formData.lastName}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                                placeholder="Kovács"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex-1 space-y-1.5">
                                        <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                            Keresztnév <span className="text-red-500">*</span>
                                        </label>
                                        <div className="relative group">
                                            <User className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="text" name="firstName" value={formData.firstName}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                                placeholder="János"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                        Email cím <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <Mail className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="email" name="email" value={formData.email}
                                            onChange={handleChange}
                                            required
                                            className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                            placeholder="janos.kovacs@email.com"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                        Telefonszám <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <Phone className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="tel" name="phone" value={formData.phone}
                                            onChange={handleChange}
                                            required
                                            className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                            placeholder="+36 70 612 1277"
                                        />
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* 2. Shipping Info */}
                        <section className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)]">
                            <h2 className="text-lg font-extrabold text-gray-900 mb-5 flex items-center gap-2.5">
                                <Truck className="w-5 h-5 text-[#FF5500]" />
                                2. Szállítási adatok
                            </h2>
                            <div className="space-y-4">
                                <div className="flex flex-col md:flex-row gap-4">
                                    <div className="w-full md:w-1/3 space-y-1.5">
                                        <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                            Irányítószám <span className="text-red-500">*</span>
                                        </label>
                                        <div className="relative group">
                                            <MapPin className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="text" name="postalCode" value={formData.postalCode}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                                placeholder="1052"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex-1 space-y-1.5">
                                        <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                            Város <span className="text-red-500">*</span>
                                        </label>
                                        <div className="relative group">
                                            <Building2 className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="text" name="city" value={formData.city}
                                                onChange={handleChange}
                                                required
                                                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                                placeholder="Budapest"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs sm:text-sm font-bold text-gray-800 ml-0.5 block">
                                        Utca, házszám <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <Home className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text" name="address" value={formData.address}
                                            onChange={handleChange}
                                            required
                                            className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                                            placeholder="Petőfi Sándor utca 12."
                                        />
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* 3. Shipping Method */}
                        <section className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)]">
                            <h2 className="text-lg font-extrabold text-gray-900 mb-5 flex items-center gap-2.5">
                                <Truck className="w-5 h-5 text-[#FF5500]" />
                                3. Szállítási mód
                            </h2>
                            <div className="space-y-4">
                                {hasExternalB2B && (
                                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold flex items-start gap-2.5">
                                        <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                                        <span>
                                            A kosár külső raktáras új alkatrészt is tartalmaz, ezért a rendelés várható kiszállítási / átvételi ideje <strong>2–4 munkanap</strong>.
                                        </span>
                                    </div>
                                )}
                                <div
                                    onClick={() => setShippingMethod('delivery')}
                                    className={`relative border-2 rounded-xl p-4 flex items-center justify-between gap-4 cursor-pointer transition-all ${shippingMethod === 'delivery' ? "bg-orange-500/10 border-[var(--color-primary)] shadow-[0_0_20px_-5px_rgba(219,81,60,0.3)]" : "bg-white dark:bg-zinc-900 border-gray-300 hover:border-gray-400"}`}
                                >
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${shippingMethod === 'delivery' ? "border-[var(--color-primary)]" : "border-gray-400"}`}>
                                            {shippingMethod === 'delivery' && <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-gray-900 font-bold text-sm">Pannon XP Futárszolgálat</h4>
                                            <p className="text-gray-600 font-medium text-[11px] leading-snug">
                                                {hasExternalB2B ? "Kiszállítás 2-4 munkanap alatt (külső raktáras tétel miatt)" : "Kiszállítás 1-3 munkanap alatt"}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-gray-900 font-bold text-sm leading-none">
                                            {shippingCost > 0 ? `${shippingCost.toLocaleString('hu-HU')} Ft` : "Még nem elérhető"}
                                        </div>
                                        {shippingMethod === 'delivery' && shippingData.savings > 0 && (
                                            <div className="text-[10px] text-emerald-600 font-extrabold mt-1 leading-none">
                                                -{shippingData.savings.toLocaleString('hu-HU')} Ft
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div
                                    onClick={() => setShippingMethod('pickup')}
                                    className={`relative border-2 rounded-xl p-4 flex items-center justify-between gap-4 cursor-pointer transition-all ${shippingMethod === 'pickup' ? "bg-orange-500/10 border-[var(--color-primary)] shadow-[0_0_20px_-5px_rgba(219,81,60,0.3)]" : "bg-white dark:bg-zinc-900 border-gray-300 hover:border-gray-400"}`}
                                >
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${shippingMethod === 'pickup' ? "border-[var(--color-primary)]" : "border-gray-400"}`}>
                                            {shippingMethod === 'pickup' && <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-gray-900 font-bold text-sm">Személyes átvétel</h4>
                                            <p className="text-gray-600 font-medium text-[11px] leading-snug">8111 Seregélyes-Jánosmajor</p>
                                        </div>
                                    </div>
                                    <span className="text-[var(--color-primary)] font-extrabold text-sm shrink-0">Ingyenes</span>
                                </div>
                            </div>
                        </section>

                        {/* 4. Payment Method */}
                        <section className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)]">
                            <h2 className="text-lg font-extrabold text-gray-900 mb-5 flex items-center gap-2.5">
                                <CreditCard className="w-5 h-5 text-[#FF5500]" />
                                4. Fizetési mód
                            </h2>
                            <div className="space-y-4">
                                <div
                                    onClick={() => {
                                        if (shippingMethod !== 'pickup') {
                                            setPaymentMethod('card');
                                        }
                                    }}
                                    className={`relative border-2 rounded-xl p-4 flex items-center justify-between transition-all ${
                                        shippingMethod === 'pickup' 
                                        ? "bg-gray-100/50 border-gray-200 opacity-50 cursor-not-allowed" 
                                        : (paymentMethod === 'card' 
                                            ? "bg-orange-500/10 border-[var(--color-primary)] shadow-[0_0_20px_-5px_rgba(219,81,60,0.3)] cursor-pointer" 
                                            : "bg-white dark:bg-zinc-900 border-gray-300 hover:border-gray-400 cursor-pointer")
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${paymentMethod === 'card' ? "border-[var(--color-primary)]" : "border-gray-400"}`}>
                                            {paymentMethod === 'card' && <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />}
                                        </div>
                                        <div>
                                            <h4 className="text-gray-900 font-bold text-sm">Bankkártyás fizetés (Stripe)</h4>
                                            <p className="text-gray-600 font-medium text-xs">
                                                {shippingMethod === 'pickup' ? "Személyes átvételkor nem elérhető" : "Biztonságos online fizetés"}
                                            </p>
                                        </div>
                                    </div>
                                    <CreditCard className="w-5 h-5 text-gray-500" />
                                </div>

                                <div
                                    onClick={() => setPaymentMethod('cod')}
                                    className={`relative border-2 rounded-xl p-4 flex items-center justify-between cursor-pointer transition-all ${paymentMethod === 'cod' ? "bg-orange-500/10 border-[var(--color-primary)] shadow-[0_0_20px_-5px_rgba(219,81,60,0.3)]" : "bg-white dark:bg-zinc-900 border-gray-300 hover:border-gray-400"}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${paymentMethod === 'cod' ? "border-[var(--color-primary)]" : "border-gray-400"}`}>
                                            {paymentMethod === 'cod' && <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />}
                                        </div>
                                        <div>
                                            <h4 className="text-gray-900 font-bold text-sm">
                                                {shippingMethod === 'pickup' ? "Helyszíni fizetés" : "Utánvét"}
                                            </h4>
                                            <p className="text-gray-600 font-medium text-xs">
                                                {shippingMethod === 'pickup' 
                                                    ? "Fizetés az átvételi ponton (készpénz vagy kártya)" 
                                                    : "Fizetés a futárnál (készpénz vagy kártya)"}
                                            </p>
                                        </div>
                                    </div>
                                    {shippingMethod === 'pickup' ? <ShoppingBag className="w-5 h-5 text-gray-500" /> : <Truck className="w-5 h-5 text-gray-500" />}
                                </div>
                            </div>
                        </section>

                        {/* 5. Billing Info */}
                        <section className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)]">
                            <h2 className="text-lg font-extrabold text-gray-900 mb-5 flex items-center gap-2.5">
                                <ShieldCheck className="w-5 h-5 text-[#FF5500]" />
                                5. Számlázási adatok
                            </h2>

                            <div className="space-y-6">
                                {SHOW_CORPORATE_INVOICE && (
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="checkbox" id="isCompany" checked={isCompany}
                                            onChange={(e) => setIsCompany(e.target.checked)}
                                            className="w-5 h-5 rounded border-gray-400 bg-white text-[var(--color-primary)]" />
                                        <label htmlFor="isCompany" className="text-gray-900 font-bold text-sm cursor-pointer select-none">
                                            Céges számlát kérek
                                        </label>
                                    </div>
                                )}

                                {isCompany && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pl-8 border-l-2 border-[var(--color-primary)]/40 animate-in fade-in slide-in-from-top-2">
                                        <div className="space-y-2">
                                            <label className="text-sm font-bold text-gray-800 ml-1 mb-1 block">Cégnév</label>
                                            <input
                                                type="text" name="companyName" value={formData.companyName}
                                                onChange={handleChange}
                                                className="w-full bg-white dark:bg-zinc-900 border-2 border-gray-300 rounded-lg px-4 py-3 text-gray-900 font-medium focus:outline-none focus:border-[var(--color-primary)]" placeholder="Minta Kft." />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-sm font-bold text-gray-800 ml-1 mb-1 block">Adószám</label>
                                            <input
                                                type="text" name="taxNumber" value={formData.taxNumber}
                                                onChange={handleChange}
                                                className={`w-full bg-white dark:bg-zinc-900 border-2 rounded-lg px-4 py-3 text-gray-900 font-medium focus:outline-none transition-colors ${formData.taxNumber && !validateTaxNumber(formData.taxNumber) ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-[var(--color-primary)]'}`} placeholder="12345678-2-42" />
                                            {formData.taxNumber && !validateTaxNumber(formData.taxNumber) && (
                                                <p className="text-[10px] text-red-600 font-bold mt-1 ml-1 animate-in fade-in slide-in-from-top-1">Helytelen formátum! (Példa: 12345678-2-42)</p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="flex items-center gap-3">
                                    <input
                                        type="checkbox" id="billingSameAsShipping" checked={billingSameAsShipping}
                                        onChange={(e) => setBillingSameAsShipping(e.target.checked)}
                                        className="w-5 h-5 rounded border-gray-400 bg-white text-[var(--color-primary)]" />
                                    <label htmlFor="billingSameAsShipping" className="text-gray-900 font-bold text-sm cursor-pointer select-none">
                                        A számlázási cím megegyezik a szállítási címmel
                                    </label>
                                </div>

                                {!billingSameAsShipping && (
                                    <div className="space-y-4 pl-8 border-l-2 border-gray-300 animate-in fade-in slide-in-from-top-2">
                                        <div className="flex flex-col md:flex-row gap-4">
                                            <div className="w-full md:w-1/3 space-y-2">
                                                <label className="text-sm font-bold text-gray-800 ml-1 mb-1 block">Irányítószám</label>
                                                <input
                                                    type="text" name="billingPostalCode" value={formData.billingPostalCode}
                                                    onChange={handleChange}
                                                    className="w-full bg-white dark:bg-zinc-900 border-2 border-gray-300 rounded-lg px-4 py-3 text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[var(--color-primary)]" placeholder="1052" />
                                            </div>
                                            <div className="flex-1 space-y-2">
                                                <label className="text-sm font-bold text-gray-800 ml-1 mb-1 block">Város</label>
                                                <input
                                                    type="text" name="billingCity" value={formData.billingCity}
                                                    onChange={handleChange}
                                                    className="w-full bg-white dark:bg-zinc-900 border-2 border-gray-300 rounded-lg px-4 py-3 text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[var(--color-primary)]" placeholder="Budapest" />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-sm font-bold text-gray-800 ml-1 mb-1 block">Utca, házszám</label>
                                            <input
                                                type="text" name="billingAddress" value={formData.billingAddress}
                                                onChange={handleChange}
                                                className="w-full bg-white dark:bg-zinc-900 border-2 border-gray-300 rounded-lg px-4 py-3 text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[var(--color-primary)]" placeholder="Petőfi Sándor utca 12." />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                    </div>

                    {/* RIGHT COLUMN: Order Summary (Stripe Form) */}
                    <div className="lg:col-span-5">
                        <div className="bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl sticky top-28 shadow-[0_16px_44px_-12px_rgba(249,115,22,0.16)] overflow-hidden">
                            {/* Top Thin Orange Gradient Strip */}
                            <div className="h-1.5 w-full bg-gradient-to-r from-[#FF6B00] via-[#FF5500] to-amber-400" />

                            <div className="p-6 md:p-7">
                                <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 mb-5">Rendelés összesítése</h2>

                                {/* Items List */}
                                <div className="space-y-4 mb-5 max-h-[260px] overflow-y-auto pr-1 custom-scrollbar">
                                    {items.map((item) => (
                                        <div key={item.id} className="flex gap-3.5 py-3 border-b border-gray-100 last:border-0">
                                            <div className="w-14 h-14 bg-white rounded-xl border border-gray-200 overflow-hidden shrink-0 relative">
                                                <Image
                                                    src={item.image}
                                                    alt={item.name}
                                                    fill
                                                    className="object-cover"
                                                    sizes="56px"
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="text-gray-900 text-xs sm:text-[13px] font-bold line-clamp-1">{item.name}</h4>
                                                {item.sku && (
                                                    <p className="text-gray-400 text-[11px] font-mono mt-0.5">{item.sku}</p>
                                                )}

                                                {/* Clean Quantity Badge / Controls */}
                                                <div className="flex items-center gap-2 mt-2">
                                                    {item.quantity > 1 ? (
                                                        <div className="flex items-center bg-gray-50 border border-gray-200 rounded-lg overflow-hidden h-7">
                                                            <button
                                                                type="button"
                                                                onClick={() => updateQuantity(item.id, item.quantityInCart - 1)}
                                                                className="px-2 hover:bg-orange-500/10 text-gray-700 transition-colors h-full flex items-center justify-center border-r border-gray-200 cursor-pointer"
                                                            >
                                                                <Minus className="w-2.5 h-2.5" />
                                                            </button>
                                                            <div className="px-2.5 text-[11px] font-bold text-gray-900 min-w-[38px] text-center">
                                                                {item.quantityInCart} db
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateQuantity(item.id, item.quantityInCart + 1)}
                                                                disabled={item.quantityInCart >= item.quantity}
                                                                className={`px-2 h-full flex items-center justify-center border-l border-gray-200 transition-colors ${
                                                                    item.quantityInCart >= item.quantity
                                                                        ? "text-gray-300 cursor-not-allowed"
                                                                        : "hover:bg-orange-500/10 text-gray-700 cursor-pointer"
                                                                }`}
                                                            >
                                                                <Plus className="w-2.5 h-2.5" />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-orange-50/70 border border-orange-200/70 text-gray-700 text-xs font-bold">
                                                            {item.quantityInCart} db
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right whitespace-nowrap">
                                                <div className="text-gray-900 font-extrabold text-xs sm:text-sm">
                                                    {(item.price * item.quantityInCart).toLocaleString('hu-HU')} Ft
                                                </div>
                                                {item.shippingPrice && shippingMethod === 'delivery' && (
                                                    <div className="text-[11px] text-gray-500 font-medium mt-0.5">
                                                        + {(item.shippingPrice * item.quantityInCart).toLocaleString('hu-HU')} Ft
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Totals */}
                                <div className="space-y-3 pt-4 border-t border-gray-200 mb-6">
                                    <div className="flex items-center justify-between text-gray-500 text-sm font-medium">
                                        <span>Részösszeg</span>
                                        <span className="text-gray-900 font-bold">{totalPrice.toLocaleString('hu-HU')} Ft</span>
                                    </div>
                                    <div className="flex items-center justify-between text-gray-500 text-sm font-medium">
                                        <span>{shippingMethod === 'delivery' ? "Szállítás (Pannon XP)" : "Személyes átvétel"}</span>
                                        <div className="text-right">
                                            <div className="font-bold text-gray-900">
                                                {shippingMethod === 'delivery' ? (shippingCost === 0 ? "Ingyenes" : `${shippingCost.toLocaleString('hu-HU')} Ft`) : "Ingyenes"}
                                            </div>
                                            {shippingMethod === 'delivery' && shippingData.savings > 0 && (
                                                <div className="text-[10px] text-emerald-600 font-extrabold">
                                                    Csomagkedvezmény: -{shippingData.savings.toLocaleString('hu-HU')} Ft
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between text-gray-900 text-xl font-black pt-4 border-t border-gray-200">
                                        <span>Végösszeg</span>
                                        <span className="text-[#FF5500] text-xl sm:text-2xl font-black">
                                            {grandTotal.toLocaleString('hu-HU')} Ft
                                        </span>
                                    </div>
                                </div>

                                {/* Stripe Payment Form / CTA */}
                                {paymentMethod === 'card' ? (
                                    clientSecret ? (
                                        <div className="space-y-6">
                                            <Elements stripe={stripePromise} options={{ clientSecret }}>
                                                <PaymentForm 
                                                    formData={formData} 
                                                    totalAmount={grandTotal} 
                                                    shippingCost={shippingMethod === 'delivery' ? shippingCost : 0}
                                                    shippingMethod={shippingMethod === 'delivery' ? 'PANNON_XP' : 'PICKUP'} 
                                                    isCompany={isCompany}
                                                    billingSameAsShipping={billingSameAsShipping}
                                                    clientSecret={clientSecret}
                                                />
                                            </Elements>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <button
                                                type="button"
                                                onClick={focusFirstMissingField}
                                                disabled={isFetchingSecret}
                                                className="group w-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] hover:brightness-105 text-white font-black py-4 px-5 rounded-xl shadow-[0_10px_24px_-6px_rgba(255,85,0,0.5)] flex items-center justify-center gap-2.5 tracking-wider text-xs sm:text-sm uppercase transition-all active:scale-[0.98] cursor-pointer disabled:opacity-75"
                                            >
                                                {isFetchingSecret ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                        <span>FIZETÉS ELŐKÉSZÍTÉSE...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Lock className="w-4 h-4 shrink-0" />
                                                        <span>FOLYTATÁS A FIZETÉSHEZ</span>
                                                        <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                                                    </>
                                                )}
                                            </button>

                                            {paymentIntentError && (
                                                <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-700 text-xs font-bold animate-in fade-in slide-in-from-top-1">
                                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                                    <span>{paymentIntentError}</span>
                                                </div>
                                            )}

                                            {!isCurrentlyValid && !isFetchingSecret && !paymentIntentError && (
                                                <p className="text-xs text-center text-gray-500 font-medium">
                                                    Kérjük töltsd ki a kötelező mezőket a fizetéshez
                                                </p>
                                            )}
                                        </div>
                                    )
                                ) : (
                                    <div className="space-y-4">
                                        <PaymentForm 
                                            formData={formData} 
                                            totalAmount={grandTotal} 
                                            shippingCost={shippingMethod === 'delivery' ? shippingCost : 0}
                                            shippingMethod={shippingMethod === 'delivery' ? 'PANNON_XP' : 'PICKUP'}
                                            paymentMethodOverride="COD"
                                            isFormValid={isCurrentlyValid}
                                            isCompany={isCompany}
                                            billingSameAsShipping={billingSameAsShipping}
                                        />
                                    </div>
                                )}

                                {/* Trust Badges & Payment Logos */}
                                <div className="mt-7 pt-5 border-t border-gray-100 flex flex-col items-center gap-3">
                                    <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-2">
                                        {/* Stripe */}
                                        <span className="text-[15px] font-black tracking-tight text-[#635BFF] select-none">
                                            stripe
                                        </span>
                                        {/* Visa */}
                                        <span className="text-[14px] font-black italic tracking-tighter text-[#1A1F71] select-none">
                                            VISA
                                        </span>
                                        {/* Mastercard */}
                                        <span className="inline-flex items-center select-none" aria-label="Mastercard">
                                            <span className="w-4 h-4 rounded-full bg-[#EB001B] inline-block" />
                                            <span className="w-4 h-4 rounded-full bg-[#F79E1B] -ml-1.5 opacity-90 inline-block" />
                                        </span>
                                        {/* SSL Secured */}
                                        <span className="flex items-center gap-1 text-gray-600 text-[10px] uppercase tracking-wider font-extrabold">
                                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                            SSL Secured
                                        </span>
                                        {/* E-Fatura */}
                                        <span className="flex items-center gap-1 text-gray-600 text-[10px] uppercase tracking-wider font-extrabold">
                                            <Mail className="w-3.5 h-3.5 text-emerald-600" />
                                            E-Fatura
                                        </span>
                                    </div>
                                    <p className="text-gray-500 text-[11px] font-medium text-center leading-relaxed">
                                        Biztonságos, titkosított fizetés a Stripe rendszerén keresztül &bull; 14 napos garancia
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}
