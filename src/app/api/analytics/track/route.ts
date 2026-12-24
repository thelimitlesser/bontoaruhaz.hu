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

        const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 5) : [body];
        const validRows: Array<{
            sessionId: string;
            eventType: string;
            path: string;
            channel: string;
            partId: string | null;
        }> = [];

        for (const item of rawEvents) {
            if (!item || typeof item !== "object") continue;
            const sessionId = typeof item.sessionId === "string" ? item.sessionId.slice(0, 64) : "";
            const eventType = typeof item.eventType === "string" ? item.eventType : "";
            const path = typeof item.path === "string" ? item.path.slice(0, 255) : "/";
            const rawChannel = typeof item.channel === "string" ? item.channel : "Közvetlen";
            const channel = ALLOWED_CHANNELS.has(rawChannel) ? rawChannel : "Közvetlen";
            const partId = typeof item.partId === "string" ? item.partId.slice(0, 64) : null;

            if (!sessionId || !ALLOWED_EVENTS.has(eventType) || path.startsWith("/admin")) {
                continue;
            }
            validRows.push({ sessionId, eventType, path, channel, partId });
        }

        if (validRows.length === 0) {
            return new NextResponse(null, { status: 204 });
        }

        if (validRows.length === 1) {
            await prisma.analyticsEvent.create({ data: validRows[0] });
        } else {
            await prisma.analyticsEvent.createMany({ data: validRows });
        }

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        console.error("Analytics track error:", error);
        return new NextResponse(null, { status: 204 });
    }
}
