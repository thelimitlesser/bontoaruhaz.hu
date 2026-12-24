"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import { Model } from "@/lib/types";

interface BrandModelsListProps {
  brand: {
    id: string;
    name: string;
    slug: string;
    logo: string;
  };
  models: Model[];
}

export function BrandModelsList({ brand, models }: BrandModelsListProps) {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredModels = models.filter((m) =>
    m.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <>
      {/* Search Bar - Slimmer, Narrower & Left-Aligned */}
      <div className="flex flex-row gap-0 mb-8 w-full max-w-lg shadow-[0_6px_20px_-6px_rgba(249,115,22,0.18)] rounded-full overflow-hidden border border-orange-300/80 focus-within:border-orange-500 bg-white/95 backdrop-blur-sm transition-all">
        <div className="relative flex-grow bg-transparent">
          <input
            type="text"
            placeholder="Modell, széria vagy kód keresése..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-transparent py-2.5 md:py-3 px-4 md:px-5 text-gray-900 focus:outline-none placeholder:text-gray-500 text-xs sm:text-sm font-bold"
          />
        </div>
        <button
          type="button"
          className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 hover:brightness-105 text-white px-5 sm:px-6 py-2.5 md:py-3 font-black flex items-center justify-center gap-2 transition-all shrink-0 uppercase tracking-wider text-xs cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3.5px]" />
          KERESÉS
        </button>
      </div>

      {/* Models Grid */}
      <div className="flex flex-col md:flex-row gap-3 md:gap-4 items-start">
        {(() => {
          const grouped = filteredModels.reduce((groups, model) => {
            const key = model.series || model.name;
            if (!groups[key]) groups[key] = [];
            groups[key].push(model);
            return groups;
          }, {} as Record<string, Model[]>);

          const sortedEntries = Object.entries(grouped).sort((a, b) =>
            a[0].localeCompare(b[0])
          );

          const items = [
            ...sortedEntries.map(([series, models]) => ({
              type: "series" as const,
              title: series,
              models,
              height: 1 + models.length,
            })),
            { type: "help" as const, height: 4 },
          ];

          const totalHeight = items.reduce((sum, item) => sum + item.height, 0);
          const targetHeight = totalHeight / 5;

          const columnBuckets: any[][] = [[], [], [], [], []];
          let currentCol = 0;
          let currentHeight = 0;

          items.forEach((item) => {
            const heightWithItem = currentHeight + item.height;
            const distWithout = Math.abs(currentHeight - targetHeight);
            const distWith = Math.abs(heightWithItem - targetHeight);

            if (currentCol < 4 && currentHeight > 0 && distWith > distWithout) {
              currentCol++;
              currentHeight = 0;
            }
            columnBuckets[currentCol].push(item);
            currentHeight += item.height;
          });

          return columnBuckets.map((column, colIdx) => (
            <div key={`col-${colIdx}`} className="flex-1 flex flex-col gap-3 md:gap-4 w-full">
              {column.map((item, itemIdx) =>
                item.type === "series" ? (
                  <div
                    key={item.title}
                    className="bg-white/95 backdrop-blur-sm rounded-xl border border-orange-200/80 shadow-[0_4px_14px_-4px_rgba(249,115,22,0.10)] overflow-hidden transition-all hover:shadow-[0_10px_24px_-6px_rgba(249,115,22,0.22)] hover:border-orange-400/70 group"
                  >
                    <div className="px-5 py-2.5 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400">
                      <h3 className="text-sm font-black text-white uppercase tracking-tight">
                        {item.title}
                      </h3>
                    </div>
                    <div className="p-3.5 space-y-1.5 flex flex-col">
                      {item.models
                        .sort((a: Model, b: Model) => a.name.localeCompare(b.name))
                        .map((model: Model) => (
                          <Link
                            key={model.id}
                            href={`/brand/${brand.slug}/${model.slug}`}
                            prefetch={false}
                            className="text-[13px] font-bold text-gray-800 hover:text-[var(--color-primary)] transition-colors uppercase tracking-tight py-1 flex items-center gap-2 group/item"
                          >
                            <div className="w-1.5 h-1.5 rounded-full bg-gray-400 group-hover/item:bg-[var(--color-primary)] transition-colors" />
                            {model.name}
                          </Link>
                        ))}
                    </div>
                  </div>
                ) : (
                  <Link
                    key="help-box"
                    href="/#kereso"
                    className="block p-5 bg-white rounded-xl border-2 border-dashed border-gray-300 hover:border-[var(--color-primary)] hover:bg-orange-50/30 transition-all group shadow-sm"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-orange-100/80 flex items-center justify-center text-[var(--color-primary)] group-hover:scale-110 transition-transform">
                        <SearchX size={20} />
                      </div>
                      <div>
                        <div className="text-[13px] font-black text-[var(--color-primary)] uppercase leading-tight">
                          NEM TALÁLOD?
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              )}
            </div>
          ));
        })()}
      </div>

      {filteredModels.length === 0 && (
        <div className="mt-8 py-20 text-center text-gray-400 font-black text-xl bg-white border border-dashed border-gray-200 rounded-2xl">
          Nincs találat a "{searchTerm}" kifejezésre.
        </div>
      )}
    </>
  );
}
