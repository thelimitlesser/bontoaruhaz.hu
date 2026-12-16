import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const ALLOWED_EVENTS = new Set([
    "PAGE_VIEW",
    "PRODUCT_VIEW",
    "ADD_TO_CART",
    "CHECKOUT_START",
]);

const ALLOWED_CHANNELS = new Set([
    "Google Ads",
    "Racing Bazár XML",
    "Organikus keresés",
    "Közvetlen",
]);

const BOT_REGEX = /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|whatsapp|telegrambot|preview/i;

export async function POST(req: NextRequest) {
    try {
        const ua = req.headers.get("user-agent") || "";
        if (BOT_REGEX.test(ua)) {
            return new NextResponse(null, { status: 204 });
        }

        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object") {
            return new NextResponse(null, { status: 400 });
        }

        const sessionId = typeof body.sessionId === "string" ? body.sessionId.slice(0, 64) : "";
        const eventType = typeof body.eventType === "string" ? body.eventType : "";
        const path = typeof body.path === "string" ? body.path.slice(0, 255) : "/";
        const rawChannel = typeof body.channel === "string" ? body.channel : "Közvetlen";
        const channel = ALLOWED_CHANNELS.has(rawChannel) ? rawChannel : "Közvetlen";
        const partId = typeof body.partId === "string" ? body.partId.slice(0, 64) : null;

        if (!sessionId || !ALLOWED_EVENTS.has(eventType) || path.startsWith("/admin")) {
            return new NextResponse(null, { status: 204 });
        }

        await prisma.analyticsEvent.create({
            data: {
                sessionId,
                eventType,
                path,
                channel,
                partId,
            },
        });

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        console.error("Analytics track error:", error);
        return new NextResponse(null, { status: 204 });
    }
}
