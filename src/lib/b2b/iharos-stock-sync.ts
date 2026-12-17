import zlib from "node:zlib";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { IHAROS_PARTNER_ID } from "@/lib/b2b";

const IHAROS_DAILY_STOCK_ZIP_URL =
    process.env.IHAROS_STOCK_ZIP_URL ||
    "https://iharosauto.hu/download/download.php?file=iharosnw.zip";

export interface IharosStockSyncSummary {
    success: boolean;
    downloadedBytes: number;
    dbfRecords: number;
    dbPartsChecked: number;
    updated: number;
    outOfStock: number;
    backInStock: number;
    priceChanged: number;
    durationMs: number;
    error?: string;
}

/**
 * Alanyi áfamentes eladási ár képlet:
 * Nettó beszerzési ár × 1.27 (bruttó) × 1.25 (25% árrés), kerekítve 10 Ft-ra
 * (így a Billingo 5 Ft-os utánvét kerekítése és a Pannon XP összeg mindig megegyezik).
 */
export function calcIharosSellingPrice(kiskerNetto: number): number {
    return Math.round((kiskerNetto * 1.27 * 1.25) / 10) * 10;
}

/**
 * Megbízható, külső függőség nélküli ZIP kicsomagoló (Central Directory alapján),
 * megkeresi az első `.dbf` fájlt (pl. `nkeszlet.dbf`) és Buffer-ként visszaadja.
 */
function extractDbfFromZip(zipBuf: Buffer): { fileName: string; data: Buffer } {
    // End of Central Directory (EOCD) aláírás keresése hátulról: 0x06054b50
    const minEocdOffset = Math.max(0, zipBuf.length - 65557);
    let eocdOffset = -1;
    for (let i = zipBuf.length - 22; i >= minEocdOffset; i--) {
        if (zipBuf.readUInt32LE(i) === 0x06054b50) {
            eocdOffset = i;
            break;
        }
    }
    if (eocdOffset === -1) {
        throw new Error("Érvénytelen ZIP fájl: nem található Central Directory (EOCD).");
    }

    const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
    let cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

    for (let i = 0; i < totalEntries; i++) {
        if (zipBuf.readUInt32LE(cdOffset) !== 0x02014b50) {
            throw new Error("Sérült ZIP Central Directory bejegyzés.");
        }

        const compressionMethod = zipBuf.readUInt16LE(cdOffset + 10);
        const compressedSize = zipBuf.readUInt32LE(cdOffset + 20);
        const fileNameLength = zipBuf.readUInt16LE(cdOffset + 28);
        const extraLength = zipBuf.readUInt16LE(cdOffset + 30);
        const commentLength = zipBuf.readUInt16LE(cdOffset + 32);
        const localHeaderOffset = zipBuf.readUInt32LE(cdOffset + 42);

        const fileName = zipBuf
            .subarray(cdOffset + 46, cdOffset + 46 + fileNameLength)
            .toString("utf-8");

        if (fileName.toLowerCase().endsWith("nkeszlet.dbf")) {
            if (zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
                throw new Error("Sérült ZIP Local File Header.");
            }
            const lfhNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
            const lfhExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
            const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
            const compressedData = zipBuf.subarray(dataStart, dataStart + compressedSize);

            if (compressionMethod === 0) {
                return { fileName, data: Buffer.from(compressedData) };
            } else if (compressionMethod === 8) {
                return { fileName, data: zlib.inflateRawSync(compressedData) };
            } else {
                throw new Error(`Nem támogatott ZIP tömörítési mód: ${compressionMethod}`);
            }
        }

        cdOffset += 46 + fileNameLength + extraLength + commentLength;
    }

    throw new Error("Nem található .dbf fájl az iharosnw.zip archívumban.");
}

/**
 * Villámgyors DBF olvasó kifejezetten az `nkeszlet.dbf` (AKOD, KESZLET, KISKER) mezőire.
 */
