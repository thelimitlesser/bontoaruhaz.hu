#!/usr/bin/env node
/**
 * Iharos & Goller Kft. B2B Katalógus és Napi Készlet Szinkronizáló Motor
 *
 * Használat:
 *   1. Dry-run (tesztelés írás nélkül, statisztikák):
 *      node scripts/sync-iharos.mjs --dry-run
 *
 *   2. Teszt import (pl. csak Volkswagen, max 50 tétel):
 *      node scripts/sync-iharos.mjs --brand=volkswagen --limit=50
 *
 *   3. Teljes katalógus import + napi készlet/ár szinkron:
 *      node scripts/sync-iharos.mjs --full
 *
 *   4. Csak gyors napi készlet & ár frissítés (nkeszlet.dbf alapján):
 *      node scripts/sync-iharos.mjs --stock-only
 */

import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const IHAROS_PARTNER_ID = "cc487120-a18a-472b-9fd0-f21a5631da2a";
const DEFAULT_IHAROS_DIR = process.env.IHAROS_DB_DIR || "/Users/erdelyipeter/Downloads/IHAROSW";
const DEFAULT_NKESZLET_PATH = process.env.IHAROS_NKESZLET_PATH || "/Users/erdelyipeter/Downloads/iharosnw/nkeszlet.dbf";

// CP852 (Central European DOS) teljes dekóder tábla (0x80 - 0xFF)
const CP852_HIGH = [
  "\u00C7","\u00FC","\u00E9","\u00E2","\u00E4","\u016F","\u0107","\u00E7",
  "\u0142","\u00EB","\u0150","\u0151","\u00EE","\u0179","\u00C4","\u0106",
  "\u00C9","\u0139","\u013A","\u00F4","\u00F6","\u013D","\u013E","\u015A",
  "\u015B","\u00D6","\u00DC","\u0164","\u0165","\u0141","\u00D7","\u010D",
  "\u00E1","\u00ED","\u00F3","\u00FA","\u0104","\u0105","\u017D","\u017E",
  "\u0118","\u0119","\u00AC","\u017A","\u010C","\u015F","\u00AB","\u00BB",
  "\u2591","\u2592","\u2593","\u2502","\u2524","\u00C1","\u00C2","\u011A",
  "\u015E","\u2563","\u2551","\u2557","\u255D","\u017B","\u017C","\u2510",
  "\u2514","\u2534","\u252C","\u251C","\u2500","\u253C","\u0102","\u0103",
  "\u255A","\u2554","\u2569","\u2566","\u2560","\u2550","\u256C","\u00A4",
  "\u0111","\u0110","\u010E","\u00CB","\u010F","\u0147","\u00CD","\u00CE",
  "\u011B","\u2518","\u250C","\u2588","\u2584","\u0162","\u016E","\u2580",
  "\u00D3","\u00DF","\u00D4","\u0143","\u0144","\u0148","\u0160","\u0161",
  "\u0154","\u00DA","\u0155","\u0170","\u00FD","\u00DD","\u0163","\u00B4",
  "\u00AD","\u02DD","\u02DB","\u02C7","\u02D8","\u00A7","\u00F7","\u00B8",
  "\u00B0","\u00A8","\u02D9","\u0171","\u0158","\u0159","\u25A0","\u00A0"
];

function decodeCP852(buf, start, end) {
  let out = "";
  for (let i = start; i < end; i++) {
    const b = buf[i];
    if (b === 0) break;
    out += b < 128 ? String.fromCharCode(b) : CP852_HIGH[b - 128];
  }
  return out.trim();
}

function readDbf(filePath, wantedFields = null) {
  const buf = fs.readFileSync(filePath);
  const numRecords = buf.readUInt32LE(4);
  const headerLen = buf.readUInt16LE(8);
  const recordLen = buf.readUInt16LE(10);
  const numFields = Math.floor((headerLen - 33) / 32);

  const fields = [];
  let pos = 1;
  for (let i = 0; i < numFields; i++) {
    const off = 32 + i * 32;
    let name = "";
    for (let j = 0; j < 11; j++) {
      const ch = buf[off + j];
      if (ch === 0) break;
      name += String.fromCharCode(ch);
    }
    name = name.trim();
    const length = buf[off + 16];
    if (!wantedFields || wantedFields.has(name)) {
      fields.push({ name, pos, length });
    }
    pos += length;
  }

  const rows = [];
  for (let r = 0; r < numRecords; r++) {
    const recOff = headerLen + r * recordLen;
    if (recOff + recordLen > buf.length) break;
    if (buf[recOff] === 42) continue; // deleted record '*'
    const obj = {};
    for (const f of fields) {
      obj[f.name] = decodeCP852(buf, recOff + f.pos, recOff + f.pos + f.length);
    }
    rows.push(obj);
  }
  return rows;
}

