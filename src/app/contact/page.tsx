"use client";

import { Mail, Phone, MapPin, Loader2, CheckCircle2, AlertCircle, ArrowRight, User, Tag } from "lucide-react";
import { useState, Suspense } from "react";
import { sendContactEmail } from "@/app/actions/contact";
import { useSearchParams } from "next/navigation";

function ContactForm() {
    const searchParams = useSearchParams();
    const defaultSubject = searchParams.get("subject") || "";
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    async function handleSubmit(formData: FormData) {
        setIsLoading(true);
        setMessage(null);

        try {
            const res = await sendContactEmail(formData);
            if (res.error) {
                setMessage({ type: "error", text: res.error });
            } else if (res.success) {
                setMessage({ type: "success", text: res.success });
                const form = document.getElementById("contact-form") as HTMLFormElement;
                if (form) form.reset();
            }
        } catch (error) {
            setMessage({ type: "error", text: "Váratlan hiba történt az elküldés során." });
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <form id="contact-form" action={handleSubmit} className="space-y-4">
            {message && (
                <div className={"p-4 rounded-[10px] flex items-center gap-3 " + (message.type === "success" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-red-50 text-red-700 border border-red-200")}>
                    {message.type === "success" ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
                    <p className="text-sm font-bold">{message.text}</p>
                </div>
            )}

            <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm text-gray-800 font-bold ml-0.5">
                    Neved <span className="text-red-500">*</span>
                </label>
                <div className="relative group">
                    <User className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        name="name"
                        type="text"
                        required
                        placeholder="Kovács János"
                        className="w-full bg-white border border-gray-200 rounded-[10px] pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm text-gray-800 font-bold ml-0.5">
                    Email címed <span className="text-red-500">*</span>
                </label>
                <div className="relative group">
                    <Mail className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        name="email"
                        type="email"
                        required
                        placeholder="janos.kovacs@email.com"
                        className="w-full bg-white border border-gray-200 rounded-[10px] pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm text-gray-800 font-bold ml-0.5">
                    Tárgy <span className="text-red-500">*</span>
                </label>
                <div className="relative group">
                    <Tag className="w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        name="subject"
                        type="text"
                        defaultValue={defaultSubject}
                        required
                        placeholder="Alkatrész érdeklődés / cikkszám"
                        className="w-full bg-white border border-gray-200 rounded-[10px] pl-10 pr-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all"
                    />
                </div>
            </div>

            <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm text-gray-800 font-bold ml-0.5">
                    Üzenet <span className="text-red-500">*</span>
                </label>
                <textarea
                    name="message"
                    rows={4}
                    required
                    placeholder="Írd le miben segíthetünk..."
                    className="w-full bg-white border border-gray-200 rounded-[10px] px-4 py-3 text-sm text-gray-900 font-medium placeholder:text-gray-400 focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 transition-all resize-y"
                />
            </div>

            <button
                type="submit"
                disabled={isLoading}
                className="group w-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] hover:brightness-105 text-white font-black py-4 px-6 rounded-[10px] transition-all flex items-center justify-center gap-2 uppercase tracking-wider text-xs sm:text-sm disabled:opacity-70 disabled:cursor-not-allowed shadow-[0_10px_24px_-6px_rgba(255,85,0,0.5)] active:scale-[0.98] cursor-pointer"
            >
                {isLoading ? (
                    <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Küldés folyamatban...</span>
                    </>
                ) : (
                    <>
                        <span>ÜZENET KÜLDÉSE</span>
                        <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                    </>
                )}
            </button>
        </form>
    );
}

export default function ContactPage() {
    return (
        <div className="min-h-screen pt-32 pb-20 px-4 md:px-8 max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-10">
                <div className="flex flex-wrap items-center gap-3.5">
                    <h1 className="text-3xl sm:text-4xl font-black text-gray-900 tracking-tight leading-none">
                        Kapcsolat
                    </h1>
                    <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-[linear-gradient(135deg,#FF6B00,#FF4500)] text-white text-[11px] font-black uppercase tracking-wider shadow-[0_4px_14px_-2px_rgba(255,85,0,0.45)]">
                        ÜGYFÉLSZOLGÁLAT
                    </span>
                </div>
                <p className="text-gray-600 text-sm sm:text-base font-medium mt-3 max-w-2xl">
                    Kérdésed van egy alkatrésszel kapcsolatban? Keress minket bizalommal!
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Column: Contact Info Cards */}
                <div className="lg:col-span-5 space-y-4">
                    <a
                        href="tel:+36706121277"
                        className="group bg-white/95 backdrop-blur-sm border border-orange-200/60 hover:border-orange-300 p-5 sm:p-6 rounded-2xl flex items-center justify-between gap-4 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)] hover:shadow-[0_12px_32px_-8px_rgba(249,115,22,0.18)] transition-all"
                    >
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-200/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Phone className="w-5 h-5 text-[#FF5500]" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-gray-500 font-semibold text-xs uppercase tracking-wider">Hívj minket</p>
                                <p className="text-gray-900 font-black text-base sm:text-lg mt-0.5">+36 70 612 1277</p>
                                <p className="text-gray-500 text-xs font-medium mt-0.5">H–P: 8:00–17:00</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-300 group-hover:text-[#FF5500] group-hover:translate-x-1 transition-all shrink-0" />
                    </a>

                    <a
                        href="mailto:bontoaruhaz@gmail.com"
                        className="group bg-white/95 backdrop-blur-sm border border-orange-200/60 hover:border-orange-300 p-5 sm:p-6 rounded-2xl flex items-center justify-between gap-4 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)] hover:shadow-[0_12px_32px_-8px_rgba(249,115,22,0.18)] transition-all"
                    >
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-200/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Mail className="w-5 h-5 text-[#FF5500]" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-gray-500 font-semibold text-xs uppercase tracking-wider">Írj nekünk</p>
                                <p className="text-gray-900 font-black text-base sm:text-lg mt-0.5 break-all">bontoaruhaz@gmail.com</p>
                                <p className="text-gray-500 text-xs font-medium mt-0.5">Gyors válaszidő</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-300 group-hover:text-[#FF5500] group-hover:translate-x-1 transition-all shrink-0" />
                    </a>

                    <a
                        href="https://maps.google.com/?q=8111+Seregélyes-Jánosmajor"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group bg-white/95 backdrop-blur-sm border border-orange-200/60 hover:border-orange-300 p-5 sm:p-6 rounded-2xl flex items-center justify-between gap-4 shadow-[0_8px_30px_-10px_rgba(249,115,22,0.10)] hover:shadow-[0_12px_32px_-8px_rgba(249,115,22,0.18)] transition-all"
                    >
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-200/70 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <MapPin className="w-5 h-5 text-[#FF5500]" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-gray-500 font-semibold text-xs uppercase tracking-wider">Központ</p>
                                <p className="text-gray-900 font-black text-base sm:text-lg mt-0.5">8111 Seregélyes-Jánosmajor</p>
                                <p className="text-gray-500 text-xs font-medium mt-0.5">Személyes átvétel egyeztetéssel</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-300 group-hover:text-[#FF5500] group-hover:translate-x-1 transition-all shrink-0" />
                    </a>
                </div>

                {/* Right Column: Message Form Card */}
                <div className="lg:col-span-7 bg-white/95 backdrop-blur-sm border border-orange-200/60 rounded-2xl shadow-[0_16px_44px_-12px_rgba(249,115,22,0.16)] overflow-hidden">
                    {/* Top Thin Orange Gradient Strip */}
                    <div className="h-1.5 w-full bg-gradient-to-r from-[#FF6B00] via-[#FF5500] to-amber-400" />
                    <div className="p-6 sm:p-8">
                        <Suspense
                            fallback={
                                <div className="p-8 text-center text-gray-600 font-bold flex items-center justify-center gap-2">
                                    <Loader2 className="w-5 h-5 animate-spin text-[#FF5500]" /> Űrlap betöltése...
                                </div>
                            }
                        >
                            <ContactForm />
                        </Suspense>
                    </div>
                </div>
            </div>
        </div>
    );
}