function parseNkeszletDbf(buf: Buffer): Map<string, { inStock: boolean; kisker: number }> {
    if (buf.length < 32) {
        throw new Error("Túl rövid / érvénytelen DBF fájl.");
    }

    const numRecords = buf.readUInt32LE(4);
    const headerLen = buf.readUInt16LE(8);
    const recordLen = buf.readUInt16LE(10);

    let akodField: { offset: number; length: number } | null = null;
    let keszletField: { offset: number; length: number } | null = null;
    let kiskerField: { offset: number; length: number } | null = null;

    let pos = 32;
    let fieldOffset = 1; // 1. bájt a törlésjelző (0x20 vagy 0x2A)
    while (pos < headerLen && buf[pos] !== 0x0d) {
        const rawName = buf.subarray(pos, pos + 11).toString("ascii");
        const nullIdx = rawName.indexOf("\0");
        const name = (nullIdx >= 0 ? rawName.slice(0, nullIdx) : rawName).trim().toUpperCase();
        const length = buf[pos + 16];

        if (name === "AKOD") akodField = { offset: fieldOffset, length };
        else if (name === "KESZLET") keszletField = { offset: fieldOffset, length };
        else if (name === "KISKER") kiskerField = { offset: fieldOffset, length };

        fieldOffset += length;
        pos += 32;
    }

    if (!akodField || !keszletField || !kiskerField) {
        throw new Error("Az nkeszlet.dbf nem tartalmazza a kötelező AKOD, KESZLET, KISKER mezőket.");
    }

    const stockMap = new Map<string, { inStock: boolean; kisker: number }>();

    for (let i = 0; i < numRecords; i++) {
        const recStart = headerLen + i * recordLen;
        if (recStart + recordLen > buf.length) break;
        if (buf[recStart] === 0x2a) continue; // Törölt rekord kihagyása

        const akod = buf
            .subarray(recStart + akodField.offset, recStart + akodField.offset + akodField.length)
            .toString("latin1")
            .trim();
        if (!akod) continue;

        const keszletRaw = buf
            .subarray(
                recStart + keszletField.offset,
                recStart + keszletField.offset + keszletField.length
            )
            .toString("ascii")
            .trim()
            .toUpperCase();

        const kiskerRaw = buf
            .subarray(
                recStart + kiskerField.offset,
                recStart + kiskerField.offset + kiskerField.length
            )
            .toString("ascii")
            .trim();

        const kisker = parseFloat(kiskerRaw);
        const inStock = (keszletRaw === "T" || keszletRaw === "Y") && !Number.isNaN(kisker) && kisker > 0;

        stockMap.set(akod, {
            inStock,
            kisker: Number.isNaN(kisker) ? 0 : kisker,
        });
    }

    return stockMap;
}

/**
 * Letölti az Iharos 30 percenként frissülő `iharosnw.zip` fájlját, és batch SQL-lel
 * villámgyorsan szinkronizálja a meglévő Iharos alkatrészek készletét és eladási árát.
 */
export async function syncIharosDailyStock(): Promise<IharosStockSyncSummary> {
    const startedAt = Date.now();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
        const res = await fetch(IHAROS_DAILY_STOCK_ZIP_URL, {
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; BontoaruhazStockSync/1.0)",
                Accept: "*/*",
            },
            signal: controller.signal,
            cache: "no-store",
        });
        clearTimeout(timer);

        if (!res.ok) {
            throw new Error(`Sikertelen iharosnw.zip letöltés (HTTP ${res.status})`);
        }

        const zipBuf = Buffer.from(await res.arrayBuffer());
        const { data: dbfBuf } = extractDbfFromZip(zipBuf);
        const stockMap = parseNkeszletDbf(dbfBuf);

        // Biztonsági fék: ha gyanúsan kevés rekord jött (pl. hibás / üres fájl), NE nullázzuk a készletet!
        if (stockMap.size < 1000) {
            throw new Error(
                `Biztonsági leállás: az nkeszlet.dbf csak ${stockMap.size} rekordot tartalmaz (elvárt: > 1000).`
            );
        }

        const existingParts = await prisma.part.findMany({
            where: { partnerId: IHAROS_PARTNER_ID },
            select: { id: true, sku: true, stock: true, priceGross: true },
        });

        const updates: { id: string; stock: number; price: number }[] = [];
        let outOfStock = 0;
        let backInStock = 0;
        let priceChanged = 0;

        for (const part of existingParts) {
            const info = stockMap.get(part.sku || "");
            const targetStock = info?.inStock ? 10 : 0;
            const targetPrice = info?.inStock ? calcIharosSellingPrice(info.kisker) : part.priceGross;

            const stockDiff = part.stock !== targetStock;
            const priceDiff = Boolean(info?.inStock && part.priceGross !== targetPrice);

            if (stockDiff || priceDiff) {
                if (targetStock === 0 && part.stock > 0) outOfStock++;
                if (targetStock > 0 && part.stock === 0) backInStock++;
                if (priceDiff) priceChanged++;

                updates.push({
                    id: part.id,
                    stock: targetStock,
                    price: targetPrice,
                });
            }
        }

        // Gyors, 500-as kötegelt SQL frissítés (21 000+ termékre is < 2 mp!)
        const BATCH_SIZE = 500;
        for (let i = 0; i < updates.length; i += BATCH_SIZE) {
            const batch = updates.slice(i, i + BATCH_SIZE);
            const values = batch.map(
                (u) => Prisma.sql`(${u.id}, ${u.stock}::int, ${u.price}::int)`
            );

            await prisma.$executeRaw`
                UPDATE "Part" AS p
                SET
                    "stock" = v.stock,
                    "priceNet" = v.price,
                    "priceGross" = v.price,
                    "updatedAt" = NOW()
                FROM (VALUES ${Prisma.join(values)}) AS v(id, stock, price)
                WHERE p."id" = v.id
            `;
        }

        return {
            success: true,
            downloadedBytes: zipBuf.length,
            dbfRecords: stockMap.size,
            dbPartsChecked: existingParts.length,
            updated: updates.length,
            outOfStock,
            backInStock,
            priceChanged,
            durationMs: Date.now() - startedAt,
        };
    } catch (err: any) {
        clearTimeout(timer);
        return {
            success: false,
            downloadedBytes: 0,
            dbfRecords: 0,
            dbPartsChecked: 0,
            updated: 0,
            outOfStock: 0,
            backInStock: 0,
            priceChanged: 0,
            durationMs: Date.now() - startedAt,
            error: err?.message || String(err),
        };
    }
}
