"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Check, X } from "lucide-react";

interface DropdownOption {
    value: string;
    label: string;
    dot?: string;
}

const STATUS_OPTS: DropdownOption[] = [
    { value: "", label: "Mind" },
    { value: "PENDING", label: "Jóváhagyásra vár", dot: "bg-amber-500" },
    { value: "ORDERED_FROM_SUPPLIER", label: "Iharos & Goller", dot: "bg-fuchsia-500" },
    { value: "PROCESSING", label: "Csomagolás alatt", dot: "bg-blue-500" },
    { value: "READY_FOR_PICKUP", label: "Átvehető", dot: "bg-orange-500" },
    { value: "SHIPPED", label: "Szállítva", dot: "bg-indigo-500" },
    { value: "DELIVERED", label: "Kézbesítve", dot: "bg-emerald-500" },
    { value: "CANCELLED", label: "Törölve", dot: "bg-red-500" },
];

const SHIPPING_OPTS: DropdownOption[] = [
    { value: "", label: "Minden" },
    { value: "DELIVERY", label: "Futár (Pannon XP)", dot: "bg-blue-500" },
    { value: "PICKUP", label: "Személyes átvétel", dot: "bg-amber-500" },
];

const PAYMENT_OPTS: DropdownOption[] = [
    { value: "", label: "Összes" },
    { value: "PAID", label: "Fizetve", dot: "bg-emerald-500" },
    { value: "PENDING", label: "Fizetésre vár", dot: "bg-rose-500" },
];

const DATE_OPTS: DropdownOption[] = [
    { value: "", label: "Összes dátum" },
    { value: "today", label: "Ma" },
    { value: "week", label: "Ezen a héten" },
    { value: "month", label: "Ebben a hónapban" },
];

function FilterDropdown({
    prefix,
    options,
    value,
    onChange,
}: {
    prefix: string;
    options: DropdownOption[];
    value: string;
    onChange: (val: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function onOutside(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener("mousedown", onOutside);
        return () => document.removeEventListener("mousedown", onOutside);
    }, []);

    const activeOpt = options.find((o) => o.value === value) || options[0];

    return (
        <div ref={ref} className="relative flex-1 min-w-[165px]">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className={`w-full flex items-center justify-between gap-2 bg-white border rounded-full px-4 py-2.5 text-xs sm:text-[13px] font-bold transition-all cursor-pointer ${
                    open
                        ? "border-[#FF5500] ring-2 ring-[#FF5500]/15 text-gray-900"
                        : value
                            ? "border-orange-300 bg-orange-50/40 text-gray-900"
                            : "border-gray-200 hover:border-gray-300 text-gray-700"
                }`}
            >
                <span className="truncate flex items-center gap-1.5">
                    <span className="text-gray-400 font-semibold">{prefix}:</span>
                    {activeOpt.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${activeOpt.dot}`} />}
                    <span className="text-gray-900 truncate">{activeOpt.label}</span>
                </span>
                <ChevronDown
                    className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                        open ? "rotate-180 text-[#FF5500]" : ""
                    }`}
                />
            </button>

            {open && (
                <div className="absolute left-0 right-0 mt-2 bg-white border border-orange-200/80 rounded-2xl shadow-[0_16px_40px_-10px_rgba(15,23,42,0.18)] p-1.5 z-50 min-w-[200px]">
                    {options.map((opt) => {
                        const isActive = opt.value === value;
                        return (
                            <button
                                key={opt.value || "all"}
                                type="button"
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-colors cursor-pointer ${
                                    isActive ? "bg-orange-50 text-[#FF5500]" : "text-gray-700 hover:bg-gray-50"
                                }`}
                            >
                                <span className="flex items-center gap-2 truncate">
                                    {opt.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dot}`} />}
                                    <span className="truncate">{opt.label}</span>
                                </span>
                                {isActive && <Check className="w-4 h-4 text-[#FF5500] shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function OrdersFilters() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [, startTransition] = useTransition();

    const status = searchParams.get("status") || "";
    const shipping = searchParams.get("shipping") || "";
    const payment = searchParams.get("payment") || "";
    const date = searchParams.get("date") || "";
    const todo = searchParams.get("todo") || "";
    const q = searchParams.get("q") || "";

    const updateParam = (key: string, val: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (key === "status") {
            params.delete("todo");
        }
        if (val) {
            params.set(key, val);
        } else {
            params.delete(key);
        }
        params.delete("page");
        const qs = params.toString();
        startTransition(() => {
            router.replace(qs ? `/admin/orders?${qs}` : "/admin/orders", { scroll: false });
        });
    };

    const hasActiveFilters = Boolean(status || shipping || payment || date || todo || q);

    const clearAll = () => {
        startTransition(() => {
            router.replace("/admin/orders", { scroll: false });
        });
    };

    return (
        <div className="relative z-30 bg-white/90 backdrop-blur-md border border-white rounded-2xl p-3.5 sm:p-4 shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-1 lg:items-center gap-2.5">
                <FilterDropdown
                    prefix="Állapot"
                    options={STATUS_OPTS}
                    value={status}
                    onChange={(v) => updateParam("status", v)}
                />
                <FilterDropdown
                    prefix="Szállítás"
                    options={SHIPPING_OPTS}
                    value={shipping}
                    onChange={(v) => updateParam("shipping", v)}
                />
                <FilterDropdown
                    prefix="Fizetés"
                    options={PAYMENT_OPTS}
                    value={payment}
                    onChange={(v) => updateParam("payment", v)}
                />
                <FilterDropdown
                    prefix="Dátum"
                    options={DATE_OPTS}
                    value={date}
                    onChange={(v) => updateParam("date", v)}
                />
            </div>

            <button
                type="button"
                onClick={clearAll}
                disabled={!hasActiveFilters}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                    hasActiveFilters
                        ? "text-gray-700 hover:text-[#FF5500] cursor-pointer"
                        : "text-gray-400 cursor-default"
                }`}
            >
                <span>Szűrők törlése</span>
                <X className="w-3.5 h-3.5" />
            </button>
        </div>
    );
}
