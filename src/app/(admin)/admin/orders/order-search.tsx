"use client";

import { Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useTransition } from "react";

export function OrderSearch() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const [query, setQuery] = useState(searchParams.get("q")?.toString() || "");

    useEffect(() => {
        const timer = setTimeout(() => {
            const currentParams = new URLSearchParams(searchParams.toString());
            const newParams = new URLSearchParams(searchParams.toString());

            if (query) {
                newParams.set("q", query);
            } else {
                newParams.delete("q");
            }

            // Always reset to page 1 when searching
            if (newParams.toString() !== currentParams.toString()) {
                newParams.set("page", "1");
                startTransition(() => {
                    router.replace(`/admin/orders?${newParams.toString()}`, { scroll: false });
                });
            }
        }, 400);

        return () => clearTimeout(timer);
    }, [query, router, searchParams]);

    return (
        <div className="relative w-full xl:w-[270px]">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                <Search className={`w-4 h-4 ${query ? "text-[#FF5500]" : "text-gray-400"}`} />
            </div>
            <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Név, e-mail vagy rendelési szám..."
                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-9 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#FF5500]/15 focus:border-[#FF5500] text-xs sm:text-sm text-gray-900 placeholder-gray-400 font-medium transition-all"
            />
            {query && (
                <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition-all cursor-pointer"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            )}
            {isPending && (
                <div className="absolute right-9 top-1/2 -translate-y-1/2">
                    <div className="w-3 h-3 border-2 border-[#FF5500] border-t-transparent rounded-full animate-spin" />
                </div>
            )}
        </div>
    );
}
