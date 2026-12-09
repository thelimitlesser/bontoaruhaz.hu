"use client";

import { useEffect, useState } from "react";
import { Save, Loader2, Package, Calculator } from "lucide-react";
import clsx from "clsx";
import { PXP_SPECIAL_RATES, calculateGrossPxpShippingFee } from "@/lib/shipping/pxp-rates";
import { CustomSelect } from "@/components/ui/custom-select";

interface PricingSectionProps {
    priceGross: string;
    setPriceGross: (val: string) => void;
    weight: string;
    setWeight: (val: string) => void;
    length: string;
    setLength: (val: string) => void;
    width: string;
    setWidth: (val: string) => void;
    height: string;
    setHeight: (val: string) => void;
    packageType: string;
    setPackageType: (val: string) => void;
    shippingPrice: string;
    setShippingPrice: (val: string) => void;
    originalPrice: string;
    setOriginalPrice: (val: string) => void;
    stock: string;
    setStock: (val: string) => void;
    isSubmitting: boolean;
    initialData?: any;
    errors?: string[];
}

export function PricingSection({ 
    priceGross, setPriceGross,
    weight, setWeight,
    length, setLength,
    width, setWidth,
    height, setHeight,
    packageType, setPackageType,
    shippingPrice, setShippingPrice,
    originalPrice, setOriginalPrice,
    stock, setStock,
    isSubmitting, 
    initialData,
    errors = [] 
}: PricingSectionProps) {
    const [isManualShipping, setIsManualShipping] = useState(!!initialData?.shippingPrice);

    const parseNum = (val: string) => parseFloat((val || "").replace(",", ".")) || 0;
    const wNum = parseNum(weight);
    const lNum = parseNum(length);
    const wiNum = parseNum(width);
    const hNum = parseNum(height);

    const hasCalcInput = wNum > 0 || (lNum > 0 && wiNum > 0 && hNum > 0) || !!PXP_SPECIAL_RATES[packageType];
    const calcResult = hasCalcInput
        ? calculateGrossPxpShippingFee(wNum, lNum, wiNum, hNum, packageType)
        : null;

    // Automatikusan kitölti a szállítási díjat a méretek/súly/csomagtípus alapján, amíg a felhasználó kézzel át nem írja
    useEffect(() => {
        if (!isManualShipping && calcResult) {
            setShippingPrice(calcResult.grossFee.toString());
        }
    }, [wNum, lNum, wiNum, hNum, packageType, isManualShipping]);

    const formatSpecialGross = (net: number) => Math.max(3800, Math.ceil((net * 1.15 * 1.27) / 100) * 100);

    const packageTypeOptions = [
        { value: 'doboz', label: 'Doboz', group: 'Alap típusok' },
        { value: 'level', label: 'Levél', group: 'Alap típusok' },
        { value: 'csomagterajto', label: `Csomagtérajtó (${formatSpecialGross(PXP_SPECIAL_RATES['csomagterajto']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'lokharito', label: `Lökhárító (személyautó) (${formatSpecialGross(PXP_SPECIAL_RATES['lokharito']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'lokharito_teher', label: `Lökhárító (teherautó) (${formatSpecialGross(PXP_SPECIAL_RATES['lokharito_teher']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'motor', label: `Motor (${formatSpecialGross(PXP_SPECIAL_RATES['motor']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'motorhazteto', label: `Motorháztető (${formatSpecialGross(PXP_SPECIAL_RATES['motorhazteto']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'oldalajto', label: `Oldalajtó (${formatSpecialGross(PXP_SPECIAL_RATES['oldalajto']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
        { value: 'valto', label: `Váltó (${formatSpecialGross(PXP_SPECIAL_RATES['valto']).toLocaleString('hu-HU')} Ft)`, group: 'Speciális alkatrészek' },
    ];

    const handlePackageTypeChange = (newType: string) => {
        setPackageType(newType);
        // Csomagtípus váltáskor frissítjük a javasolt díjat, de továbbra is bármikor átírható kézzel
        setIsManualShipping(false);
    };
    return (
        <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-6 space-y-6">
            <h2 className="text-xl font-bold border-b border-gray-200 text-gray-900 pb-4">Árazás & Szállítás</h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                    <label className={clsx("text-sm font-medium", errors.includes("priceGross") ? "text-red-600" : "text-gray-700")}>Normál Ár (Ft) *</label>
                    <div className="relative">
                        <input 
                            name="priceGross" 
                            type="text"
                            inputMode="numeric"
                            required 
                            value={priceGross}
                            onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                setPriceGross(val);
                            }}
                            placeholder="pl. 15000" 
                            className={clsx(
                                "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors font-bold text-lg",
                                errors.includes("priceGross") 
                                    ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                    : "bg-gray-50 border border-gray-200 text-gray-900 focus:border-[var(--color-primary)]"
                            )} 
                        />
                        <div className={clsx("absolute right-4 top-1/2 -translate-y-1/2 font-bold", errors.includes("priceGross") ? "text-red-400" : "text-gray-400")}>Ft</div>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-medium text-red-600">Akciós Ár (Választható)</label>
                    <div className="relative">
                        <input 
                            name="originalPrice" 
                            type="text"
                            inputMode="numeric"
                            value={originalPrice} 
                            onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                setOriginalPrice(val);
                            }}
                            placeholder="Hagyd üresen ha nincs akció" 
                            className="w-full bg-red-50/50 border border-red-200 rounded-lg px-4 py-3 focus:outline-none focus:border-red-500 text-red-900 font-bold transition-colors" 
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-red-400">Ft</div>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-1 leading-tight">
                        Ha beírod, ez lesz az új eladási ár, az alapárat pedig áthúzzuk.
                    </p>
                </div>

                <div className="space-y-2">
                    <label className={clsx("text-sm font-medium", errors.includes("weight") ? "text-red-600" : "text-gray-700")}>Súly (kg) *</label>
                    <div className="relative">
                        <input 
                            name="weight" 
                            type="text"
                            inputMode="decimal"
                            required 
                            value={weight}
                            onChange={(e) => {
                                // Allow only numbers, comma and dot
                                const val = e.target.value.replace(/[^0-9.,]/g, '');
                                setWeight(val);
                            }}
                            placeholder="pl. 5.5" 
                            className={clsx(
                                "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors",
                                errors.includes("weight") 
                                    ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                    : "bg-gray-50 border border-gray-200 text-gray-900 focus:border-[var(--color-primary)]"
                            )} 
                        />
                        <div className={clsx("absolute right-4 top-1/2 -translate-y-1/2 font-bold", errors.includes("weight") ? "text-red-400" : "text-gray-400")}>kg</div>
                    </div>
                </div>

                {/* Dimensions: Hosszúság x Szélesség x Magasság */}
                <div className="space-y-2">
                    <label className={clsx("text-sm font-medium", errors.includes("length") ? "text-red-600" : "text-gray-700")}>Hosszúság (cm) *</label>
                    <input 
                        name="length" 
                        type="text"
                        inputMode="decimal"
                        required 
                        value={length}
                        onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9.,]/g, '');
                            setLength(val);
                        }}
                        placeholder="pl. 30" 
                        className={clsx(
                            "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors",
                            errors.includes("length") 
                                ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                : "bg-gray-50 border border-gray-200 text-gray-900 focus:border-[var(--color-primary)]"
                        )} 
                    />
                </div>
                <div className="space-y-2">
                    <label className={clsx("text-sm font-medium", errors.includes("width") ? "text-red-600" : "text-gray-700")}>Szélesség (cm) *</label>
                    <input 
                        name="width" 
                        type="text"
                        inputMode="decimal"
                        required 
                        value={width}
                        onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9.,]/g, '');
                            setWidth(val);
                        }}
                        placeholder="pl. 40" 
                        className={clsx(
                            "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors",
                            errors.includes("width") 
                                ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                : "bg-gray-50 border border-gray-200 text-gray-900 focus:border-[var(--color-primary)]"
                        )} 
                    />
                </div>
                <div className="space-y-2">
                    <label className={clsx("text-sm font-medium", errors.includes("height") ? "text-red-600" : "text-gray-700")}>Magasság (cm) *</label>
                    <input 
                        name="height" 
                        type="text"
                        inputMode="decimal"
                        required 
                        value={height}
                        onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9.,]/g, '');
                            setHeight(val);
                        }}
                        placeholder="pl. 20" 
                        className={clsx(
                            "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors",
                            errors.includes("height") 
                                ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                : "bg-gray-50 border border-gray-200 text-gray-900 focus:border-[var(--color-primary)]"
                        )} 
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <label className={clsx("text-sm font-medium", errors.includes("shippingPrice") ? "text-red-600" : "text-gray-700")}>Házhozszállítási díj (Ft) *</label>
                        {calcResult && isManualShipping && shippingPrice !== calcResult.grossFee.toString() && (
                            <button
                                type="button"
                                onClick={() => {
                                    setIsManualShipping(false);
                                    setShippingPrice(calcResult.grossFee.toString());
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline"
                            >
                                <Calculator className="w-3 h-3" />
                                Kalkulált ár átvétele ({calcResult.grossFee.toLocaleString('hu-HU')} Ft)
                            </button>
                        )}
                    </div>
                    <div className="relative">
                        <input 
                            name="shippingPrice" 
                            type="text"
                            inputMode="numeric"
                            required 
                            value={shippingPrice}
                            onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                setIsManualShipping(true);
                                setShippingPrice(val);
                            }}
                            placeholder="pl. 3800" 
                            className={clsx(
                                "w-full rounded-lg px-4 py-3 focus:outline-none transition-colors font-bold",
                                errors.includes("shippingPrice") 
                                    ? "bg-red-50 border-2 border-red-500 text-red-900 placeholder-red-300" 
                                    : "bg-orange-50 border border-orange-200 text-gray-900 focus:border-orange-500"
                            )} 
                        />
                        <div className={clsx("absolute right-4 top-1/2 -translate-y-1/2 font-bold", errors.includes("shippingPrice") ? "text-red-400" : "text-orange-400")}>Ft</div>
                    </div>
                    {calcResult && (
                        <p className="text-[11px] text-gray-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1">
                            <span>
                                PXP kalkuláció: <strong className="text-gray-800">{calcResult.grossFee.toLocaleString('hu-HU')} Ft</strong>
                            </span>
                            {calcResult.volumetricWeight > 0 && (
                                <span>(térfogatsúly: {calcResult.volumetricWeight} kg)</span>
                            )}
                            <span className="text-gray-400">• Szabadon szerkeszthető</span>
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <CustomSelect 
                        label="Csomag Típusa *"
                        value={packageType}
                        onChange={handlePackageTypeChange}
                        options={packageTypeOptions}
                        className={errors.includes("packageType") ? "ring-2 ring-red-500 rounded-lg" : ""}
                    />
                    <input type="hidden" name="packageType" value={packageType} />
                    {PXP_SPECIAL_RATES[packageType] && (
                        <p className="text-[10px] text-orange-600 font-bold uppercase tracking-wider mt-1 px-1">
                            ✨ API: Fix kedvezményes szállítási ár alkalmazva
                        </p>
                    )}
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Készlet (db) *</label>
                    <input 
                        name="stock" 
                        type="text"
                        inputMode="numeric"
                        required 
                        value={stock}
                        onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            setStock(val);
                        }}
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 focus:outline-none focus:border-[var(--color-primary)] text-gray-900 transition-colors" 
                    />
                </div>
            </div>

            <div className="pt-6 border-t border-gray-100 flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="text-sm text-gray-500">
                    <p>Minden megadott mező mentésre kerül a rendszerben.</p>
                </div>
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-grow flex items-center justify-center gap-3 bg-[var(--color-primary)] hover:bg-orange-600 disabled:bg-orange-300 text-white font-black py-4 rounded-xl shadow-lg shadow-orange-500/20 transition-all active:scale-95 text-lg uppercase tracking-tight disabled:cursor-not-allowed"
                >
                    {isSubmitting ? (
                        <>
                            <Loader2 className="w-6 h-6 animate-spin" />
                            <span>Kérjük várjon...</span>
                        </>
                    ) : (
                        <>
                            <Save className="w-6 h-6" />
                            <span>{initialData?.id ? "Módosítások Mentése" : "Termék Hozzáadása"}</span>
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
