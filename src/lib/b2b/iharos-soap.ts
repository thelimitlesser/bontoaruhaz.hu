/**
 * Iharos & Goller Kft. — Navision SOAP WebService kliens
 *
 * WSDL: http://service.iharosauto.hu:10080/PIKFT.Navision.Iharos.WebServices/ServiceCustOrders.asmx?WSDL
 *
 * Kétlépcsős tranzakciós modell (Iharos IT dokumentáció alapján):
 * 1. `sendIharosModemOrder`: elküldi a tételeket (MRENDEL + SYSINFO).
 *    Visszakapjuk a valós idejű készletet (`Stock`), beszerzési árat (`Unit_x0020_Price`),
 *    várható szállítási dátumot és a `Receive_x0020_Date` tranzakció-azonosítót.
 *    Ha a 2. lépést NEM hívjuk meg, az Iharos rendszere 2 perc után automatikusan törli a rendelést!
 * 2. `confirmIharosModemOrder`: visszaküldi a `Receive_x0020_Date` értéket a `ConfirmModemOrder2`
 *    metódusnak, amely véglegesíti (commit) a rendelést a Navisionben.
 */

import http from "node:http";
import https from "node:https";

const DEFAULT_ENDPOINT =
    "http://service.iharosauto.hu:10080/PIKFT.Navision.Iharos.WebServices/ServiceCustOrders.asmx";

const SOAP_NAMESPACE =
    "http://iharosgol.adsl.datanet.hu:10080/PIKFT.Navision.Iharos.WebServices";

/**
 * Node natív http/https POST kliens.
 * FONTOS: A Node.js global `fetch()` (undici) a WHATWG szabvány miatt TILTJA a 10080-as portot
 * ("Error: bad port" - NAT Slipstreaming védelem), ezért az Iharos :10080 végpontjához
 * kötelező a `node:http` modult használni!
 */
function postSoapRequest(
    endpointUrl: string,
    soapAction: string,
    body: string,
    timeoutMs = 20000
): Promise<{ status: number; ok: boolean; text: string }> {
    return new Promise((resolve, reject) => {
        const u = new URL(endpointUrl);
        const lib = u.protocol === "https:" ? https : http;
        const bodyBuf = Buffer.from(body, "utf-8");

        const req = lib.request(
            {
                hostname: u.hostname,
                port: u.port || (u.protocol === "https:" ? 443 : 80),
                path: u.pathname + u.search,
                method: "POST",
                headers: {
                    "Content-Type": "text/xml; charset=utf-8",
                    "Content-Length": bodyBuf.length,
                    SOAPAction: `"${soapAction}"`,
                },
                timeout: timeoutMs,
            },
            (res) => {
                const chunks: Buffer[] = [];
                res.on("data", (chunk: Buffer) => chunks.push(chunk));
                res.on("end", () => {
                    const status = res.statusCode || 0;
                    resolve({
                        status,
                        ok: status >= 200 && status < 300,
                        text: Buffer.concat(chunks).toString("utf-8"),
                    });
                });
            }
        );

        req.on("timeout", () => {
            req.destroy(new Error("TIMEOUT"));
        });
        req.on("error", reject);
        req.write(bodyBuf);
        req.end();
    });
}

export interface IharosOrderItemInput {
    /** Iharos cikkszám: ARUCSOP + AKOD (pl. "AEMWVW131-L") — ez a Part.sku nálunk */
    itemNo: string;
    /** Rendelt darabszám */
    quantity: number;
    /** Opcionális járműtípus megjegyzés */
    carType?: string;
}

export interface IharosOrderLineResult {
    itemNo: string;
    stock: boolean;
    order: boolean;
    quantity: number;
    unitPrice: number;
    lineNo: number;
    nearestReceiveDate: string;
    orderIdentifier: number;
    carType: string;
}

export interface IharosSendOrderResult {
    success: boolean;
    receiveDate: string;
    deliveryDateYYMMDD: string;
    lines: IharosOrderLineResult[];
    rawSysInfoXml?: string;
    rawResponseXml?: string;
    error?: string;
}

