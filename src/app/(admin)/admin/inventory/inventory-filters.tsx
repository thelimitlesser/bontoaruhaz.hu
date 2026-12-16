"use client";

import { SearchableSelect } from "@/components/ui/searchable-select";
import { Search, X, ChevronDown, Check } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useTransition, useRef } from "react";
import { recordSearch } from "@/app/actions/analytics";

const STATUS_OPTIONS = [
    { value: "all", label: "Összes", dot: "bg-gray-400" },
    { value: "in_stock", label: "Készleten", dot: "bg-emerald-500" },
    { value: "out_of_stock", label: "Elfogyott", dot: "bg-red-500" },
    { value: "reserved", label: "Foglalt", dot: "bg-amber-500" },
] as const;

export function InventoryFilters({
    makes,
    models,
    partItems,
}: {
    makes: { value: string; label: string }[];
    models: { value: string; label: string; group?: string }[];
    partItems: { value: string; label: string }[];
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [, startTransition] = useTransition();

    const [query, setQuery] = useState(searchParams.get("q")?.toString() || "");
    const [selectedMake, setSelectedMake] = useState(searchParams.get("make")?.toString() || "");
    const [selectedModel, setSelectedModel] = useState(searchParams.get("model")?.toString() || "");
    const [selectedPartItem, setSelectedPartItem] = useState(searchParams.get("partItem")?.toString() || "");
    const [selectedStatus, setSelectedStatus] = useState(searchParams.get("status")?.toString() || "all");
    const [isStatusOpen, setIsStatusOpen] = useState(false);

    const statusRef = useRef<HTMLDivElement>(null);
    const hasMissingFilter = searchParams.get("missing") === "1";

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (statusRef.current && !statusRef.current.contains(e.target as Node)) {
                setIsStatusOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            const currentParams = new URLSearchParams(searchParams.toString());
            const newParams = new URLSearchParams(searchParams.toString());

            if (query) {
                newParams.set("q", query);
                if (query.length > 2) {
                    recordSearch(query);
                }
            } else {
                newParams.delete("q");
            }

            if (selectedMake) {
                newParams.set("make", selectedMake);
            } else {
                newParams.delete("make");
                newParams.delete("model");
                newParams.delete("partItem");
            }

            if (selectedModel) {
                newParams.set("model", selectedModel);
            } else {
                newParams.delete("model");
                newParams.delete("partItem");
            }

            if (selectedPartItem) {
                newParams.set("partItem", selectedPartItem);
            } else {
                newParams.delete("partItem");
            }

            if (selectedStatus && selectedStatus !== "all") {
                newParams.set("status", selectedStatus);
            } else {
                newParams.delete("status");
            }

            if (newParams.toString() !== currentParams.toString()) {
                newParams.set("page", "1");
                startTransition(() => {
                    router.replace(`/admin/inventory?${newParams.toString()}`, { scroll: false });
                });
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [query, selectedMake, selectedModel, selectedPartItem, selectedStatus, router, searchParams]);

    const hasActiveFilters = Boolean(
        query || selectedMake || selectedModel || selectedPartItem || (selectedStatus && selectedStatus !== "all") || hasMissingFilter
    );

    const handleClearFilters = () => {
        setQuery("");
        setSelectedMake("");
        setSelectedModel("");
        setSelectedPartItem("");
        setSelectedStatus("all");
        setIsStatusOpen(false);
        const source = searchParams.get("source");
        const nextUrl = source ? `/admin/inventory?source=${source}` : "/admin/inventory";
        startTransition(() => {
            router.replace(nextUrl, { scroll: false });
        });
    };

    const activeStatusObj = STATUS_OPTIONS.find((s) => s.value === selectedStatus) || STATUS_OPTIONS[0];

    return (
        <div className="relative z-30 bg-white/90 backdrop-blur-md border border-white shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] p-3.5 sm:p-4 rounded-2xl flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[220px] group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-[#FF5500] transition-colors pointer-events-none" />
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Keresés cikkszám, referencia, név vagy márka alapján..."
                    className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#FF5500] focus:ring-2 focus:ring-[#FF5500]/15 text-gray-900 placeholder-gray-400 font-medium transition-all"
                />
            </div>

            {/* Inline Pill Dropdowns + Clear Filters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:flex xl:items-center gap-2.5 shrink-0">
                <div className="xl:w-[155px] [&_button]:rounded-full [&_button]:bg-white [&_button]:border-gray-200 [&_button]:py-2.5">
                    <SearchableSelect
                        placeholder="Márka"
                        options={makes}
                        value={selectedMake}
                        onChange={(val) => {
                            setSelectedMake(val);
                            setSelectedModel("");
                            setSelectedPartItem("");
                        }}
                    />
                </div>

                <div className="xl:w-[155px] [&_button]:rounded-full [&_button]:bg-white [&_button]:border-gray-200 [&_button]:py-2.5">
                    <SearchableSelect
                        placeholder="Modell"
                        disabled={!selectedMake}
                        options={models}
                        value={selectedModel}
                        onChange={(val) => {
                            setSelectedModel(val);
                            setSelectedPartItem("");
                        }}
                    />
                </div>

                <div className="xl:w-[170px] [&_button]:rounded-full [&_button]:bg-white [&_button]:border-gray-200 [&_button]:py-2.5">
                    <SearchableSelect
                        placeholder="Kategória"
                        options={partItems}
                        value={selectedPartItem}
                        onChange={setSelectedPartItem}
                    />
                </div>

                {/* Custom Status Dropdown */}
                <div ref={statusRef} className="relative xl:w-[165px]">
                    <button
                        type="button"
                        onClick={() => setIsStatusOpen((o) => !o)}
                        className={`w-full flex items-center justify-between gap-2 bg-white border rounded-full px-4 py-2.5 text-sm font-bold transition-all cursor-pointer ${
                            isStatusOpen
                                ? "border-[#FF5500] ring-2 ring-[#FF5500]/15 text-gray-900"
                                : "border-gray-200 hover:border-gray-300 text-gray-800"
                        }`}
                    >
                        <span className="flex items-center gap-2 truncate">
                            {selectedStatus !== "all" && (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${activeStatusObj.dot}`} />
                            )}
                            <span className="truncate">
                                {selectedStatus === "all" ? "Státusz" : activeStatusObj.label}
                            </span>
                        </span>
                        <ChevronDown
                            className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-200 ${
                                isStatusOpen ? "rotate-180 text-[#FF5500]" : ""
                            }`}
                        />
                    </button>

                    {isStatusOpen && (
                        <div className="absolute right-0 left-0 mt-2 bg-white border border-orange-200/80 rounded-2xl shadow-[0_16px_40px_-10px_rgba(15,23,42,0.18)] p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                            {STATUS_OPTIONS.map((opt) => {
                                const active = selectedStatus === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => {
                                            setSelectedStatus(opt.value);
                                            setIsStatusOpen(false);
                                        }}
                                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                                            active
                                                ? "bg-orange-50 text-[#FF5500]"
                                                : "text-gray-700 hover:bg-gray-50"
                                        }`}
                                    >
                                        <span className="flex items-center gap-2">
                                            <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                                            <span>{opt.label}</span>
                                        </span>
                                        {active && <Check className="w-4 h-4 text-[#FF5500]" />}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    onClick={handleClearFilters}
                    disabled={!hasActiveFilters}
                    className={`col-span-2 sm:col-span-4 xl:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                        hasActiveFilters
                            ? "text-gray-700 hover:text-[#FF5500] cursor-pointer"
                            : "text-gray-400 cursor-default"
                    }`}
                >
                    <span>Szűrők törlése</span>
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
}
