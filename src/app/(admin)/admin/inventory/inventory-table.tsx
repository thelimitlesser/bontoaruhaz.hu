"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Box, Edit2, Trash2, X, AlertTriangle, Eye, Check, Loader2, Tag } from "lucide-react";
import { ProductForm } from "@/components/admin/product-form";
import { deleteProduct, updatePartStock, updatePartSku } from "@/app/actions/product";
import { useRouter } from "next/navigation";

interface InventoryTableProps {
    parts: any[];
    brands: any[];
    models: any[];
    categories: any[];
    subcategories: any[];
    partItems: any[];
}

export function InventoryTable({
    parts,
    brands,
    models,
    categories,
    subcategories,
    partItems,
}: InventoryTableProps) {
    const [editingProduct, setEditingProduct] = useState<any | null>(null);
    const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Inline SKU edit state
    const [editingSkuId, setEditingSkuId] = useState<string | null>(null);
    const [skuDraft, setSkuDraft] = useState("");
    const [savingSkuId, setSavingSkuId] = useState<string | null>(null);
    const [savedSkus, setSavedSkus] = useState<Record<string, string>>({});

    const router = useRouter();

    const handleDelete = async () => {
        if (!deletingProductId) return;
        setIsDeleting(true);
        try {
            await deleteProduct(deletingProductId);
            setDeletingProductId(null);
        } catch {
            alert("Hiba történt a törlés során!");
        } finally {
            setIsDeleting(false);
        }
    };

    const handleStockChange = async (id: string, newStock: number) => {
        try {
            await updatePartStock(id, newStock);
        } catch {
            alert("Hiba történt a készlet frissítésekor!");
        }
    };

    const startEditingSku = (part: any) => {
        setEditingSkuId(part.id);
        setSkuDraft(savedSkus[part.id] ?? part.sku ?? "");
    };

    const handleSaveSku = async (partId: string) => {
        const cleaned = skuDraft.trim();
        if (!cleaned) {
            setEditingSkuId(null);
            return;
        }
        setSavingSkuId(partId);
        try {
            await updatePartSku(partId, cleaned);
            setSavedSkus((prev) => ({ ...prev, [partId]: cleaned }));
            setEditingSkuId(null);
            router.refresh();
        } catch {
            alert("Hiba történt a Gyári SKU mentésekor!");
        } finally {
            setSavingSkuId(null);
        }
    };

    return (
        <>
            <div className="bg-white/90 backdrop-blur-md border border-white rounded-3xl overflow-hidden shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)]">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600 min-w-[960px] lg:min-w-full">
                        <thead className="bg-gray-50/80 text-gray-400 uppercase font-extrabold text-[11px] tracking-wider border-b border-gray-100">
                            <tr>
                                <th className="px-6 py-4 w-24">Kép</th>
                                <th className="px-5 py-4">Alkatrész Info</th>
                                <th className="px-5 py-4">Kompatibilitás</th>
                                <th className="px-5 py-4 text-center">Státusz</th>
                                <th className="px-5 py-4 text-right">Ár</th>
                                <th className="px-6 py-4 text-right">Műveletek</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {parts.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-semibold">
                                        Nincs találat a keresési feltételekre.
                                    </td>
                                </tr>
                            ) : (
                                parts.map((part) => {
                                    const isIharos =
                                        part.partner?.businessName?.includes("Iharos") ||
                                        part.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a";
                                    const currentSku = savedSkus[part.id] !== undefined ? savedSkus[part.id] : part.sku;
                                    const hasImage =
                                        part.images &&
                                        part.images.trim() !== "" &&
                                        part.images.trim() !== "[]";
                                    const firstImage = hasImage ? part.images.split(",")[0].trim() : "";
                                    const hasActiveReservation =
                                        Array.isArray(part.reservations) && part.reservations.length > 0;

                                    return (
                                        <tr
                                            key={part.id}
                                            className="hover:bg-orange-50/35 transition-colors group"
                                        >
                                            {/* 64x64 Rounded Thumbnail with Hover Zoom */}
                                            <td className="px-6 py-4">
                                                <div className="w-16 h-16 bg-gray-100 rounded-xl border border-gray-200/80 flex items-center justify-center overflow-hidden shadow-sm group/img shrink-0">
                                                    {firstImage ? (
                                                        <img
                                                            src={firstImage}
                                                            alt={part.name}
                                                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                                                        />
                                                    ) : (
                                                        <Box className="w-6 h-6 text-gray-400" />
                                                    )}
                                                </div>
                                            </td>

                                            {/* Part Info + Inline Missing SKU */}
                                            <td className="px-5 py-4">
                                                <div className="font-extrabold text-[15px] text-gray-900 mb-1.5 group-hover:text-[#FF5500] transition-colors leading-snug">
                                                    {part.name}
                                                </div>

                                                {isIharos ? (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {(part.productCode || currentSku) && (
                                                            <div className="font-mono text-xs text-gray-700 bg-gray-100 inline-block px-2.5 py-0.5 rounded-lg border border-gray-200 select-all">
                                                                Hiv. szám: {currentSku || part.productCode}
                                                            </div>
                                                        )}
                                                        <div className="text-[11px] font-bold text-purple-700 bg-purple-50 inline-block px-2.5 py-0.5 rounded-lg border border-purple-200">
                                                            📦 Iharos B2B
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {editingSkuId === part.id ? (
                                                            <div className="inline-flex items-center gap-1.5 bg-white border border-[#FF5500] rounded-lg px-2 py-0.5 shadow-sm">
                                                                <input
                                                                    type="text"
                                                                    autoFocus
                                                                    value={skuDraft}
                                                                    onChange={(e) => setSkuDraft(e.target.value)}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === "Enter") handleSaveSku(part.id);
                                                                        if (e.key === "Escape") setEditingSkuId(null);
                                                                    }}
                                                                    placeholder="Pl. 5J0807221D"
                                                                    className="w-36 text-xs font-mono font-bold text-gray-900 focus:outline-none py-0.5"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleSaveSku(part.id)}
                                                                    disabled={savingSkuId === part.id}
                                                                    title="Mentés"
                                                                    className="w-6 h-6 rounded-md bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
                                                                >
                                                                    {savingSkuId === part.id ? (
                                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                    ) : (
                                                                        <Check className="w-3.5 h-3.5" />
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditingSkuId(null)}
                                                                    title="Mégse"
                                                                    className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-colors cursor-pointer"
                                                                >
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        ) : currentSku ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditingSku(part)}
                                                                title="Kattints a Gyári SKU szerkesztéséhez"
                                                                className="font-mono text-xs text-gray-600 bg-gray-100 hover:bg-gray-200/80 inline-block px-2.5 py-1 rounded-lg border border-gray-200 transition-colors cursor-pointer"
                                                            >
                                                                Gyári SKU: {currentSku}
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => startEditingSku(part)}
                                                                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF5500] bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg border border-orange-200/90 transition-colors cursor-pointer"
                                                            >
                                                                <Tag className="w-3 h-3" />
                                                                <span>Hiányzó SKU (megadás)</span>
                                                            </button>
                                                        )}

                                                        {part.productCode && (
                                                            <div className="font-mono text-xs text-orange-800 bg-orange-50 inline-block px-2.5 py-1 rounded-lg border border-orange-200/70">
                                                                Hiv. szám: {part.productCode}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {part.originalPrice && part.originalPrice > part.priceGross && (
                                                    <div className="mt-1.5">
                                                        <span className="text-[10px] bg-red-600 text-white font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                                                            AKCIÓ
                                                        </span>
                                                    </div>
                                                )}
                                                {part.oemNumbers && part.oemNumbers.trim() && part.oemNumbers.trim() !== "[]" && (
                                                    <div className="mt-1 text-xs text-gray-400 line-clamp-1">
                                                        OEM: {part.oemNumbers}
                                                    </div>
                                                )}
                                            </td>

                                            {/* Compatibility */}
                                            <td className="px-5 py-4">
                                                {part.isUniversal ? (
                                                    <span className="text-xs font-bold text-[#FF5500] bg-orange-50 px-2.5 py-1 rounded-lg border border-orange-200/70">
                                                        Univerzális
                                                    </span>
                                                ) : part.brandId ? (
                                                    <div className="text-sm font-bold text-gray-800">
                                                        {brands.find((b) => b.id === part.brandId)?.name || part.brandId}{" "}
                                                        {part.modelId
                                                            ? models
                                                                  .filter((m: any) => m.brandId === part.brandId)
                                                                  .find((m: any) => m.id === part.modelId)?.name || part.modelId
                                                            : ""}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">Nincs adat</span>
                                                )}
                                            </td>

                                            {/* Status / Stock */}
                                            <td className="px-5 py-4 text-center">
                                                {isIharos ? (
                                                    <div className="flex flex-col items-center gap-1">
                                                        {part.stock > 0 ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                                                Elérhető
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                                                                <span className="w-2 h-2 rounded-full bg-red-500" />
                                                                Elfogyott
                                                            </span>
                                                        )}
                                                        <span className="text-[10px] text-gray-400 font-semibold">Auto-szinkron</span>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col items-center gap-1.5">
                                                        <div className="flex items-center bg-gray-50 border border-gray-200 rounded-xl overflow-hidden h-9">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleStockChange(part.id, Math.max(0, part.stock - 1))}
                                                                className="px-2.5 hover:bg-orange-50 text-gray-600 hover:text-[#FF5500] transition-colors border-r border-gray-200 h-full font-bold cursor-pointer"
                                                            >
                                                                -
                                                            </button>
                                                            <input
                                                                type="number"
                                                                value={part.stock}
                                                                onChange={(e) => handleStockChange(part.id, parseInt(e.target.value) || 0)}
                                                                className="w-11 text-center bg-transparent text-sm font-extrabold text-gray-900 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => handleStockChange(part.id, part.stock + 1)}
                                                                className="px-2.5 hover:bg-orange-50 text-gray-600 hover:text-[#FF5500] transition-colors border-l border-gray-200 h-full font-bold cursor-pointer"
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                        {hasActiveReservation ? (
                                                            <span className="text-[10px] font-black text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full uppercase tracking-tight">
                                                                Foglalt
                                                            </span>
                                                        ) : part.stock > 0 ? (
                                                            <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-tight">
                                                                Készleten
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] font-extrabold text-red-600 uppercase tracking-tight">
                                                                Elfogyott
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>

                                            {/* Price */}
                                            <td className="px-5 py-4 text-right">
                                                {part.originalPrice && part.originalPrice > part.priceGross && (
                                                    <div className="text-xs text-gray-400 line-through mb-0.5">
                                                        {part.originalPrice.toLocaleString("hu-HU")}&nbsp;Ft
                                                    </div>
                                                )}
                                                <div
                                                    className={clsx(
                                                        "font-black text-base sm:text-lg whitespace-nowrap tabular-nums",
                                                        part.originalPrice && part.originalPrice > part.priceGross
                                                            ? "text-red-600"
                                                            : "text-gray-900"
                                                    )}
                                                >
                                                    {part.priceGross.toLocaleString("hu-HU")}&nbsp;Ft
                                                </div>
                                            </td>

                                            {/* Always-visible Circular Action Buttons */}
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex justify-end items-center gap-2">
                                                    <a
                                                        href={`/product/${part.id}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        title="Megtekintés a webshopban"
                                                        aria-label="Megtekintés a webshopban"
                                                        className="w-9 h-9 rounded-full bg-gray-100 hover:bg-orange-50 text-gray-600 hover:text-[#FF5500] border border-gray-200/80 hover:border-orange-200 flex items-center justify-center transition-all"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </a>

                                                    {!isIharos && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingProduct(part)}
                                                                title="Szerkesztés"
                                                                aria-label="Szerkesztés"
                                                                className="w-9 h-9 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200/70 flex items-center justify-center transition-all cursor-pointer"
                                                            >
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeletingProductId(part.id)}
                                                                title="Törlés"
                                                                aria-label="Törlés"
                                                                className="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/70 flex items-center justify-center transition-all cursor-pointer"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Edit Modal */}
            {editingProduct && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
                        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                            <div>
                                <h3 className="text-xl font-black text-gray-900">Termék Szerkesztése</h3>
                                <p className="text-sm text-gray-500">
                                    {editingProduct.name} (SKU: {editingProduct.sku || "—"})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingProduct(null)}
                                className="p-2 text-gray-400 hover:text-gray-900 transition-colors rounded-full hover:bg-gray-100 cursor-pointer"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6">
                            <ProductForm
                                initialData={editingProduct}
                                onSuccess={() => setEditingProduct(null)}
                                className="mx-auto"
                                brands={brands}
                                models={models}
                                categories={categories}
                                subcategories={subcategories}
                                partItems={partItems}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {deletingProductId && (
                <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="p-8 text-center">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                                <AlertTriangle className="w-8 h-8" />
                            </div>
                            <h3 className="text-2xl font-black text-gray-900 mb-2">Biztosan törlöd?</h3>
                            <p className="text-gray-500 mb-8 text-sm">
                                Ez a művelet nem vonható vissza. Az alkatrész minden adata véglegesen törlődik a rendszerből.
                            </p>
                            <div className="flex gap-4">
                                <button
                                    type="button"
                                    onClick={() => setDeletingProductId(null)}
                                    disabled={isDeleting}
                                    className="flex-1 px-6 py-3 border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    Mégse
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={isDeleting}
                                    className="flex-1 px-6 py-3 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 transition-colors shadow-lg shadow-red-900/20 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    {isDeleting ? (
                                        <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    ) : (
                                        <Trash2 className="w-5 h-5" />
                                    )}
                                    Törlés
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