export interface IharosConfirmOrderResult {
    success: boolean;
    confirmed: boolean;
    rawResponseXml?: string;
    error?: string;
}

export interface IharosPlaceOrderResult {
    success: boolean;
    confirmed: boolean;
    dryRun: boolean;
    receiveDate?: string;
    orderIdentifiers: number[];
    lines: IharosOrderLineResult[];
    outOfStockItems: IharosOrderLineResult[];
    error?: string;
}

function getCredentials() {
    const customerNo = process.env.IHAROS_CUSTOMER_NO?.trim();
    const modemIdentifier = process.env.IHAROS_MODEM_IDENTIFIER?.trim();
    const endpoint = process.env.IHAROS_SOAP_URL?.trim() || DEFAULT_ENDPOINT;
    return { customerNo, modemIdentifier, endpoint };
}

export function isIharosSoapConfigured(): boolean {
    const { customerNo, modemIdentifier } = getCredentials();
    return Boolean(customerNo && modemIdentifier);
}

function escapeXml(val: string): string {
    return val
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function unescapeXml(val: string): string {
    return val
        .replace(/&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, ">")
        .replace(/&lt;/g, "<")
        .replace(/&amp;/g, "&");
}

/**
 * Kiszámítja a kért szállítási dátumot YYMMDD formátumban (magyar időzóna szerint).
 * Hétköznap 14:00 előtt a mai/következő munkanap, hétvégén a következő hétfő.
 */
export function getNextDeliveryDateYYMMDD(baseDate = new Date()): string {
    const huFormatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Budapest",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
    const [y, m, d] = huFormatter.format(baseDate).split("-").map(Number);
    const target = new Date(Date.UTC(y, m - 1, d));

    // Ha szombat (6) -> +2 nap (hétfő), ha vasárnap (0) -> +1 nap (hétfő)
    const dow = target.getUTCDay();
    if (dow === 6) target.setUTCDate(target.getUTCDate() + 2);
    else if (dow === 0) target.setUTCDate(target.getUTCDate() + 1);

    const yy = String(target.getUTCFullYear()).slice(-2);
    const mm = String(target.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(target.getUTCDate()).padStart(2, "0");
    return `${yy}${mm}${dd}`;
}

function extractTag(xml: string, tagName: string): string {
    const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
    const match = xml.match(regex);
    return match ? unescapeXml(match[1].trim()) : "";
}

function extractAllBlocks(xml: string, tagName: string): string[] {
    const regex = new RegExp(`<${tagName}\\b[^>]*>[\\s\\S]*?<\\/${tagName}>`, "gi");
    return xml.match(regex) || [];
}

function parseSoapFault(xml: string): string | null {
    const faultString = extractTag(xml, "faultstring") || extractTag(xml, "soap:Text");
    if (faultString) return faultString;
    return null;
}

const MRENDEL_SCHEMA_XML = `
          <xs:element name="MRENDEL">
            <xs:complexType>
              <xs:sequence>
                <xs:element name="Item_x0020_No" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Stock" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="Order" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="AKOD2" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Quantity" type="xs:double" default="0" minOccurs="0" />
                <xs:element name="DATUM" type="xs:string" default="" minOccurs="0" />
                <xs:element name="IDO" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Unit_x0020_Price" type="xs:double" default="0" minOccurs="0" />
                <xs:element name="Line_x0020_No" type="xs:double" default="0" minOccurs="0" />
                <xs:element name="Nearest_x0020_receive_x0020_date" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Order_x0020_Identifier" type="xs:double" default="0" minOccurs="0" />
                <xs:element name="Car_x0020_Type" type="xs:string" default="" minOccurs="0" />
              </xs:sequence>
            </xs:complexType>
          </xs:element>`;

const SYSINFO_SEND_SCHEMA_XML = `
          <xs:element name="SYSINFO">
            <xs:complexType>
              <xs:sequence>
                <xs:element name="HAVIDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="NAPIDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="EXEDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="Customer_x0020_No" type="xs:string" default="" minOccurs="0" />
                <xs:element name="HW_x0020_key_x0020_string" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Modem_x0020_identifier" type="xs:string" default="" minOccurs="0" />
                <xs:element name="DATUM" type="xs:string" default="" minOccurs="0" />
                <xs:element name="IDO" type="xs:string" default="" minOccurs="0" />
                <xs:element name="RENDEL" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="STORNO" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="SZAMLA" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="FRISSIT" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="RENDSZAM" type="xs:string" default="" minOccurs="0" />
                <xs:element name="VER" type="xs:boolean" default="true" minOccurs="0" />
                <xs:element name="HW_x0020_Key_x0020_number" type="xs:string" default="" minOccurs="0" />
              </xs:sequence>
            </xs:complexType>
          </xs:element>`;

const SYSINFO_CONFIRM_SCHEMA_XML = `
          <xs:element name="SYSINFO">
            <xs:complexType>
              <xs:sequence>
                <xs:element name="HAVIDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="NAPIDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="EXEDATUM" type="xs:dateTime" default="0001-01-01T00:00:00.0000000+01:00" minOccurs="0" />
                <xs:element name="Customer_x0020_No" type="xs:string" default="" minOccurs="0" />
                <xs:element name="HW_x0020_key_x0020_string" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Modem_x0020_identifier" type="xs:string" default="" minOccurs="0" />
                <xs:element name="DATUM" type="xs:string" default="" minOccurs="0" />
                <xs:element name="IDO" type="xs:string" default="" minOccurs="0" />
                <xs:element name="RENDEL" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="STORNO" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="SZAMLA" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="FRISSIT" type="xs:boolean" default="false" minOccurs="0" />
                <xs:element name="RENDSZAM" type="xs:string" default="" minOccurs="0" />
                <xs:element name="VER" type="xs:boolean" default="true" minOccurs="0" />
                <xs:element name="HW_x0020_Key_x0020_number" type="xs:string" default="" minOccurs="0" />
                <xs:element name="Receive_x0020_Date" type="xs:string" default="" minOccurs="0" />
              </xs:sequence>
            </xs:complexType>
          </xs:element>`;

/**
 * 1. lépés: SendModemOrder meghívása az Iharos Navision szerver felé.
 * Ha ezt követően NEM hívjuk meg a confirmIharosModemOrder-t, a rendelés 2 perc után automatikusan törlődik.
 */
export async function sendIharosModemOrder(
    items: IharosOrderItemInput[],
    options?: { deliveryDateYYMMDD?: string; timeoutMs?: number }
): Promise<IharosSendOrderResult> {
    const { customerNo, modemIdentifier, endpoint } = getCredentials();
    const deliveryDateYYMMDD = options?.deliveryDateYYMMDD || getNextDeliveryDateYYMMDD();

    if (!customerNo || !modemIdentifier) {
        return {
            success: false,
            receiveDate: "",
            deliveryDateYYMMDD,
            lines: [],
            error: "Hiányoznak az Iharos API hitelesítési adatok (IHAROS_CUSTOMER_NO / IHAROS_MODEM_IDENTIFIER).",
        };
    }

    if (!items.length) {
        return {
            success: false,
            receiveDate: "",
            deliveryDateYYMMDD,
            lines: [],
            error: "Nincs elküldhető Iharos tétel.",
        };
    }

    const mrendelRows = items
        .map(
            (item, idx) => `
          <MRENDEL diffgr:id="MRENDEL${idx + 1}" msdata:rowOrder="${idx}">
            <Item_x0020_No>${escapeXml(item.itemNo.trim())}</Item_x0020_No>
            <Stock>false</Stock>
            <Order>false</Order>
            <AKOD2 />
            <Quantity>${Number(item.quantity) || 1}</Quantity>
            <DATUM />
            <IDO />
            <Unit_x0020_Price>0</Unit_x0020_Price>
            <Line_x0020_No>0</Line_x0020_No>
            <Nearest_x0020_receive_x0020_date />
            <Order_x0020_Identifier>0</Order_x0020_Identifier>
            <Car_x0020_Type>${escapeXml((item.carType || "").slice(0, 30))}</Car_x0020_Type>
          </MRENDEL>`
        )
        .join("");

    const envelope = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <SendModemOrder xmlns="${SOAP_NAMESPACE}">
      <orderDS>
        <xs:schema id="Dbfek" xmlns="" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:msdata="urn:schemas-microsoft-com:xml-msdata">
          <xs:element name="Dbfek" msdata:IsDataSet="true" msdata:Locale="hu-HU">
            <xs:complexType>
              <xs:choice minOccurs="0" maxOccurs="unbounded">${MRENDEL_SCHEMA_XML}${SYSINFO_SEND_SCHEMA_XML}
              </xs:choice>
            </xs:complexType>
          </xs:element>
        </xs:schema>
        <diffgr:diffgram xmlns:msdata="urn:schemas-microsoft-com:xml-msdata" xmlns:diffgr="urn:schemas-microsoft-com:xml-diffgram-v1">
          <Dbfek xmlns="">${mrendelRows}
            <SYSINFO diffgr:id="SYSINFO1" msdata:rowOrder="0">
              <HAVIDATUM>0001-01-01T00:00:00.0000000+01:00</HAVIDATUM>
              <NAPIDATUM>0001-01-01T00:00:00.0000000+01:00</NAPIDATUM>
              <EXEDATUM>0001-01-01T00:00:00.0000000+01:00</EXEDATUM>
              <Customer_x0020_No>${escapeXml(customerNo)}</Customer_x0020_No>
              <Modem_x0020_identifier>${escapeXml(modemIdentifier)}</Modem_x0020_identifier>
              <DATUM>${escapeXml(deliveryDateYYMMDD)}</DATUM>
              <RENDEL>true</RENDEL>
              <STORNO>false</STORNO>
              <SZAMLA>false</SZAMLA>
              <FRISSIT>false</FRISSIT>
              <VER>true</VER>
              <HW_x0020_Key_x0020_number>00000</HW_x0020_Key_x0020_number>
              <Receive_x0020_Date></Receive_x0020_Date>
            </SYSINFO>
          </Dbfek>
        </diffgr:diffgram>
      </orderDS>
      <langCode>HU</langCode>
    </SendModemOrder>
  </soap:Body>
</soap:Envelope>`;

    try {
        const res = await postSoapRequest(
            endpoint,
            `${SOAP_NAMESPACE}/SendModemOrder`,
            envelope,
            options?.timeoutMs ?? 20000
        );
        const xml = res.text;

        const fault = parseSoapFault(xml);
        if (!res.ok || fault) {
            let friendlyError = fault || `Iharos SOAP HTTP hiba (${res.status})`;
            if (fault?.includes("PRIMARY KEY constraint")) {
                friendlyError =
                    "Az Iharos szerver percenként legfeljebb 1 rendelést fogad — várj 1 percet és próbáld újra!";
            } else if (fault?.includes("Communication error")) {
                friendlyError =
                    "Az Iharos szerver 'INFO: Communication error' hibát adott vissza (ellenőrizd a Vevőkód / Modem azonosító beállítást az Iharos IT-val!).";
            }
            return {
                success: false,
                receiveDate: "",
                deliveryDateYYMMDD,
                lines: [],
                rawResponseXml: xml,
                error: friendlyError,
            };
        }

        const mrendelBlocks = extractAllBlocks(xml, "MRENDEL");
        const lines: IharosOrderLineResult[] = mrendelBlocks.map((block) => ({
            itemNo: extractTag(block, "Item_x0020_No"),
            stock: extractTag(block, "Stock").toLowerCase() === "true",
            order: extractTag(block, "Order").toLowerCase() === "true",
            quantity: parseFloat(extractTag(block, "Quantity")) || 0,
            unitPrice: parseFloat(extractTag(block, "Unit_x0020_Price")) || 0,
            lineNo: parseFloat(extractTag(block, "Line_x0020_No")) || 0,
            nearestReceiveDate: extractTag(block, "Nearest_x0020_receive_x0020_date"),
            orderIdentifier: parseFloat(extractTag(block, "Order_x0020_Identifier")) || 0,
            carType: extractTag(block, "Car_x0020_Type"),
        }));

        const sysInfoBlocks = extractAllBlocks(xml, "SYSINFO");
        const sysInfoXml = sysInfoBlocks[0] || "";
        const receiveDate = extractTag(sysInfoXml, "Receive_x0020_Date");

        return {
            success: true,
            receiveDate,
            deliveryDateYYMMDD,
            lines,
            rawSysInfoXml: sysInfoXml,
            rawResponseXml: xml,
        };
    } catch (err: any) {
        return {
            success: false,
            receiveDate: "",
            deliveryDateYYMMDD,
            lines: [],
            error: err?.message === "TIMEOUT"
                ? "Az Iharos szerver nem válaszolt időben (timeout)."
                : `Hálózati hiba az Iharos SOAP hívás közben: ${err?.message || String(err)}`,
        };
    }
}

/**
 * 2. lépés (COMMIT): ConfirmModemOrder2 meghívása a SendModemOrder-ből visszakapott Receive_x0020_Date értékkel.
 * FIGYELEM: Ez a hívás VÉGLEGESÍTI a rendelést az Iharos & Goller Navision rendszerében!
 */
export async function confirmIharosModemOrder(
    receiveDate: string,
    options?: { deliveryDateYYMMDD?: string; timeoutMs?: number }
): Promise<IharosConfirmOrderResult> {
    const { customerNo, modemIdentifier, endpoint } = getCredentials();
    const deliveryDateYYMMDD = options?.deliveryDateYYMMDD || getNextDeliveryDateYYMMDD();

    if (!customerNo || !modemIdentifier) {
        return {
            success: false,
            confirmed: false,
            error: "Hiányoznak az Iharos API hitelesítési adatok.",
        };
    }

    if (!receiveDate) {
        return {
            success: false,
            confirmed: false,
            error: "Hiányzik a Receive_x0020_Date azonosító a rendelés megerősítéséhez.",
        };
    }

    const envelope = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <ConfirmModemOrder2 xmlns="${SOAP_NAMESPACE}">
      <sysinfoDS>
        <xs:schema id="Dbfek" xmlns="" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:msdata="urn:schemas-microsoft-com:xml-msdata">
          <xs:element name="Dbfek" msdata:IsDataSet="true" msdata:Locale="hu-HU">
            <xs:complexType>
              <xs:choice minOccurs="0" maxOccurs="unbounded">${SYSINFO_CONFIRM_SCHEMA_XML}
              </xs:choice>
            </xs:complexType>
          </xs:element>
        </xs:schema>
        <diffgr:diffgram xmlns:msdata="urn:schemas-microsoft-com:xml-msdata" xmlns:diffgr="urn:schemas-microsoft-com:xml-diffgram-v1">
          <Dbfek xmlns="">
            <SYSINFO diffgr:id="SYSINFO1" msdata:rowOrder="0">
              <HAVIDATUM>0001-01-01T00:00:00.0000000+01:00</HAVIDATUM>
              <NAPIDATUM>0001-01-01T00:00:00.0000000+01:00</NAPIDATUM>
              <EXEDATUM>0001-01-01T00:00:00.0000000+01:00</EXEDATUM>
              <Customer_x0020_No>${escapeXml(customerNo)}</Customer_x0020_No>
              <Modem_x0020_identifier>${escapeXml(modemIdentifier)}</Modem_x0020_identifier>
              <DATUM>${escapeXml(deliveryDateYYMMDD)}</DATUM>
              <RENDEL>true</RENDEL>
              <STORNO>false</STORNO>
              <SZAMLA>false</SZAMLA>
              <FRISSIT>false</FRISSIT>
              <VER>true</VER>
              <HW_x0020_Key_x0020_number>00000</HW_x0020_Key_x0020_number>
              <Receive_x0020_Date>${escapeXml(receiveDate)}</Receive_x0020_Date>
            </SYSINFO>
          </Dbfek>
        </diffgr:diffgram>
      </sysinfoDS>
      <langCode>HU</langCode>
    </ConfirmModemOrder2>
  </soap:Body>
</soap:Envelope>`;

    try {
        const res = await postSoapRequest(
            endpoint,
            `${SOAP_NAMESPACE}/ConfirmModemOrder2`,
            envelope,
            options?.timeoutMs ?? 20000
        );
        const xml = res.text;

        const fault = parseSoapFault(xml);
        if (!res.ok || fault) {
            return {
                success: false,
                confirmed: false,
                rawResponseXml: xml,
                error: fault || `Iharos ConfirmModemOrder2 HTTP hiba (${res.status})`,
            };
        }

        const resultTag = extractTag(xml, "ConfirmModemOrder2Result").toLowerCase();
        const confirmed = resultTag === "true";

        return {
            success: confirmed,
            confirmed,
            rawResponseXml: xml,
            error: confirmed ? undefined : "Az Iharos rendszer nem erősítette meg a rendelést (ConfirmModemOrder2Result = false).",
        };
    } catch (err: any) {
        return {
            success: false,
            confirmed: false,
            error: err?.message === "TIMEOUT"
                ? "Az Iharos szerver nem válaszolt időben a megerősítésre (timeout)."
                : `Hálózati hiba az Iharos ConfirmModemOrder2 hívás közben: ${err?.message || String(err)}`,
        };
    }
}

/**
 * Teljes, biztonságos kétlépcsős Iharos rendelésleadás:
 * 1) SendModemOrder -> élő készlet- és ár-ellenőrzés
 * 2) Ha valamelyik tétel nincs készleten (Stock = false), NEM véglegesíti (2 perc múlva törlődik) és hibát ad vissza!
 * 3) Ha minden tétel készleten van és nem dryRun, meghívja a ConfirmModemOrder2-t a véglegesítéshez.
 */
export async function placeIharosOrder(
    items: IharosOrderItemInput[],
    options?: { dryRun?: boolean; deliveryDateYYMMDD?: string }
): Promise<IharosPlaceOrderResult> {
    const dryRun = options?.dryRun ?? process.env.IHAROS_SOAP_DRY_RUN === "true";

    const sendRes = await sendIharosModemOrder(items, {
        deliveryDateYYMMDD: options?.deliveryDateYYMMDD,
    });

    if (!sendRes.success) {
        return {
            success: false,
            confirmed: false,
            dryRun,
            orderIdentifiers: [],
            lines: [],
            outOfStockItems: [],
            error: sendRes.error || "Ismeretlen hiba a SendModemOrder hívásnál.",
        };
    }

    const outOfStockItems = sendRes.lines.filter((l) => !l.stock);
    const orderIdentifiers = Array.from(
        new Set(sendRes.lines.map((l) => l.orderIdentifier).filter((id) => id > 0))
    );

    if (outOfStockItems.length > 0) {
        const missingList = outOfStockItems
            .map((l) => `${l.itemNo}${l.nearestReceiveDate ? ` (várható: ${l.nearestReceiveDate})` : ""}`)
            .join(", ");
        return {
            success: false,
            confirmed: false,
            dryRun,
            receiveDate: sendRes.receiveDate,
            orderIdentifiers,
            lines: sendRes.lines,
            outOfStockItems,
            error: `Az Iharosnál jelenleg nincs készleten a következő tétel(ek): ${missingList}. A rendelés NEM lett véglegesítve!`,
        };
    }

    if (!sendRes.receiveDate) {
        return {
            success: false,
            confirmed: false,
            dryRun,
            orderIdentifiers,
            lines: sendRes.lines,
            outOfStockItems: [],
            error: "Az Iharos nem küldött vissza Receive_x0020_Date tranzakció-azonosítót, így a rendelés nem véglegesíthető.",
        };
    }

    if (dryRun) {
        return {
            success: true,
            confirmed: false,
            dryRun: true,
            receiveDate: sendRes.receiveDate,
            orderIdentifiers,
            lines: sendRes.lines,
            outOfStockItems: [],
        };
    }

    const confirmRes = await confirmIharosModemOrder(sendRes.receiveDate, {
        deliveryDateYYMMDD: sendRes.deliveryDateYYMMDD,
    });

    return {
        success: confirmRes.success,
        confirmed: confirmRes.confirmed,
        dryRun: false,
        receiveDate: sendRes.receiveDate,
        orderIdentifiers,
        lines: sendRes.lines,
        outOfStockItems: [],
        error: confirmRes.error,
    };
}
