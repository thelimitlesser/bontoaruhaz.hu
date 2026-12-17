export const revalidate = 3600;
import { getRelatedProducts, getProductPageDataAction, getProductMetadataAction } from "@/app/actions/product";
import { extractIdFromSlug, getProductSlug, getProductUrl } from "@/utils/slug";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, ShieldCheck, Truck, Star, Settings, Calendar, Hash, Factory, Info, Phone, HelpCircle, Globe, ChevronRight, Box } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ProductGallery } from "@/components/product-gallery";
import { CompatibilityWrapper } from "@/components/compatibility-wrapper";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { Product } from "@/lib/mock-data";
import { RelatedProductsWrapper } from "@/components/related-products-wrapper";
import { clsx } from "clsx";



export async function generateMetadata({ 
  params,
  searchParams
}: { 
  params: Promise<{ slug_id: string }>,
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<import("next").Metadata> {
  try {
    const { slug_id } = await params;
    const resolvedSearchParams = await searchParams;
    const v_make = resolvedSearchParams.v_make as string | undefined;
    const v_model = resolvedSearchParams.v_model as string | undefined;

    const id = extractIdFromSlug(slug_id);
    const data = await getProductMetadataAction(id);
    if (!data) {
      return { 
        title: "Termék nem található | Bontóáruház",
        description: "A keresett alkatrész jelenleg nem elérhető. Böngésszen tovább több ezer minőségi bontott autóalkatrészünk között."
      };
    }

    const { dbPart } = data;
    let { brandName, modelName } = data;

    // Calculate canonicalSlugId for the canonical tag
    const canonicalSlug = getProductSlug(dbPart.name, brandName || "", modelName || "", dbPart.sku);
    const canonicalSlugId = `${canonicalSlug}-${dbPart.id}`;

    // Handle Dynamic Compatibility Context for SEO Meta
    let contextYears = "";
    if (v_make || v_model) {
      const { prisma } = await import("@/lib/prisma");
      const [compatBrand, compatModel, compatRecord] = await Promise.all([
        v_make ? prisma.vehicleBrand.findUnique({ where: { id: v_make }, select: { name: true } }) : Promise.resolve(null),
        v_model ? prisma.vehicleModel.findUnique({ where: { id: v_model }, select: { name: true } }) : Promise.resolve(null),
        (v_make && v_model) ? prisma.partCompatibility.findFirst({
          where: { partId: id, brandId: v_make, modelId: v_model },
          select: { yearFrom: true, yearTo: true }
        }) : Promise.resolve(null)
      ]);

      if (compatBrand) brandName = compatBrand.name;
      if (compatModel) modelName = compatModel.name;

      if (compatRecord) {
        if (compatRecord.yearFrom && compatRecord.yearTo) {
          contextYears = `(${compatRecord.yearFrom} - ${compatRecord.yearTo})`;
        } else if (compatRecord.yearFrom) {
          contextYears = `(${compatRecord.yearFrom}-től)`;
        } else if (compatRecord.yearTo) {
          contextYears = `(${compatRecord.yearTo}-ig)`;
        }
      }
    }
    
    // SEO-ready title with powerful keywords
    let partNameClean = dbPart.name.includes(brandName) ? dbPart.name.split(brandName)[1].trim() : dbPart.name;
    
    // NEW: If we have context years, try to strip ANY year pattern from the part name clean
    // to avoid double years like "Légzsák (2009-2015) (2010-2017)"
    if (contextYears) {
      partNameClean = partNameClean.replace(/\(\??\d{4}\s*-\s*\??\d{4}\)/g, '').replace(/\(\??\d{4}-től\)/g, '').replace(/\(\??\d{4}-ig\)/g, '').trim();
    }

    const isNewPart = (dbPart.condition || "USED").toUpperCase() === "NEW" || dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a";
    const titlePrefix = isNewPart ? "Új Utángyártott" : "Gyári Bontott";
    const title = `${titlePrefix} ${brandName} ${modelName} ${partNameClean} ${contextYears}`.trim() + " - Garanciával | Bontóáruház";
    const description = dbPart.description 
      ? dbPart.description.slice(0, 155) + "..." 
      : isNewPart
        ? `Új, utángyártott ${brandName} ${modelName} ${dbPart.name} alkatrész garanciával és országos kiszállítással a Bontóáruházban.`
        : `Minőségi, bevizsgált gyári bontott ${brandName} ${modelName} ${dbPart.name} alkatrész garanciával és gyors országos kiszállítással a Bontóáruházban.`;

    const rawImages = (dbPart.images || "").trim();
    const images = rawImages === "[]" ? [] : rawImages.split(",").filter(img => img.length > 0 && img !== "[]");
    const mainImage = images.length > 0 ? images[0] : "https://bontoaruhaz.hu/logo_orange.png";

    return {
      title,
      description,
      keywords: isNewPart
        ? [`${brandName} ${modelName} alkatrész`, `${dbPart.name} ára`, "új utángyártott autóalkatrész", "autóalkatrész online"]
        : [`${brandName} ${modelName} alkatrész`, `${dbPart.name} ára`, "bontott autóalkatrész", "gyári alkatrész", "autóbontó online"],
      alternates: {
        canonical: `https://bontoaruhaz.hu/product/${canonicalSlugId}`,
      },
      openGraph: {
        title,
        description,
        images: [mainImage],
        type: 'article',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [mainImage],
      }
    };
  } catch (error) {
    console.error("Product SEO Error:", error);
    return {
      title: "Gyári Bontott Autóalkatrész Garanciával | Bontóáruház",
      description: "Válogasson minőségi, bevizsgált bontott autóalkatrészek közül garanciával. Gyors szállítás Seregélyesről az ország egész területére."
    };
  }
}


export default async function ProductPage({ 
  params,
  searchParams
}: { 
  params: Promise<{ slug_id: string }>,
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { slug_id } = await params;
  const resolvedSearchParams = await searchParams;
  const v_make = resolvedSearchParams.v_make as string | undefined;
  const v_model = resolvedSearchParams.v_model as string | undefined;

  const id = extractIdFromSlug(slug_id);
  const data = await getProductPageDataAction(id);

  if (!data) {
    notFound();
  }

  const { dbPart, brandObj, modelObj, categoryObj, subcategoryObj, partItemObj } = data;

  let brandName = brandObj?.name || dbPart.brandId || "Ismeretlen";
  let modelName = modelObj?.name || dbPart.modelId || "Ismeretlen";
  
  // Keep original donor info for the compatibility table
  const originalBrandName = brandName;
  const originalModelName = modelName;

  const categoryName = categoryObj?.name || dbPart.categoryId || null;
  const subcategoryName = subcategoryObj?.name || dbPart.subcategoryId || null;
  const partItemName = partItemObj?.name || dbPart.partItemId || null;

  let brandSlug = brandObj?.slug || dbPart.brandId;
  let modelSlug = modelObj?.slug || dbPart.modelId;

  // --- Dynamic Compatibility Logic ---
  let isDynamicNaming = false;
  let contextBrand = null;
  let contextModel = null;
  let displayYearFrom = dbPart.yearFrom;
  let displayYearTo = dbPart.yearTo;

  if (v_make || v_model) {
    const { prisma } = await import("@/lib/prisma");
    const [compatBrand, compatModel, compatRecord] = await Promise.all([
      v_make ? prisma.vehicleBrand.findUnique({ where: { id: v_make } }) : Promise.resolve(null),
      v_model ? prisma.vehicleModel.findUnique({ where: { id: v_model } }) : Promise.resolve(null),
      (v_make && v_model) ? prisma.partCompatibility.findFirst({
        where: { partId: id, brandId: v_make, modelId: v_model }
      }) : Promise.resolve(null)
    ]);

    contextBrand = compatBrand;
    contextModel = compatModel;

    if (compatBrand) {
      brandName = compatBrand.name;
      brandSlug = compatBrand.slug;
      isDynamicNaming = true;
    }
    if (compatModel) {
      modelName = compatModel.name;
      modelSlug = compatModel.slug;
      isDynamicNaming = true;
    }
    if (compatRecord && (compatRecord.yearFrom || compatRecord.yearTo)) {
      displayYearFrom = compatRecord.yearFrom;
      displayYearTo = compatRecord.yearTo;
    }
  }

  const categorySlug = categoryObj?.slug || dbPart.categoryId;
  const subcategorySlug = subcategoryObj?.slug || dbPart.subcategoryId;
  const partItemSlug = partItemObj?.slug || dbPart.partItemId;

  const canonicalSlug = getProductSlug(dbPart.name, brandObj?.name || dbPart.brandId || "", modelObj?.name || dbPart.modelId || "", dbPart.sku);
  const canonicalSlugId = `${canonicalSlug}-${dbPart.id}`;

  // Canonical Redirect Logic
  // Only redirect if NOT in dynamic mode (no v_make/v_model)
  // AND the current slug doesn't match the canonical one
  if (!v_make && !v_model) {
    if (slug_id !== canonicalSlugId) {
      redirect(`/product/${canonicalSlugId}`);
    }
  }


  const normalizedCondition = (dbPart.condition || "USED").toUpperCase();
  const conditionMap: Record<string, string> = { 
    "NEW": "Új", 
    "USED": "Használt", 
    "REFURBISHED": "Felújított",
    "ÚJ": "Új",
    "HASZNÁLT": "Használt",
    "FELÚJÍTOTT": "Felújított"
  };

  const rawImagesStr = (dbPart.images || "").trim();
  const images = rawImagesStr === "[]" ? [] : rawImagesStr.split(",").filter(img => img.length > 0 && img !== "[]");
  const mainImage = images.length > 0 ? images[0] : "/logo_orange.png";

  const cookieStore = await cookies();
  const sessionId = cookieStore.get("bontoaruhaz-session-id")?.value || null;

  // Filter reservations: Ignore the current user's session ID when calculating availability
  const reservationsByOthers = dbPart.reservations?.filter(r => r.sessionId !== sessionId) || [];
  const bookedByOthers = reservationsByOthers.reduce((acc, r) => acc + r.quantity, 0);
  
  // For the display: Count ALL active reservations (to show what's left on the shelf)
  const bookedByAll = dbPart.reservations?.reduce((acc, r) => acc + r.quantity, 0) || 0;
  const remainingOnShelf = Math.max(0, dbPart.stock - bookedByAll);

  // Re-generate product name if dynamic
  let finalDisplayName = dbPart.name;
  if (isDynamicNaming && contextBrand && contextModel) {
    if (dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a") {
      // B2B terméknél: megőrizzük a pontos Iharos műszaki nevet (" - " előtti rész),
      // és csak a mögötte lévő jármű + évjárat részt cseréljük le a keresett autóra!
      const techPart = dbPart.name.includes(" - ") ? dbPart.name.split(" - ")[0].trim() : dbPart.name;
      const newYearStr = (displayYearFrom && displayYearTo)
        ? ` (${displayYearFrom}-${displayYearTo})`
        : displayYearFrom ? ` (${displayYearFrom}-)` : displayYearTo ? ` (-${displayYearTo})` : "";
      finalDisplayName = `${techPart} - ${contextBrand.name} ${contextModel.name}${newYearStr}`;
    } else {
      const primaryBrand = brandObj?.name || "";
      const primaryModel = modelObj?.name || "";
      
      if (primaryBrand && primaryModel) {
        const primaryFull = `${primaryBrand} ${primaryModel}`;
        if (finalDisplayName.toLowerCase().includes(primaryFull.toLowerCase())) {
          const regex = new RegExp(primaryFull.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          finalDisplayName = finalDisplayName.replace(regex, `${contextBrand.name} ${contextModel.name}`);
        } else if (finalDisplayName.toLowerCase().includes(primaryBrand.toLowerCase())) {
          const regex = new RegExp(primaryBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          finalDisplayName = finalDisplayName.replace(regex, contextBrand.name);
        }
      }
      
      // Fallback: Prepend if no swap happened or brands/models missing in original name
      if (finalDisplayName === dbPart.name && !finalDisplayName.toLowerCase().startsWith(contextBrand.name.toLowerCase())) {
        finalDisplayName = `${contextBrand.name} ${contextModel.name} ${partItemName || dbPart.name}`;
      }

      // NEW: Replace the year range if it exists in the name
      if (displayYearFrom || displayYearTo) {
        const newYearStr = (displayYearFrom && displayYearTo) 
          ? `(${displayYearFrom} - ${displayYearTo})` 
          : displayYearFrom ? `(${displayYearFrom}-)` : `(-${displayYearTo})`;
        
        // Pattern to match common year formats in our names: (2000-2010) or (2000 - 2010), including optional ?
        const yearRegex = /\(\??\d{4}\s*-\s*\??\d{4}\)|\(\??\d{4}-től\)|\(\??\d{4}-ig\)/g;
        if (yearRegex.test(finalDisplayName)) {
          finalDisplayName = finalDisplayName.replace(yearRegex, newYearStr);
        }
      }
    }
  }

  const product: Product = {
    id: dbPart.id,
    name: finalDisplayName,
    price: dbPart.priceGross,
    currency: dbPart.currency,
    image: mainImage,
    condition: (conditionMap[normalizedCondition] || "Ismeretlen") as any,
    brand: brandName,
    model: modelName,
    sku: dbPart.sku || "",
    quantity: dbPart.stock - bookedByOthers,
    shippingPrice: (dbPart as any).shippingPrice,
    weight: (dbPart as any).weight,
    length: (dbPart as any).length,
    width: (dbPart as any).width,
    height: (dbPart as any).height,
  };

  const galleryImages = images.length > 0 ? images : [mainImage];

  // Format year string
  let yearString = "";
  if (displayYearFrom && displayYearTo) {
    yearString = `${displayYearFrom} - ${displayYearTo}`;
  } else if (displayYearFrom) {
    yearString = `${displayYearFrom}-`;
  } else if (displayYearTo) {
    yearString = `-${displayYearTo}`;
  }

  // Name for cart/invoice (pure name, no year as per user request)
  // Strip any year patterns like (2000-2010), (2000-től), (2000-ig), including optional ?
  const yearRegex = /\(\??\d{4}\s*-\s*\??\d{4}\)|\(\??\d{4}-től\)|\(\??\d{4}-ig\)/g;
  const cartName = finalDisplayName.replace(yearRegex, '').replace(/\s+/g, ' ').trim();

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Főoldal",
        "item": "https://bontoaruhaz.hu"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": brandName,
        "item": `https://bontoaruhaz.hu/brand/${brandSlug}`
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": modelName,
        "item": `https://bontoaruhaz.hu/brand/${brandSlug}/${modelSlug}`
      },
      ...(categoryName ? [{
        "@type": "ListItem",
        "position": 4,
        "name": categoryName,
        "item": `https://bontoaruhaz.hu/brand/${brandSlug}/${modelSlug}/${categorySlug}`
      }] : [])
    ]
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": `${brandName} ${modelName} ${dbPart.name} ${yearString}`,
    "image": images.length > 0 ? images : [mainImage],
    "description": dbPart.description || `Bontott ${brandName} ${modelName} alkatrész.`,
    "sku": dbPart.sku,
    "mpn": dbPart.productCode,
    "brand": {
      "@type": "Brand",
      "name": brandName
    },
    "offers": {
      "@type": "Offer",
      "url": `https://bontoaruhaz.hu/product/${canonicalSlugId}`,
      "priceCurrency": dbPart.currency || "HUF",
      "price": dbPart.priceGross,
      "availability": dbPart.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      "itemCondition": (dbPart.condition === "NEW" || dbPart.condition === "ÚJ") ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
      "shippingDetails": {
        "@type": "OfferShippingDetails",
        "shippingRate": {
          "@type": "MonetaryAmount",
          "value": (dbPart as any).shippingPrice || 2500,
          "currency": "HUF"
        },
        "deliveryTime": {
          "@type": "ShippingDeliveryTime",
          "handlingTime": {
            "@type": "QuantitativeValue",
            "minValue": 0,
            "maxValue": 1,
            "unitCode": "DAY"
          },
          "transitTime": {
            "@type": "QuantitativeValue",
            "minValue": 1,
            "maxValue": 2,
            "unitCode": "DAY"
          }
        }
      },
      "hasMerchantReturnPolicy": {
        "@type": "MerchantReturnPolicy",
        "applicableCountry": "HU",
        "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnPeriod",
        "merchantReturnDays": 14,
        "returnMethod": "https://schema.org/ReturnByMail",
        "returnFees": "https://schema.org/ReturnFeesCustomerResponsibility"
      }
    }
  };

  return (
    <div className="min-h-screen relative w-full flex flex-col font-[family-name:var(--font-geist-sans)]">
      <main className="flex-1 min-h-[800px] pt-32 pb-24 px-4 md:px-8 max-w-7xl mx-auto w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="w-full">

        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-2 text-sm font-bold text-gray-600 uppercase tracking-wide overflow-x-auto whitespace-nowrap mb-4 scrollbar-hide">
          <Link href="/" className="hover:text-black transition-colors shrink-0">
            KEZDŐLAP
          </Link>
          <span className="shrink-0 text-gray-400">/</span>
          
          {brandSlug && (
            <>
              <Link href={`/brand/${brandSlug}`} className="hover:text-black transition-colors shrink-0">
                {product.brand}
              </Link>
              <span className="shrink-0 text-gray-400">/</span>
            </>
          )}

          {modelSlug && (
            <>
              <Link href={`/brand/${brandSlug}/${modelSlug}`} className="hover:text-black transition-colors shrink-0">
                {product.model}
              </Link>
              <span className="shrink-0 text-gray-400">/</span>
            </>
          )}

          {categorySlug && categoryName && (
            <>
              <Link href={`/brand/${brandSlug}/${modelSlug}/${categorySlug}`} className={`hover:text-black transition-colors shrink-0 ${!subcategorySlug ? 'text-[var(--color-primary)] font-extrabold' : ''}`}>
                {categoryName}
              </Link>
            </>
          )}

          {subcategorySlug && subcategoryName && (
            <>
              <span className="shrink-0 text-gray-400">/</span>
              <Link href={`/brand/${brandSlug}/${modelSlug}/${categorySlug}/${subcategorySlug}`} className={`hover:text-black transition-colors shrink-0 ${!partItemSlug ? 'text-[var(--color-primary)] font-extrabold' : ''}`}>
                {subcategoryName}
              </Link>
            </>
          )}

          {partItemSlug && partItemName && (
            <>
              <span className="shrink-0 text-gray-400">/</span>
              <span className="text-[var(--color-primary)] font-extrabold shrink-0">
                {partItemName}
              </span>
            </>
          )}
        </nav>

        {/* Title Area - Moved out of the Left Column for alignment */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-4xl font-black text-gray-900 leading-tight tracking-tighter break-words">
            {product.name}
          </h1>
        </div>

        {/* Two Column Layout: Main Content (Left) & Sticky Buy Box (Right) */}
        <div className="flex flex-col lg:flex-row gap-10 items-start pt-2">

          {/* LEFT (MAIN CONTENT - 65%) */}
          <div className="w-full lg:w-[60%] xl:w-[65%] space-y-8 min-w-0">

            {/* Product Gallery Component */}
            <div>
              <ProductGallery images={galleryImages} productName={product.name} />
            </div>

            {/* 3. Specifications & Details (Accordion style look) */}
            <div className="bg-foreground/[0.02] border border-border rounded-3xl overflow-hidden shadow-sm">

              {/* Identification Info */}
              <div className="p-6 md:p-8 space-y-6">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <Settings className="w-5 h-5 text-[var(--color-primary)]" />
                    Alapadatok
                  </h3>

                  {/* Badges removed from here, integrated into grid below */}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:gap-4">
                  {/* Condition (Állapot) block */}
                  <div className="p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3">
                    <Star className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Állapot</div>
                      <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5">{product.condition || "Ismeretlen"}</div>
                    </div>
                  </div>

                  {/* Year / Universal block */}
                  <div className="p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3">
                    {dbPart?.isUniversal ? <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" /> : <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">{dbPart?.isUniversal ? "Típus" : "Évjárat"}</div>
                      <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5 truncate">
                        {dbPart?.isUniversal ? "Univerzális" : (yearString || "-")}
                      </div>
                    </div>
                  </div>

                  {/* Gyári Cikkszám (OE) + Hivatkozási szám */}
                  {dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a" ? (
                    <>
                      {/* B2B: Cikkszám = gyári OE szám(ok) */}
                      {dbPart.oemNumbers && dbPart.oemNumbers.trim() && dbPart.oemNumbers.trim() !== "[]" && (
                        <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2.5 sm:gap-3">
                          <Factory className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Cikkszám (OE)</div>
                            <div className="font-mono text-xs sm:text-sm font-bold text-foreground mt-0.5 tracking-tight break-words select-all leading-snug">
                              {dbPart.oemNumbers}
                            </div>
                          </div>
                        </div>
                      )}
                      {/* B2B: Hivatkozási szám = Iharos rendelési kód (sku) */}
                      <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3">
                        <Hash className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Hivatkozási szám</div>
                          <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5 break-all select-all">
                            {(product.sku || dbPart?.productCode || "-").toUpperCase()}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {product.sku && (
                        <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2.5 sm:gap-3">
                          <Factory className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Gyári Cikkszám</div>
                            <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5 tracking-tight break-all select-all">
                              {product.sku.toUpperCase()}
                            </div>
                          </div>
                        </div>
                      )}
                      <div className={clsx(
                        "p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3",
                        !dbPart.engineCode ? "col-span-2 sm:col-span-1" : "col-span-1"
                      )}>
                        <Hash className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Hivatkozási szám</div>
                          <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5">{dbPart?.productCode || "-"}</div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Engine Code (Motorkód) */}
                  {dbPart.engineCode && (
                    <div className="p-3 sm:p-4 bg-background rounded-2xl border border-border flex items-start gap-2 sm:gap-3 col-span-1">
                      <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-gray-600 uppercase tracking-wider font-bold">Motorkód</div>
                        <div className="font-mono text-sm sm:text-lg font-bold text-foreground mt-0.5">{dbPart.engineCode}</div>
                      </div>
                    </div>
                  )}

                  {/* Dimensions Box Hidden from customers as per request */}
                </div>
              </div>

              <div className="h-px bg-border w-full" />

              {/* Description */}
              {dbPart.description && (
                <>
                  <div className="p-6 md:p-8 space-y-4">
                    <h3 className="text-xl font-bold flex items-center gap-2">
                      <Info className="w-5 h-5 text-[var(--color-primary)]" />
                      Termékleírás
                    </h3>
                    <div className="text-foreground leading-relaxed max-w-none prose prose-p:text-foreground">
                    {/* B2B terméknél: dinamikus fejléc a pontos, keresett autóhoz igazított terméknévvel + alatta a leírás */}
                    {dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a" ? (
                      <>
                        <p className="font-bold mb-4 text-lg uppercase tracking-tight">
                          ELADÓ ÚJ, UTÁNGYÁRTOTT {finalDisplayName.toUpperCase()}
                        </p>
                        <p className="mb-2 text-foreground">
                          Új, utángyártott alkatrész.
                        </p>
                      </>
                    ) : (
                      dbPart.description && dbPart.description.split('\n').map((line, i) => (
                        <p 
                          key={i} 
                          className={i === 0 ? "font-bold mb-6 text-lg uppercase tracking-tight" : "mb-2 text-foreground"}
                        >
                          {isDynamicNaming && i === 0 && contextBrand && contextModel
                            ? (() => {
                                const primaryBrand = brandObj?.name || "";
                                const primaryModel = modelObj?.name || "";
                                let newHeader = line.replace(/\\n/g, '\n');
                                
                                if (primaryBrand && primaryModel) {
                                    const primaryFull = `${primaryBrand} ${primaryModel}`;
                                    if (newHeader.toLowerCase().includes(primaryFull.toLowerCase())) {
                                        const regex = new RegExp(primaryFull.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                        newHeader = newHeader.replace(regex, `${contextBrand.name} ${contextModel.name}`);
                                    } else if (newHeader.toLowerCase().includes(primaryBrand.toLowerCase())) {
                                        const regex = new RegExp(primaryBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                        newHeader = newHeader.replace(regex, contextBrand.name);
                                    }
                                }

                                // NEW: Also replace year range in the description header
                                const yearRegex = /\(\??\d{4}\s*-\s*\??\d{4}\)|\(\??\d{4}-től\)|\(\??\d{4}-ig\)/g;
                                if (yearRegex.test(newHeader)) {
                                    newHeader = newHeader.replace(yearRegex, yearString ? `(${yearString})` : '');
                                }

                                // Fallback if no swap happened
                                if (newHeader === line && !newHeader.toLowerCase().includes(contextBrand.name.toLowerCase())) {
                                    return `ELADÓ GYÁRI ${normalizedCondition === 'USED' || normalizedCondition === 'HASZNÁLT' ? 'HASZNÁLT' : normalizedCondition === 'NEW' || normalizedCondition === 'ÚJ' ? 'ÚJ' : 'FELÚJÍTOTT'} ${contextBrand.name.toUpperCase()} ${contextModel.name.toUpperCase()} ${partItemName?.toUpperCase() || ''} ${yearString ? `(${yearString})` : ''}`;
                                }

                                return newHeader.toUpperCase();
                              })()
                            : line.replace(/\\n/g, '\n')}
                        </p>
                      ))
                    )}

                    {/* Meta-info icons below the text */}
                    <div className="mt-8 pt-6 border-t border-border space-y-4 text-sm italic">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-foreground/[0.03] rounded-lg">
                          <Truck className="w-4 h-4 text-[var(--color-primary)]" />
                        </div>
                        <p className="text-foreground">
                          Szállítási idő:{" "}
                          <span className="font-black">
                            {dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a" ? "2-4 munkanap." : "1-3 munkanap."}
                          </span>
                        </p>
                      </div>
                    </div>
                    </div>
                  </div>
                  <div className="h-px bg-border w-full" />
                </>
              )}

              {/* Compatibility Area */}
              <div className="px-6 pb-6 pt-2 md:px-8 md:pb-8 md:pt-4 bg-foreground/[0.01]">
                <CompatibilityWrapper
                  partId={dbPart.id}
                  brand={originalBrandName}
                  model={originalModelName}
                  yearFrom={dbPart?.yearFrom}
                  yearTo={dbPart?.yearTo}
                  isUniversal={dbPart?.isUniversal}
                />
              </div>
            </div>

          </div>


          {/* RIGHT (STICKY BUY BOX - 35%) */}
          <div className="w-full lg:w-[40%] xl:w-[35%] sticky top-28 self-start z-20 space-y-6">

              {/* Main Buy Box */}
              <div className="bg-white/95 backdrop-blur-sm border border-orange-200/80 rounded-3xl p-6 md:p-8 shadow-[0_20px_48px_-14px_rgba(249,115,22,0.16)] relative overflow-hidden group">
                {/* Background glow on hover */}
                <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                <div className="relative z-10 space-y-6">
                  {/* Price Block */}
                  <div>
                    {(dbPart as any).originalPrice && (dbPart as any).originalPrice > dbPart.priceGross && (
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm text-gray-400 line-through font-medium">
                          {(dbPart as any).originalPrice.toLocaleString('hu-HU')} Ft
                        </span>
                        <span className="text-[10px] bg-red-600 text-white font-black px-2 py-0.5 rounded-full animate-pulse uppercase tracking-wider">
                          -{Math.round((((dbPart as any).originalPrice - dbPart.priceGross) / (dbPart as any).originalPrice) * 100)}% KEDVEZMÉNY
                        </span>
                      </div>
                    )}
                    <span className="text-xs font-bold text-gray-600 uppercase tracking-widest block mb-1">
                      {(dbPart as any).originalPrice && (dbPart as any).originalPrice > dbPart.priceGross ? 'Akciós Vételár' : 'Vételár'}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className={clsx(
                        "text-3xl sm:text-5xl font-black tracking-tight",
                        (dbPart as any).originalPrice && (dbPart as any).originalPrice > dbPart.priceGross ? "text-red-600" : "text-foreground"
                      )}>
                        {product.price.toLocaleString('hu-HU')}
                      </span>
                      <span className={clsx(
                        "text-lg sm:text-xl font-bold",
                        (dbPart as any).originalPrice && (dbPart as any).originalPrice > dbPart.priceGross ? "text-red-600/60" : "text-gray-600"
                      )}>Ft</span>
                    </div>
                  </div>




                  {dbPart.partnerId !== "cc487120-a18a-472b-9fd0-f21a5631da2a" && (
                    <div className="mt-2 text-xs sm:text-sm text-emerald-600 font-bold flex items-center gap-2">
                      <Truck className="w-4 h-4 shrink-0" />
                      Raktárról azonnal szállítjuk
                    </div>
                  )}
                </div>

                <div className="h-px bg-border w-full my-6" />

                {/* Stock & Buy Button */}
                <div className="space-y-4">
                  {dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a" && (
                    <div className="text-xs sm:text-sm text-blue-600 font-bold flex items-center gap-2">
                      <Truck className="w-4 h-4 shrink-0" />
                      Külső raktár
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="text-gray-600">Készleten:</span>
                    <span className="flex items-center gap-2 text-foreground">
                      <span className="relative flex h-3 w-3">
                        {product.quantity > 0 ? (
                          <>
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                          </>
                        ) : (
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                        )}
                      </span>
                      {dbPart.partnerId === "cc487120-a18a-472b-9fd0-f21a5631da2a"
                        ? (product.quantity > 0 ? "Elérhető" : "Elfogyott")
                        : `${remainingOnShelf} darab`}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    <AddToCartButton product={{ ...product, name: cartName }} />
                    
                    {/* Guarantee Badge moved here */}
                    <div className="mt-2 flex items-center justify-center gap-2 text-sm font-bold text-emerald-600 bg-emerald-500/10 py-3 rounded-xl border border-emerald-500/20">
                      <ShieldCheck className="w-5 h-5" /> 14 Nap Pénzvisszafizetési Garancia
                    </div>
                  </div>
                </div>
              </div>

          </div>
        </div>

      </div>

      {/* Related Products Section (Streaming) */}
      <RelatedProductsWrapper 
        productId={dbPart.id} 
        modelId={dbPart.modelId} 
        brandId={dbPart.brandId} 
        brandName={brandName}
        modelName={modelName}
        brandSlug={brandSlug || ""}
        modelSlug={modelSlug || ""}
        contextBrandId={v_make}
        contextModelId={v_model}
      />

      {/* New Full-Width Inquiry Section - Refined Compact Version */}
      <div className="mt-8 mb-12">
        <div className="glass-panel rounded-[2rem] p-6 md:p-10 border-2 border-[var(--color-primary)]/20 relative overflow-hidden group max-w-4xl mx-auto">
          <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/5 to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-xs font-bold mb-4">
              <HelpCircle className="w-3.5 h-3.5" />
              ÜGYFÉLSZOLGÁLAT
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-foreground mb-3">
              Kérdésed van az alkatrésszel kapcsolatban?
            </h2>
            <p className="text-base text-muted leading-relaxed max-w-2xl mb-8">
              <span className="font-bold text-foreground">Kérjük, hivatkozzon a termék hivatkozási számára!</span>
            </p>

                <div className="flex justify-center w-full">
                  <a
                    href="tel:+36706121277"
                    className="flex items-center justify-center gap-2.5 px-10 py-4 bg-gradient-to-r from-orange-600 via-orange-500 to-amber-400 hover:brightness-105 text-white font-bold text-lg rounded-2xl hover:scale-105 transition-all shadow-[0_10px_28px_-6px_rgba(249,115,22,0.5)]"
                  >
                    <Phone className="w-5 h-5" />
                    +36 70 612 1277
                  </a>
                </div>
              </div>
            </div>
          </div>
      </main>
    </div>
  );
}
