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

function sendBeaconEvent(payload: {
    sessionId: string;
    eventType: "PAGE_VIEW" | "PRODUCT_VIEW" | "ADD_TO_CART" | "CHECKOUT_START";
    path: string;
    channel: string;
    partId?: string;
}) {
    if (typeof window === "undefined") return;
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
    if (typeof window === "undefined") return;
    const currentPath = path || window.location.pathname;
    if (currentPath.startsWith("/admin")) return;

    const sessionId = getOrCreateSessionId();
    if (!sessionId) return;
    const channel = sessionStorage.getItem("bontoaruhaz-channel") || "Közvetlen";

    sendBeaconEvent({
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
        if (!pathname || pathname.startsWith("/admin")) return;

        const key = `${pathname}?${searchParams?.toString() || ""}`;
        if (lastTrackedRef.current === key) return;
        lastTrackedRef.current = key;

        const sessionId = getOrCreateSessionId();
        if (!sessionId) return;

        const channel = detectAndStoreChannel(new URLSearchParams(searchParams?.toString() || ""));

        // Always record PAGE_VIEW
        sendBeaconEvent({
            sessionId,
            eventType: "PAGE_VIEW",
            path: pathname,
            channel,
        });

        // Also record semantic funnel events cleanly
        if (pathname.startsWith("/product/")) {
            sendBeaconEvent({
                sessionId,
                eventType: "PRODUCT_VIEW",
                path: pathname,
                channel,
            });
        } else if (pathname === "/checkout") {
            sendBeaconEvent({
                sessionId,
                eventType: "CHECKOUT_START",
                path: pathname,
                channel,
            });
        }
    }, [pathname, searchParams]);

    return null;
}
