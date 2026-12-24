"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function getOrCreateSessionId(): string {
    if (typeof window === "undefined") return "";
    let sid = localStorage.getItem("bontoaruhaz-session-id");
    if (!sid) {
        sid = crypto.randomUUID();
        localStorage.setItem("bontoaruhaz-session-id", sid);
    }
    return sid;
}

function detectAndStoreChannel(searchParams: URLSearchParams): string {
    if (typeof window === "undefined") return "Közvetlen";

    const utmSource = (searchParams.get("utm_source") || "").toLowerCase();
    const utmMedium = (searchParams.get("utm_medium") || "").toLowerCase();
    const hasGclid = Boolean(searchParams.get("gclid") || searchParams.get("gbraid") || searchParams.get("wbraid"));
    const referrer = (document.referrer || "").toLowerCase();

    let detected: string | null = null;

    if (
        hasGclid ||
        utmSource.includes("googleads") ||
        utmSource.includes("adwords") ||
        (utmSource.includes("google") && (utmMedium.includes("cpc") || utmMedium.includes("ppc") || utmMedium.includes("paid")))
    ) {
        detected = "Google Ads";
    } else if (
        utmSource.includes("racingbazar") ||
        utmSource.includes("racing-bazar") ||
        referrer.includes("racingbazar")
    ) {
        detected = "Racing Bazár XML";
    } else if (
        referrer.includes("google.") ||
        referrer.includes("bing.") ||
        referrer.includes("duckduckgo.") ||
        referrer.includes("yahoo.") ||
        utmMedium === "organic"
    ) {
        detected = "Organikus keresés";
    }

    if (detected) {
        sessionStorage.setItem("bontoaruhaz-channel", detected);
        return detected;
    }

    const saved = sessionStorage.getItem("bontoaruhaz-channel");
    if (saved) return saved;

    sessionStorage.setItem("bontoaruhaz-channel", "Közvetlen");
    return "Közvetlen";
}

type AnalyticsPayloadItem = {
    sessionId: string;
    eventType: "PAGE_VIEW" | "PRODUCT_VIEW" | "ADD_TO_CART" | "CHECKOUT_START";
    path: string;
    channel: string;
    partId?: string;
};

function isAutomatedClient(): boolean {
    if (typeof window === "undefined" || typeof navigator === "undefined") return true;
    if (navigator.webdriver) return true;
    return /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|whatsapp|telegrambot|preview/i.test(
        navigator.userAgent || ""
    );
}

function sendBeaconPayload(payload: AnalyticsPayloadItem | { events: AnalyticsPayloadItem[] }) {
    if (typeof window === "undefined" || isAutomatedClient()) return;
    const json = JSON.stringify(payload);
    try {
        if (navigator.sendBeacon) {
            const blob = new Blob([json], { type: "application/json" });
            navigator.sendBeacon("/api/analytics/track", blob);
            return;
        }
    } catch {
        // fallback below
    }
    fetch("/api/analytics/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
        keepalive: true,
    }).catch(() => {});
}

export function trackAnalyticsEvent(
    eventType: "PAGE_VIEW" | "PRODUCT_VIEW" | "ADD_TO_CART" | "CHECKOUT_START",
    path?: string,
    partId?: string
) {
    if (typeof window === "undefined" || isAutomatedClient()) return;
    const currentPath = path || window.location.pathname;
    if (currentPath.startsWith("/admin")) return;

    const sessionId = getOrCreateSessionId();
    if (!sessionId) return;
    const channel = sessionStorage.getItem("bontoaruhaz-channel") || "Közvetlen";

    sendBeaconPayload({
        sessionId,
        eventType,
        path: currentPath,
        channel,
        partId,
    });
}

export function AnalyticsTracker() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const lastTrackedRef = useRef<string>("");

    useEffect(() => {
        if (!pathname || pathname.startsWith("/admin") || isAutomatedClient()) return;

        const key = `${pathname}?${searchParams?.toString() || ""}`;
        if (lastTrackedRef.current === key) return;
        lastTrackedRef.current = key;

        const sessionId = getOrCreateSessionId();
        if (!sessionId) return;

        const channel = detectAndStoreChannel(new URLSearchParams(searchParams?.toString() || ""));

        // Batch PAGE_VIEW + semantic funnel event into a single HTTP request (cuts Function invocations in half on product/checkout pages)
        const events: AnalyticsPayloadItem[] = [
            {
                sessionId,
                eventType: "PAGE_VIEW",
                path: pathname,
                channel,
            },
        ];

        if (pathname.startsWith("/product/")) {
            events.push({
                sessionId,
                eventType: "PRODUCT_VIEW",
                path: pathname,
                channel,
            });
        } else if (pathname === "/checkout") {
            events.push({
                sessionId,
                eventType: "CHECKOUT_START",
                path: pathname,
                channel,
            });
        }

        sendBeaconPayload(events.length === 1 ? events[0] : { events });
    }, [pathname, searchParams]);

    return null;
}