function norm(str) {
  if (!str) return "";
  return str
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Kategória + alapértelmezett PannonXP dobozméretek & szállítási díj biztonsági sáv
const ACS_CONFIG = {
  AEM: { categoryId: "interior", subcategoryId: "sc-interior-3", l: 55, w: 30, h: 12, shippingPrice: 3800 },
  LOK: { categoryId: "body-exterior", subcategoryId: "sc-body-2", l: 160, w: 50, h: 45, shippingPrice: 6500 },
  KAR: { categoryId: "body-exterior", subcategoryId: null, l: 120, w: 60, h: 25, shippingPrice: 5500 },
  KAJ: { categoryId: "body-exterior", subcategoryId: null, l: 110, w: 35, h: 20, shippingPrice: 4500 },
  HUT: { categoryId: "body-exterior", subcategoryId: "sc-body-3", l: 90, w: 30, h: 15, shippingPrice: 3800 },
  FSZ: { categoryId: "lights", subcategoryId: "sc-lights-1", l: 50, w: 30, h: 25, shippingPrice: 3800 },
  MUL: { categoryId: "lights", subcategoryId: null, l: 45, w: 25, h: 20, shippingPrice: 3800 },
  IZZ: { categoryId: "lights", subcategoryId: null, l: 15, w: 10, h: 10, shippingPrice: 3200 },
  VTK: { categoryId: "glass", subcategoryId: "sc-glass-3", l: 35, w: 25, h: 20, shippingPrice: 3800 },
  HVI: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 75, w: 50, h: 15, shippingPrice: 4200 },
  HLK: { categoryId: "cooling", subcategoryId: "sc-cooling-2", l: 75, w: 50, h: 15, shippingPrice: 4200 },
  HLE: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 65, w: 35, h: 18, shippingPrice: 4200 },
  FRA: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 35, w: 25, h: 15, shippingPrice: 3800 },
  HLA: { categoryId: "cooling", subcategoryId: "sc-cooling-2", l: 35, w: 25, h: 15, shippingPrice: 3800 },
  HOL: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 30, w: 20, h: 15, shippingPrice: 3800 },
  VKP: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 55, w: 45, h: 15, shippingPrice: 4200 },
  TAR: { categoryId: "cooling", subcategoryId: "sc-cooling-1", l: 30, w: 25, h: 20, shippingPrice: 3800 },
  OTE: { categoryId: "engine", subcategoryId: null, l: 55, w: 35, h: 25, shippingPrice: 4200 },
  ZKI: { categoryId: "locks", subcategoryId: null, l: 25, w: 15, h: 12, shippingPrice: 3500 },
  GRU: { categoryId: "body-other", subcategoryId: null, l: 60, w: 10, h: 10, shippingPrice: 3500 },
  ATL: { categoryId: "body-other", subcategoryId: "sc-body-other-2", l: 65, w: 12, h: 10, shippingPrice: 3500 },
  MUA: { categoryId: "body-other", subcategoryId: null, l: 80, w: 20, h: 10, shippingPrice: 3800 },
  PAT: { categoryId: "body-other", subcategoryId: null, l: 15, w: 10, h: 5, shippingPrice: 2900 },
  EMB: { categoryId: "body-other", subcategoryId: null, l: 20, w: 15, h: 5, shippingPrice: 2900 },
  EAL: { categoryId: "wiring", subcategoryId: null, l: 25, w: 15, h: 10, shippingPrice: 3500 },
  KGY: { categoryId: "ignition", subcategoryId: null, l: 25, w: 15, h: 10, shippingPrice: 3500 },
  KUP: { categoryId: "transmission", subcategoryId: null, l: 35, w: 35, h: 15, shippingPrice: 4200 },
  TOL: { categoryId: "safety", subcategoryId: null, l: 20, w: 15, h: 10, shippingPrice: 3500 },
  AKU: { categoryId: "electric-motor", subcategoryId: null, l: 30, w: 20, h: 22, shippingPrice: 4900 }
};

const GYAR_TO_BRAND = {
  AUD: "audi", BMW: "bmw", CHV: "chevrolet", CHE: "chevrolet", CIT: "citroen", DAC: "dacia",
  DAE: "daewoo", DOD: "dodge", FIA: "fiat", FOR: "ford", HON: "honda",
  HYU: "hyundai", INF: "infiniti", ISU: "isuzu", IVE: "iveco", JAG: "jaguar",
  JEE: "jeep", KIA: "kia", LAD: "lada", LAN: "lancia", LRO: "land-rover", LAR: "land-rover",
  LEX: "lexus", MAZ: "mazda", MB_: "mercedes", MER: "mercedes", MIN: "mini",
  MIT: "mitsubishi", NIS: "nissan", OPE: "opel", PEU: "peugeot", REN: "renault",
  SAA: "saab", SCA: "scania", SEA: "seat", SKO: "skoda", SMA: "smart",
  SUB: "subaru", SUZ: "suzuki", TOY: "toyota", VOL: "volvo", VWW: "volkswagen",
  ALF: "alfa-romeo",
  TES: "tesla", CHR: "chrysler", "MG.": "mg", CUP: "cupra", SAY: "ssangyong",
  BYD: "byd", ROV: "rover", POR: "porsche"
};

const ROMAN_TO_NUM = {
  i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10"
};

function expandTokens(str) {
  const toks = norm(str).split(" ").filter(Boolean);
  const out = new Set();
  for (const t of toks) {
    out.add(t);
    if (ROMAN_TO_NUM[t]) {
      out.add(ROMAN_TO_NUM[t]);
      out.add("mk" + ROMAN_TO_NUM[t]);
    }
    // CRV -> cr v, RAV4 -> rav 4
    if (t === "crv") { out.add("cr"); out.add("v"); }
    if (t === "hrv") { out.add("hr"); out.add("v"); }
    if (t === "br" || t === "new") continue;
  }
  return out;
}

function parseTipus(gknev) {
  let yearFrom = null;
  let yearTo = null;
  let clean = gknev;
  for (const tok of gknev.split(/\s+/)) {
    if (tok.includes("-") && /\d{4}/.test(tok)) {
      const [p1, p2] = tok.split("-");
      const m1 = p1?.match(/^(\d{4})/);
      if (m1) yearFrom = parseInt(m1[1], 10);
      const m2 = p2?.match(/^(\d{4})/);
      if (m2) yearTo = parseInt(m2[1], 10);
      clean = clean.replace(tok, "").trim();
    }
  }
  return { gknev, clean: clean.replace(/\s+/g, " ").trim(), yearFrom, yearTo };
}

function buildModelMatcher(dbModels) {
  const byBrand = new Map();
  for (const m of dbModels) {
    if (!byBrand.has(m.brandId)) byBrand.set(m.brandId, []);
    byBrand.get(m.brandId).push({
      id: m.id,
      name: m.name,
      norm: norm(m.name),
      series: norm(m.series || ""),
      tokens: expandTokens(m.name)
    });
  }

  return function matchModel(brandId, cleanName) {
    if (!brandId || !byBrand.has(brandId)) return null;
    let cn = norm(cleanName);
    // Strip brand prefix
    const brandPrefixes = [
      norm(brandId.replace("-", " ")), "vw", "alfa romeo", "mercedes benz", "mercedes",
      "land rover", "new"
    ];
    for (const pref of brandPrefixes) {
      if (cn.startsWith(pref + " ")) {
        cn = cn.slice(pref.length + 1).trim();
      }
    }
    if (!cn) return null;

    const ihToks = expandTokens(cn);
    const cnWords = cn.split(" ").filter(Boolean);
    const firstWord = cnWords[0];
    // Kiemelt alvázkódok (pl. W204, W211, W906, E46, F30, 6N2)
    const chassisMatch = cn.match(/\b([wcefg]\d{2,3}|906|907|639|168|169|124|203|204|210|211)\b/);

    let bestId = null;
    let bestScore = 0;

    for (const m of byBrand.get(brandId)) {
      let score = 0;
      if (chassisMatch && m.norm.includes(chassisMatch[1])) {
        score += 50;
      }
      let commonCount = 0;
      for (const t of ihToks) {
        if (m.tokens.has(t)) commonCount++;
      }
      if (commonCount === 0 && score === 0) continue;
      score += commonCount * 10;

      const mFirst = m.norm.split(" ")[0] || "";
      if (firstWord && (firstWord === mFirst || m.tokens.has(firstWord))) {
        score += 20;
      } else if (m.series && (firstWord === m.series || cn.includes(m.series))) {
        score += 15;
      } else if (score < 50) {
        continue;
      }

      if (score > bestScore) {
        bestScore = score;
        bestId = m.id;
      }
    }
    return bestScore >= 30 ? bestId : null;
  };
}

