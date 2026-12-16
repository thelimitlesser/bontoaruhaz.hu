import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidateTag } from "next/cache";
import { syncIharosDailyStock } from "@/lib/b2b/iharos-stock-sync";

// Vercel Pro: legfeljebb 60 mp-et adunk a teljes letöltés + batch DB frissítéshez
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    try {
        await headers();

        const authHeader = request.headers.get("authorization");
        if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
            return new NextResponse("Unauthorized", { status: 401 });
        }

        const summary = await syncIharosDailyStock();

        if (!summary.success) {
            console.error("CRON Iharos Stock Sync failed:", summary.error);
            return NextResponse.json(summary, { status: 500 });
        }

        if (summary.updated > 0) {
            try {
                revalidateTag("parts", "max");
                revalidateTag("products", "max");
                revalidateTag("search", "max");
            } catch (revalErr) {
                console.warn("Cache revalidation warning after Iharos stock sync:", revalErr);
            }
        }

        return NextResponse.json({
            message: `Iharos készlet- és árszinkron kész (${summary.updated}/${summary.dbPartsChecked} frissítve, ${summary.durationMs} ms).`,
            ...summary,
        });
    } catch (error: any) {
        console.error("CRON Iharos Stock Sync Error:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
