/**
 * Központi B2B Partner segédfüggvények (Multi-partner kompatibilis!)
 *
 * Ha a jövőben bármilyen új B2B nagykereskedő (pl. Unix, Bárdi, InterCars stb.)
 * kerül bekötésre, elég egy új PartnerProfile (user.role = 'PARTNER') létrehozása,
 * vagy a partnerId felvétele ide — semmilyen keveredés nem lesz közöttük!
 */

export const IHAROS_PARTNER_ID = "cc487120-a18a-472b-9fd0-f21a5631da2a";

/**
 * Eldönti, hogy az Iharos & Goller B2B termékek megjelenjenek-e a publikus webshopban.
 * - Helyi dev szerveren (NODE_ENV !== 'production') alapból ENGEDÉLYEZVE van.
 * - Élesben (Vercel production) csak akkor látszanak, ha ENABLE_IHAROS_STOREFRONT=true!
 * - Az Admin felületen (Készlet & Raktár, Rendelések) ettől függetlenül mindig láthatók.
 */
export function isIharosStorefrontEnabled(): boolean {
    if (process.env.ENABLE_IHAROS_STOREFRONT === "true") return true;
    if (process.env.ENABLE_IHAROS_STOREFRONT === "false") return false;
    return process.env.NODE_ENV !== "production";
}

export function getStorefrontPartFilter(): { partnerId?: { not: string } } {
    return isIharosStorefrontEnabled() ? {} : { partnerId: { not: IHAROS_PARTNER_ID } };
}

// A saját bontott raktárhoz tartozó partner ID-k (ADMIN profilok)
export const OWN_WAREHOUSE_PARTNER_IDS = new Set([
    "7a0d12f3-f0dc-4063-98e8-4be3e3e63441", // Bontóáruház Saját
    "12c95703-7946-483e-8709-c09de7bd0f37", // Admin 1
    "150b96b9-81e5-4e98-874e-6b5c7f21a464", // Admin 2
]);

/**
 * Igazat ad vissza, ha egy alkatrész külső B2B partnertől származik (nem saját bontott raktár).
 * Több jövőbeli B2B partnerrel is működik keveredés nélkül!
 */
export function isExternalB2BPart(part: {
    partnerId?: string | null;
    partner?: { businessName?: string | null; user?: { role?: string | null } | null } | null;
    condition?: string | null;
} | null | undefined): boolean {
    if (!part) return false;
    if (part.partnerId === IHAROS_PARTNER_ID) return true;
    if (part.partner?.user?.role === "PARTNER") return true;
    if (part.partnerId && !OWN_WAREHOUSE_PARTNER_IDS.has(part.partnerId)) return true;
    return false;
}

/**
 * Visszaadja a külső B2B partner emberi nevét (pl. "Iharos & Goller Kft.")
 */
export function getB2BPartnerName(part: {
    partnerId?: string | null;
    partner?: { businessName?: string | null } | null;
} | null | undefined): string {
    if (!part) return "Külső B2B Partner";
    if (part.partner?.businessName) return part.partner.businessName;
    if (part.partnerId === IHAROS_PARTNER_ID) return "Iharos & Goller Kft.";
    return "Külső B2B Partner";
}