// Kizárt árucsoportok (nem autóalkatrész / katalógus / műhely segédanyag)
const EXCLUDED_ACS = new Set(["KAT", "TEL", "MSA", "SZE", "ZZZ", "CSA", "CSK", "BU1"]);

function matchPartItem(acs, anev, partItemsBySub) {
  const n = norm(anev);
  const isBal = /\b(bal|b|bl)\b/.test(n);
  const isJobb = /\b(jobb|j|jb)\b/.test(n);
  const isElso = /\b(elso|e)\b/.test(n);
  const isHatso = /\b(hatso|h)\b/.test(n);

  // 1. Ablakemelő (AEM)
  if (acs === "AEM") {
    if (isBal && isHatso) return { partItemId: "pi-winm-3", subcategoryId: "sc-interior-3", categoryId: "interior" };
    if (isJobb && isHatso) return { partItemId: "pi-winm-4", subcategoryId: "sc-interior-3", categoryId: "interior" };
    if (isJobb) return { partItemId: "pi-winm-2", subcategoryId: "sc-interior-3", categoryId: "interior" };
    return { partItemId: "pi-winm-1", subcategoryId: "sc-interior-3", categoryId: "interior" };
  }

  // 2. Fényszóró (FSZ)
  if (acs === "FSZ") {
    if (n.includes("kodlampa") || n.includes("kodfeny")) {
      return { partItemId: isJobb ? "pi-fog-2" : "pi-fog-1", subcategoryId: "sc-lights-3", categoryId: "lights" };
    }
    if (n.includes("iranyjelzo") || n.includes("index")) {
      return { partItemId: isJobb ? "pi-ind-2" : "pi-ind-1", subcategoryId: "sc-lights-4", categoryId: "lights" };
    }
    return { partItemId: isJobb ? "pi-light-2" : "pi-light-1", subcategoryId: "sc-lights-1", categoryId: "lights" };
  }

  // 3. Műanyag világítótestek - hátsó lámpa, ködlámpa, index, pótféklámpa (MUL)
  if (acs === "MUL") {
    if (n.includes("potfek") || n.includes("3 fek") || n.includes("harmadik")) {
      return { partItemId: "pi-hlight-5", subcategoryId: "sc-lights-2", categoryId: "lights" };
    }
    if (n.includes("kodlampa") || n.includes("kodfeny") || n.includes("kodzaro")) {
      if (isHatso) return { partItemId: "pi-fog-3", subcategoryId: "sc-lights-3", categoryId: "lights" };
      return { partItemId: isJobb ? "pi-fog-2" : "pi-fog-1", subcategoryId: "sc-lights-3", categoryId: "lights" };
    }
    if (n.includes("tukor")) {
      return { partItemId: "pi-ind-4", subcategoryId: "sc-lights-4", categoryId: "lights" };
    }
    if (n.includes("oldal") && (n.includes("iranyjelzo") || n.includes("index") || n.includes("villogo"))) {
      return { partItemId: "pi-ind-3", subcategoryId: "sc-lights-4", categoryId: "lights" };
    }
    if (n.includes("iranyjelzo") || n.includes("index") || n.includes("villogo")) {
      return { partItemId: isJobb ? "pi-ind-2" : "pi-ind-1", subcategoryId: "sc-lights-4", categoryId: "lights" };
    }
    if (n.includes("hatso") || n.includes("lampa")) {
      if (n.includes("belso") || n.includes("csomagter") || n.includes("ajto")) {
        return { partItemId: isJobb ? "pi-hlight-4" : "pi-hlight-3", subcategoryId: "sc-lights-2", categoryId: "lights" };
      }
      return { partItemId: isJobb ? "pi-hlight-2" : "pi-hlight-1", subcategoryId: "sc-lights-2", categoryId: "lights" };
    }
    return { partItemId: isJobb ? "pi-hlight-2" : "pi-hlight-1", subcategoryId: "sc-lights-2", categoryId: "lights" };
  }

  // 4. Visszapillantó tükör (VTK)
  if (acs === "VTK") {
    if (n.includes("tukorlap") || n.includes("uveg")) {
      return { partItemId: "pi-mir-3", subcategoryId: "sc-glass-3", categoryId: "glass" };
    }
    return { partItemId: isJobb ? "pi-mir-2" : "pi-mir-1", subcategoryId: "sc-glass-3", categoryId: "glass" };
  }

  // 5. Hűtőrács (HUT)
  if (acs === "HUT") {
    return { partItemId: "pi-hood-8", subcategoryId: "sc-body-3", categoryId: "body-exterior" };
  }

  // 6. Lökhárító és alkatrészei (LOK)
  if (acs === "LOK") {
    if (n.includes("diszlec")) return { partItemId: "pi-bump-11", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    if (n.includes("vonoszem")) return { partItemId: "pi-bump-12", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    if (n.includes("tarto") || n.includes("konzol")) return { partItemId: "pi-bump-10", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    if (n.includes("racs") && (n.includes("kod") || isBal || isJobb || n.includes("oldal"))) {
      return { partItemId: "pi-bump-6", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    }
    if (n.includes("racs")) return { partItemId: "pi-bump-5", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    if (isHatso) return { partItemId: "pi-bump-3", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
    return { partItemId: "pi-bump-1", subcategoryId: "sc-body-2", categoryId: "body-exterior" };
  }

  // 7. Karosszéria elemek (KAR)
  if (acs === "KAR") {
    if (n.includes("motorvedo") || n.includes("also boritas") || n.includes("haspancel")) {
      return { partItemId: "pi-eng-n-10", subcategoryId: "sc-engine-7", categoryId: "engine" };
    }
    if (n.includes("dobbetet") || n.includes("sarfogo") || n.includes("kerekjarati")) {
      if (isHatso) return { partItemId: isJobb ? "pi-fend-8" : "pi-fend-7", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
      return { partItemId: isJobb ? "pi-fend-6" : "pi-fend-5", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
    }
    if (n.includes("zarhid") || n.includes("homlokfal") || n.includes("huto tarto")) {
      return { partItemId: "pi-lockh-1", subcategoryId: "sc-body-6", categoryId: "body-exterior" };
    }
    if (n.includes("motorhazteto") || n.includes("gephazteto")) {
      if (n.includes("zsaner")) return { partItemId: isJobb ? "pi-hood-3" : "pi-hood-2", subcategoryId: "sc-body-3", categoryId: "body-exterior" };
      if (n.includes("szigetel")) return { partItemId: "pi-hood-5", subcategoryId: "sc-body-3", categoryId: "body-exterior" };
      return { partItemId: "pi-hood-1", subcategoryId: "sc-body-3", categoryId: "body-exterior" };
    }
    if (n.includes("sarvedo")) {
      if (isHatso) return { partItemId: isJobb ? "pi-fend-4" : "pi-fend-3", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
      return { partItemId: isJobb ? "pi-fend-2" : "pi-fend-1", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
    }
    if (n.includes("kuszob")) {
      return { partItemId: isJobb ? "pi-body-7-2" : "pi-body-7-1", subcategoryId: "sc-body-7", categoryId: "body-exterior" };
    }
    if (n.includes("csomagter") && n.includes("ajto")) {
      return { partItemId: "pi-trunk-2", subcategoryId: "sc-body-5", categoryId: "body-exterior" };
    }
    if (n.includes("ajto")) {
      if (isHatso) return { partItemId: isJobb ? "pi-door-7" : "pi-door-3", subcategoryId: "subcat-body-exterior-1000", categoryId: "body-exterior" };
      return { partItemId: isJobb ? "pi-door-5" : "pi-door-1", subcategoryId: "subcat-body-exterior-1000", categoryId: "body-exterior" };
    }
  }

  // 8. Karosszéria javító elemek - sárvédő ív, küszöb (KAJ)
  if (acs === "KAJ") {
    if (n.includes("kuszob")) {
      return { partItemId: isJobb ? "pi-body-7-2" : "pi-body-7-1", subcategoryId: "sc-body-7", categoryId: "body-exterior" };
    }
    if (n.includes("sarvedo") || n.includes("javitoiv") || n.includes("kerekiv")) {
      if (isElso) return { partItemId: isJobb ? "pi-fend-2" : "pi-fend-1", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
      return { partItemId: isJobb ? "pi-fend-4" : "pi-fend-3", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
    }
  }

  // 9. Gázrugó, teleszkóp (GRU)
  if (acs === "GRU") {
    if (n.includes("motorhaz") || n.includes("gephaz")) {
      return { partItemId: "pi-strut-2", subcategoryId: "sc-body-other-3", categoryId: "body-other" };
    }
    return { partItemId: "pi-strut-1", subcategoryId: "sc-body-other-3", categoryId: "body-other" };
  }

  // 10. Ablaktörlők (ATL)
  if (acs === "ATL") {
    if (isHatso) return { partItemId: "pi-wiper-5", subcategoryId: "sc-body-other-2", categoryId: "body-other" };
    return { partItemId: "pi-wiper-4", subcategoryId: "sc-body-other-2", categoryId: "body-other" };
  }

  // 11. Műanyag oldaldíszek (MUA)
  if (acs === "MUA") {
    if (n.includes("kuszob")) return { partItemId: "pi-trim-4", subcategoryId: "sc-body-other-1", categoryId: "body-other" };
    if (n.includes("sarvedo")) return { partItemId: "pi-fend-9", subcategoryId: "sc-body-4", categoryId: "body-exterior" };
    if (isHatso) return { partItemId: "pi-trim-2", subcategoryId: "sc-body-other-1", categoryId: "body-other" };
    return { partItemId: "pi-trim-1", subcategoryId: "sc-body-other-1", categoryId: "body-other" };
  }

  // 12. Patentek (PAT)
  if (acs === "PAT") {
    return { partItemId: "pi-oth-gen-3", subcategoryId: "sc-other-1", categoryId: "other" };
  }

  // 13. Hűtés-fűtés (HVI, HLK, HLE, FRA, VKP, TAR)
  if (acs === "HVI") return { partItemId: "vizhuto", subcategoryId: "sc-cooling-1", categoryId: "cooling" };
  if (acs === "HLK") return { partItemId: "pi-ac-1", subcategoryId: "sc-cooling-2", categoryId: "cooling" };
  if (acs === "HLE") return { partItemId: "pi-turbo-4", subcategoryId: "turbo", categoryId: "engine" };
  if (acs === "FRA") return { partItemId: "pi-heat-2", subcategoryId: "sc-cooling-3", categoryId: "cooling" };
  if (acs === "VKP") {
    if (n.includes("futo") || n.includes("utaster") || n.includes("belt")) {
      return { partItemId: "pi-heat-1", subcategoryId: "sc-cooling-3", categoryId: "cooling" };
    }
    return { partItemId: "pi-cool-2", subcategoryId: "sc-cooling-1", categoryId: "cooling" };
  }
  if (acs === "TAR") {
    if (n.includes("ablakmoso") || n.includes("moso")) {
      return { partItemId: "pi-wiper-6", subcategoryId: "sc-body-other-2", categoryId: "body-other" };
    }
    return { partItemId: "pi-cool-3", subcategoryId: "sc-cooling-1", categoryId: "cooling" };
  }

  // 14. Olajteknő (OTE), Zárak/kilincsek (ZKI), Gyújtáskapcsoló (KGY), Kuplung (KUP)
  if (acs === "OTE") return { partItemId: "pi-lub-1", subcategoryId: "sc-engine-9", categoryId: "engine" };
  if (acs === "ZKI") {
    if (n.includes("belso")) return { partItemId: "pi-lock-6", subcategoryId: "sc-locks-1", categoryId: "locks" };
    if (n.includes("kilincs")) return { partItemId: "pi-lock-5", subcategoryId: "sc-locks-1", categoryId: "locks" };
    if (n.includes("csomagter")) return { partItemId: "pi-trunk-4", subcategoryId: "sc-body-5", categoryId: "body-exterior" };
    if (n.includes("motorhaz")) return { partItemId: "pi-hood-4", subcategoryId: "sc-body-3", categoryId: "body-exterior" };
  }
  if (acs === "KGY") return { partItemId: "pi-ignit-1", subcategoryId: "sc-locks-2", categoryId: "locks" };
  if (acs === "KUP") return { partItemId: "pi-clutch-1", subcategoryId: "sc-trans-3", categoryId: "transmission" };

  return null;
}

// Kizárólag 100%-osan egyértelmű, autós szakmai rövidítések kibontása
// (Minden kétértelmű rövidítést, pl. fény. / el. / áll. szándékosan érintetlenül hagyunk!)
function cleanIharosName(raw) {
  if (!raw) return "";
  let s = raw.replace(/\s+/g, " ").trim();
  const safeReplacements = [
    [/\bkpl\./gi, "komplett"],
    [/\bfűth\./gi, "fűthető"],
    [/\bdomb\./gi, "domború"],
    [/\blökh\./gi, "lökhárító"],
    [/\bállíth\./gi, "állítható"],
    [/\baszf\./gi, "aszférikus"],
    [/\bműa\./gi, "műanyag"],
    [/\bnélk\./gi, "nélkül"],
    [/\bcserélh\./gi, "cserélhető"],
    [/\bbelülr\./gi, "belülről"],
    [/\belektr\./gi, "elektromos"],
    [/\bsárv\./gi, "sárvédő"],
    [/\bködl\./gi, "ködlámpa"],
    [/\bmot\.\s*nélk\./gi, "motor nélkül"],
    [/\bajt\./gi, "ajtós"],
    [/^VTK\b/, "Külső tükör"],
    [/^FSZ\b/, "Fényszóró"],
  ];
  for (const [regex, replacement] of safeReplacements) {
    s = s.replace(regex, replacement);
  }
  return s.replace(/\s+/g, " ").trim();
}

// PannonXP hivatalos díjtáblázat (nettó alapárak a pxp-rates.ts alapján)
const PXP_WEIGHT_RATES = [
  { max: 2.99, price: 2018 },
  { max: 4.99, price: 2232 },
  { max: 9.99, price: 2975 },
  { max: 14.99, price: 3187 },
  { max: 19.99, price: 3506 },
  { max: 29.99, price: 3826 },
  { max: 39.99, price: 4250 },
  { max: 49.99, price: 5845 },
  { max: 59.99, price: 7437 },
  { max: 69.99, price: 7969 },
  { max: 79.99, price: 9031 },
  { max: 89.99, price: 11155 },
  { max: 99.99, price: 12750 },
  { max: 149.99, price: 15936 },
  { max: 499.99, price: 21248 }
];

const PXP_SPECIAL_RATES = {
  csomagterajto: 7437,
  lokharito: 6373,
  lokharito_teher: 8498,
  motor: 21247,
  motorhazteto: 6373,
  oldalajto: 6373,
  ajto: 6373,
  valto: 6905
};

/**
 * Pontos PannonXP csomagtípus, Hossz x Szélesség x Magasság (cm) és egyedi bruttó szállítási díj kalkulátor
 * Térfogatsúly: (Hossz * Szélesség * Magasság) / 6000
 */
function calculateIharosShipping(acs, anev, weightKg, cfg) {
  const n = norm(anev);
  let l = cfg.l;
  let w = cfg.w;
  let h = cfg.h;
  let packageType = "doboz";

  // 1. Pontos méret + egyedi PXP csomagtípus felismerés név alapján
  if (acs === "LOK") {
    const isSmallAccessory = n.includes("diszlec") || n.includes("racs") || n.includes("vonoszem") || n.includes("tarto") || n.includes("konzol") || n.includes("fedel") || n.includes("takaro") || n.includes("koptato") || n.includes("spoiler");
    if (isSmallAccessory) {
      l = 45; w = 20; h = 10;
      packageType = "doboz";
    } else {
      l = 165; w = 55; h = 45;
      packageType = "lokharito";
    }
  } else if (acs === "KAR") {
    if ((n.includes("motorhazteto") || n.includes("gephazteto")) && !n.includes("zsaner") && !n.includes("zar") && !n.includes("szigetel") && !n.includes("bowd")) {
      l = 150; w = 120; h = 15;
      packageType = "motorhazteto";
    } else if (n.includes("csomagter") && n.includes("ajto") && !n.includes("zar") && !n.includes("zsaner") && !n.includes("kilincs")) {
      l = 135; w = 100; h = 25;
      packageType = "csomagterajto";
    } else if (n.includes("ajto") && !n.includes("diszlec") && !n.includes("zar") && !n.includes("kilincs") && !n.includes("zsaner")) {
      l = 125; w = 105; h = 20;
      packageType = "ajto";
    } else if (n.includes("sarvedo")) {
      l = 115; w = 70; h = 25;
      packageType = "doboz";
    } else if (n.includes("dobbetet")) {
      l = 95; w = 55; h = 25;
      packageType = "doboz";
    } else if (n.includes("zarhid") || n.includes("homlokfal")) {
      l = 130; w = 45; h = 20;
      packageType = "doboz";
    } else if (n.includes("motorvedo") || n.includes("haspancel")) {
      l = 100; w = 75; h = 15;
      packageType = "doboz";
    }
  } else if (acs === "KAJ") {
    if (n.includes("kuszob")) {
      l = 165; w = 20; h = 15;
    } else {
      l = 110; w = 45; h = 20;
    }
  }

  // 2. Nettó PXP alapdíj számítása (egyedi csomagtípus vagy max(súly, térfogatsúly))
  let netPxpPrice;
  const volWeight = (l * w * h) / 6000;
  const effectiveWeight = Math.max(weightKg || 1, volWeight);

  if (PXP_SPECIAL_RATES[packageType]) {
    netPxpPrice = PXP_SPECIAL_RATES[packageType];
  } else {
    const rate = PXP_WEIGHT_RATES.find(r => effectiveWeight <= r.max);
    netPxpPrice = rate ? rate.price : 21248;

    // Túlméretes csomag felár (200-299 cm) a PXP pótdíj táblázat szerint
    const maxDim = Math.max(l, w, h);
    if (maxDim >= 200) {
      if (effectiveWeight <= 9.99) netPxpPrice += 1349;
      else if (effectiveWeight <= 19.99) netPxpPrice += 2024;
      else netPxpPrice += 2698;
    }
  }

  // 3. Üzemanyagpótdíj (+15%) + 27% ÁFA, kerekítés 100 Ft-ra (minimum 3800 Ft a kis csomagoknál SMS/UV fedezettel)
  const FUEL_SURCHARGE_MULTIPLIER = 1.15;
  const grossRounded = Math.ceil((netPxpPrice * FUEL_SURCHARGE_MULTIPLIER * 1.27) / 100) * 100;
  const shippingPrice = Math.max(3800, grossRounded);

  return { l, w, h, packageType, shippingPrice };
}

function calcSellingPrice(kiskerNetto) {
  // Alanyi áfamentes formula: (Nettó beszerzés * 1.27 bruttó) * 1.25 (25% árrés), 10 Ft-ra kerekítve
  return Math.round((kiskerNetto * 1.27 * 1.25) / 10) * 10;
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");
  const isStockOnly = args.includes("--stock-only");
  const brandArg = args.find(a => a.startsWith("--brand="))?.split("=")[1] || null;
  const limitArg = parseInt(args.find(a => a.startsWith("--limit="))?.split("=")[1] || "0", 10);

  console.log("=== IHAROS & GOLLER B2B SZINKRONIZÁLÓ ===");
  console.log({ isDryRun, isStockOnly, brandArg, limitArg });

  // 1. Napi készlet & ár beolvasása (nkeszlet.dbf)
  console.log("1. nkeszlet.dbf beolvasása...");
  const nkeszletRows = readDbf(DEFAULT_NKESZLET_PATH, new Set(["AKOD", "KESZLET", "KISKER"]));
  const stockMap = new Map();
  for (const r of nkeszletRows) {
    const kisker = parseFloat(r.KISKER);
    stockMap.set(r.AKOD, {
      inStock: r.KESZLET === "T" && !isNaN(kisker) && kisker > 0,
      kisker: isNaN(kisker) ? 0 : kisker
    });
  }
  console.log(`   -> ${stockMap.size} napi készlet/ár rekord betöltve.`);

  // Gyors napi készlet + ár frissítés mód (meglévő Iharos termékeken)
  if (isStockOnly) {
    const existing = await prisma.part.findMany({
      where: { partnerId: IHAROS_PARTNER_ID },
      select: { id: true, sku: true, stock: true, priceGross: true }
    });
    console.log(`2. Meglévő Iharos termékek ellenőrzése (${existing.length} db)...`);
    let updated = 0;
    let outOfStock = 0;
    let backInStock = 0;

    for (const part of existing) {
      const info = stockMap.get(part.sku || "");
      const targetStock = info?.inStock ? 10 : 0;
      const targetPrice = info?.inStock ? calcSellingPrice(info.kisker) : part.priceGross;

      if (part.stock !== targetStock || (info?.inStock && part.priceGross !== targetPrice)) {
        if (targetStock === 0 && part.stock > 0) outOfStock++;
        if (targetStock > 0 && part.stock === 0) backInStock++;
        if (!isDryRun) {
          await prisma.part.update({
            where: { id: part.id },
            data: { stock: targetStock, priceNet: targetPrice, priceGross: targetPrice }
          });
        }
        updated++;
      }
    }
    console.log(`Kész! Frissítve: ${updated} db (Elfogyott: ${outOfStock}, Újra készleten: ${backInStock})`);
    await prisma.$disconnect();
    return;
  }

  // 2. Adatbázis szótárak betöltése
  console.log("2. Adatbázis márka, modell és kategória szótárak betöltése...");
  const [dbModels, dbPartItems, existingParts] = await Promise.all([
    prisma.vehicleModel.findMany({ select: { id: true, brandId: true, name: true, series: true } }),
    prisma.partItem.findMany({ select: { id: true, subcategoryId: true, name: true } }),
    prisma.part.findMany({
      where: { partnerId: IHAROS_PARTNER_ID },
      select: { id: true, sku: true, stock: true, priceGross: true }
    })
  ]);

  const matchModel = buildModelMatcher(dbModels);
  const partItemsBySub = new Map();
  for (const pi of dbPartItems) {
    if (!partItemsBySub.has(pi.subcategoryId)) partItemsBySub.set(pi.subcategoryId, []);
    partItemsBySub.get(pi.subcategoryId).push(pi);
  }
  const existingByCode = new Map(existingParts.map(p => [p.sku, p]));

  // 3. GKTIPUS.dbf beolvasása
  console.log("3. GKTIPUS.dbf beolvasása...");
  const tipusMap = new Map();
  for (const r of readDbf(path.join(DEFAULT_IHAROS_DIR, "GKTIPUS.dbf"), new Set(["GKKOD", "GKNEV"]))) {
    tipusMap.set(r.GKKOD, parseTipus(r.GKNEV));
  }

  // 4. OEKLKOD.dbf (Gyári OE számok) beolvasása
  console.log("4. OEKLKOD.dbf (gyári OE számok) beolvasása...");
  const oeBySzallkod = new Map();
  const oeklPath = path.join(DEFAULT_IHAROS_DIR, "OEKLKOD.dbf");
  if (fs.existsSync(oeklPath)) {
    const oeklRows = readDbf(oeklPath, new Set(["OEKL", "SZAM", "SZALLKOD"]));
    for (const r of oeklRows) {
      if (r.OEKL === "OE" && r.SZAM && r.SZALLKOD) {
        if (!oeBySzallkod.has(r.SZALLKOD)) oeBySzallkod.set(r.SZALLKOD, []);
        const arr = oeBySzallkod.get(r.SZALLKOD);
        if (arr.length < 15 && !arr.includes(r.SZAM)) arr.push(r.SZAM);
      }
    }
    console.log(`   -> ${oeBySzallkod.size} alkatrészhez találtunk gyári OE számokat.`);
  }

  // 4b. ARUTIP.dbf (Több autótípus kompatibilitás) beolvasása
  console.log("4b. ARUTIP.dbf (kompatibilis járművek) beolvasása...");
  const arutipByCode = new Map();
  const arutipPath = path.join(DEFAULT_IHAROS_DIR, "ARUTIP.dbf");
  if (fs.existsSync(arutipPath)) {
    const arutipRows = readDbf(arutipPath, new Set(["ACS", "AKOD", "GKKOD"]));
    for (const r of arutipRows) {
      const code = r.ACS + r.AKOD;
      if (!code || !r.GKKOD) continue;
      if (!arutipByCode.has(code)) arutipByCode.set(code, new Set());
      const set = arutipByCode.get(code);
      if (set.size < 25) set.add(r.GKKOD); // Max 25 kompatibilis típus / alkatrész a DB sebességéért
    }
    console.log(`   -> ${arutipByCode.size} termékhez betöltve az ARUTIP kompatibilitás.`);
  }

  // 5. ARUK.dbf feldolgozása (1. menet: váltószámok gyűjtése IGKOD alapján; 2. menet: fő termékek)
  console.log("5. ARUK.dbf beolvasása...");
  const arukRows = readDbf(
    path.join(DEFAULT_IHAROS_DIR, "ARUK.dbf"),
    new Set(["ACS", "AKOD", "ANEV", "GKKOD", "ATOR", "MEGSZUNT", "IGKOD", "SULY", "KEPKOD", "EXTRAKEP", "KISKER"])
  );

  const crossRefsByIgkod = new Map();
  const siblingImgByIgkod = new Map();
  for (const r of arukRows) {
    if (r.IGKOD && r.ATOR === "T" && r.AKOD) {
      if (!crossRefsByIgkod.has(r.IGKOD)) crossRefsByIgkod.set(r.IGKOD, []);
      const arr = crossRefsByIgkod.get(r.IGKOD);
      if (arr.length < 10 && !arr.includes(r.AKOD)) arr.push(r.AKOD);
    }
    const sibCode = (r.KEPKOD || r.EXTRAKEP || "").trim();
    if (r.IGKOD && sibCode && r.ACS && !siblingImgByIgkod.has(r.IGKOD)) {
      siblingImgByIgkod.set(r.IGKOD, { acs: r.ACS, code: sibCode });
    }
  }

  const toCreate = [];
  const toUpdate = [];
  const seenFullCodes = new Set();
  let stats = { totalActive: 0, inStockCount: 0, outOfStockCount: 0, excludedAcs: 0, skippedNoImage: 0, skippedUnder5000: 0, matchedBrand: 0, matchedModel: 0, matchedPartItem: 0, universal: 0, skippedBrand: 0 };

  for (const r of arukRows) {
    if (r.MEGSZUNT !== "F") continue;
    const fullCode = r.ACS + r.AKOD;
    if (!fullCode || seenFullCodes.has(fullCode)) continue;
    seenFullCodes.add(fullCode);

    const stockInfo = stockMap.get(fullCode);
    const targetStock = (stockInfo && stockInfo.inStock) ? 10 : 0;
    const kiskerPrice = (stockInfo && stockInfo.kisker > 0) ? stockInfo.kisker : (parseFloat(r.KISKER) || 0);
    if (kiskerPrice <= 0) continue;

    if (EXCLUDED_ACS.has(r.ACS) || (r.ANEV || "").toLowerCase().includes("ld. katalogus")) {
      stats.excludedAcs++;
      continue;
    }

    const sellingPrice = calcSellingPrice(kiskerPrice);
    // 5000 Ft alatti tételeket nem importáljuk
    if (sellingPrice < 5000) {
      stats.skippedUnder5000++;
      continue;
    }

    const ownImgCode = (r.KEPKOD || r.EXTRAKEP || "").trim();
    const sibImg = !ownImgCode && r.IGKOD ? siblingImgByIgkod.get(r.IGKOD) : null;
    const imgAcs = ownImgCode ? r.ACS : (sibImg?.acs || "");
    const imgCode = ownImgCode || (sibImg?.code || "");
    const imageUrl = imgCode && imgAcs
      ? `https://webshop.iharosauto.hu/Images/IH/ARUK/${encodeURIComponent(imgAcs)}/${encodeURIComponent(imgCode)}.JPG`
      : "";

    // Kép nélküli Iharos alkatrészeket NEM importáljuk
    if (!imageUrl) {
      stats.skippedNoImage++;
      continue;
    }

    stats.totalActive++;
    if (targetStock > 0) stats.inStockCount++;
    else stats.outOfStockCount++;

    const gyar = (r.GKKOD || "").slice(0, 3);
    const isUniversal = !r.GKKOD || gyar === "UNI";
    const brandId = isUniversal ? null : (GYAR_TO_BRAND[gyar] || null);

    if (!isUniversal && !brandId) {
      stats.skippedBrand++;
      continue;
    }
    if (brandArg && brandId !== brandArg) continue;

    if (isUniversal) stats.universal++;
    else stats.matchedBrand++;

    const tinfo = tipusMap.get(r.GKKOD) || { clean: "", yearFrom: null, yearTo: null };
    const modelId = brandId ? matchModel(brandId, tinfo.clean) : null;
    if (modelId) stats.matchedModel++;

    const cfg = ACS_CONFIG[r.ACS] || { categoryId: "other", subcategoryId: null, l: 35, w: 25, h: 15, shippingPrice: 3800 };
    const itemMatch = matchPartItem(r.ACS, r.ANEV, partItemsBySub);
    const partItemId = itemMatch?.partItemId || null;
    const categoryId = itemMatch?.categoryId || cfg.categoryId;
    const subcategoryId = itemMatch?.subcategoryId || cfg.subcategoryId;
    if (partItemId) stats.matchedPartItem++;
    const rawWeight = parseFloat(r.SULY);
    const weight = rawWeight > 0 ? Math.max(0.1, Math.round(rawWeight * 100) / 100) : 1.0;
    const shippingSpec = calculateIharosShipping(r.ACS, r.ANEV, weight, cfg);

    const yearSuffix = tinfo.yearFrom && tinfo.yearTo
      ? ` (${tinfo.yearFrom}-${tinfo.yearTo})`
      : tinfo.yearFrom ? ` (${tinfo.yearFrom}-)` : "";
    const modelSuffix = tinfo.clean ? ` - ${tinfo.clean}${yearSuffix}` : "";
    const finalName = `${cleanIharosName(r.ANEV)}${modelSuffix}`.trim();

    // Összefűzzük a gyári OE számokat (OEKLKOD.dbf - a fő AKOD-ra és az összes IGKOD váltószámra is!) + a belső váltószámokat
    const oeSet = new Set();
    for (const oe of (oeBySzallkod.get(r.AKOD) || [])) oeSet.add(oe);
    const crossRefs = crossRefsByIgkod.get(r.IGKOD) || [];
    for (const cr of crossRefs) {
      for (const oe of (oeBySzallkod.get(cr) || [])) oeSet.add(oe);
      oeSet.add(cr);
    }
    const oems = Array.from(oeSet).slice(0, 20);

    const existing = existingByCode.get(fullCode);
    if (existing) {
      if (existing.stock !== targetStock || existing.priceGross !== sellingPrice) {
        toUpdate.push({ id: existing.id, priceNet: sellingPrice, priceGross: sellingPrice, stock: targetStock });
      }
    } else {
      toCreate.push({
        sku: fullCode,
        productCode: null, // productCode kizárólag a saját bontott polcszámoké!
        name: finalName,
        description: "Új, utángyártott alkatrész.",
        priceNet: sellingPrice,
        priceGross: sellingPrice,
        originalPrice: null,
        currency: "HUF",
        vatRate: 27,
        condition: "NEW",
        stock: targetStock,
        weight,
        length: shippingSpec.l,
        width: shippingSpec.w,
        height: shippingSpec.h,
        shippingPrice: shippingSpec.shippingPrice,
        packageType: shippingSpec.packageType,
        isUniversal: false, // Iharos tételek sosem jelenjenek meg minden autónál univerzálisként!
        brandId,
        modelId,
        categoryId,
        subcategoryId,
        partItemId,
        yearFrom: tinfo.yearFrom,
        yearTo: tinfo.yearTo,
        partnerId: IHAROS_PARTNER_ID,
        oemNumbers: oems.join(", "),
        tecdocKTypes: "[]",
        images: imageUrl
      });
    }

    if (limitArg > 0 && toCreate.length + toUpdate.length >= limitArg) break;
  }

  console.log("=== ÖSSZESÍTÉS ===");
  console.log(stats);
  console.log(`Új termékek betöltésre: ${toCreate.length} db | Frissítendő: ${toUpdate.length} db`);

  if (isDryRun) {
    console.log("DRY-RUN mód: nem írtunk az adatbázisba.");
    if (toCreate.length > 0) {
      console.log("Minta (első 3 új tétel):", toCreate.slice(0, 3));
    }
    await prisma.$disconnect();
    return;
  }

  // Batch insert (250-esével a Supabase stabilitásáért)
  const BATCH_SIZE = 250;
  let inserted = 0;
  for (let i = 0; i < toCreate.length; i += BATCH_SIZE) {
    const chunk = toCreate.slice(i, i + BATCH_SIZE);
    const res = await prisma.part.createMany({ data: chunk, skipDuplicates: true });
    inserted += res.count;
    console.log(`   Betöltve: ${inserted} / ${toCreate.length}...`);
  }

  // Kompatibilis járművek (PartCompatibility) feltöltése az új tételekhez az ARUTIP.dbf alapján
  if (toCreate.length > 0 && arutipByCode.size > 0) {
    console.log("6. Kompatibilis járművek (PartCompatibility) feltöltése...");
    const createdSkus = toCreate.map(c => c.sku);
    const createdParts = [];
    for (let i = 0; i < createdSkus.length; i += 5000) {
      const batchSkus = createdSkus.slice(i, i + 5000);
      const batchParts = await prisma.part.findMany({
        where: { partnerId: IHAROS_PARTNER_ID, sku: { in: batchSkus } },
        select: { id: true, sku: true, brandId: true, modelId: true }
      });
      createdParts.push(...batchParts);
    }
    const compatRows = [];
    for (const p of createdParts) {
      const gkkods = arutipByCode.get(p.sku || "");
      if (!gkkods || gkkods.size <= 1) continue;
      const seenModels = new Set(p.modelId ? [p.modelId] : []);
      for (const gk of gkkods) {
        const gPrefix = gk.slice(0, 3);
        const cBrandId = GYAR_TO_BRAND[gPrefix];
        if (!cBrandId) continue;
        const cTipus = tipusMap.get(gk);
        if (!cTipus) continue;
        const cModelId = matchModel(cBrandId, cTipus.clean);
        if (!cModelId || seenModels.has(cModelId)) continue;
        seenModels.add(cModelId);
        compatRows.push({
          partId: p.id,
          brandId: cBrandId,
          modelId: cModelId,
          yearFrom: cTipus.yearFrom,
          yearTo: cTipus.yearTo
        });
      }
    }
    let compatInserted = 0;
    for (let i = 0; i < compatRows.length; i += 500) {
      const chunk = compatRows.slice(i, i + 500);
      const res = await prisma.partCompatibility.createMany({ data: chunk, skipDuplicates: true });
      compatInserted += res.count;
    }
    console.log(`   -> ${compatInserted} db kompatibilis járműkapcsolat létrehozva!`);
  }

  // Updates
  for (const u of toUpdate) {
    await prisma.part.update({
      where: { id: u.id },
      data: { priceNet: u.priceNet, priceGross: u.priceGross, stock: u.stock }
    });
  }

  // Készletről kifogyott tételek lenullázása (amelyek a DB-ben stock > 0, de az nkeszlet.dbf szerint már nincsenek)
  if (!brandArg && limitArg === 0) {
    const outOfStockIds = [];
    for (const part of existingParts) {
      if (part.stock > 0) {
        const info = stockMap.get(part.sku || "");
        if (!info || !info.inStock) {
          outOfStockIds.push(part.id);
        }
      }
    }
    if (outOfStockIds.length > 0) {
      await prisma.part.updateMany({
        where: { id: { in: outOfStockIds } },
        data: { stock: 0 }
      });
      console.log(`   Kifogyott tételek lenullázva (stock=0): ${outOfStockIds.length} db`);
    }
  }

  console.log(`SIKERES SZINKRON! Új tételek: ${inserted} db, Frissítve: ${toUpdate.length} db.`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error("Hiba a szinkronizálás során:", err);
  await prisma.$disconnect();
  process.exit(1);
});
