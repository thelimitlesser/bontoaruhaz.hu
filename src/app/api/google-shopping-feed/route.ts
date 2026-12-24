import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getProductUrl } from '@/utils/slug';
import { IHAROS_PARTNER_ID, isIharosStorefrontEnabled } from '@/lib/b2b';

export const revalidate = 14400; // Cache feed for 4 hours

function escapeXml(unsafe: string): string {
    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

export async function GET() {
    const baseUrl = 'https://www.bontoaruhaz.hu';

    try {
        const partSelect = {
            id: true,
            name: true,
            description: true,
            priceGross: true,
            priceNet: true,
            stock: true,
            sku: true,
            condition: true,
            images: true,
            VehicleBrand: { select: { name: true } },
            VehicleModel: { select: { name: true } }
        };

        // Saját bontott alkatrészek mindig elsőbbséggel elöl, majd a maradék helyre jönnek a képpel rendelkező B2B tételek
        const ownParts = await prisma.part.findMany({
            where: {
                stock: { gt: 0 },
                partnerId: { not: IHAROS_PARTNER_ID },
                images: { notIn: ['', '[]'] }
            },
            select: partSelect,
            orderBy: { createdAt: 'desc' },
            take: 5000
        });

        const remaining = Math.max(0, 5000 - ownParts.length);
        const b2bParts = (remaining > 0 && isIharosStorefrontEnabled()) ? await prisma.part.findMany({
            where: {
                stock: { gt: 0 },
                partnerId: IHAROS_PARTNER_ID,
                images: { notIn: ['', '[]'] } // Google Merchant Center csak képpel rendelkező terméket fogad el!
            },
            select: partSelect,
            orderBy: { createdAt: 'desc' },
            take: remaining
        }) : [];

        const parts = [...ownParts, ...b2bParts];

        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
        xml += `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n`;
        xml += `<channel>\n`;
        xml += `  <title>Bontóáruház Termékek</title>\n`;
        xml += `  <link>${baseUrl}</link>\n`;
        xml += `  <description>Gyári bontott autóalkatrészek garanciával</description>\n`;

        for (const part of parts) {
            const productPath = getProductUrl({
                id: part.id,
                name: part.name,
                brandName: part.VehicleBrand?.name,
                modelName: part.VehicleModel?.name,
                sku: part.sku
            });
            const link = `${baseUrl}${productPath}`;

            // Build main title with brand & model if available
            let title = part.name;
            if (part.VehicleBrand?.name) {
                if (part.VehicleModel?.name) {
                    title += ` - ${part.VehicleBrand.name} ${part.VehicleModel.name}`;
                } else {
                    title += ` - ${part.VehicleBrand.name}`;
                }
            }

            let description = part.description || part.name;
            if (part.sku) {
                description += ` | Cikkszám: ${part.sku}`;
            }

            // Image URL
            let imageUrl = '';
            if (part.images && typeof part.images === 'string') {
                const imgList = part.images.split(',').filter(Boolean);
                if (imgList.length > 0) imageUrl = imgList[0];
            } else if (part.images && Array.isArray(part.images) && part.images.length > 0) {
                const img = part.images[0];
                imageUrl = typeof img === 'string' ? img : (img?.url || '');
            }
            if (imageUrl && !imageUrl.startsWith('http')) {
                imageUrl = `${baseUrl}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
            }

            const price = Math.round(Number(part.priceGross || part.priceNet || 0));

            xml += `  <item>\n`;
            xml += `    <g:id>${escapeXml(part.id)}</g:id>\n`;
            xml += `    <g:title>${escapeXml(title)}</g:title>\n`;
            xml += `    <g:description>${escapeXml(description)}</g:description>\n`;
            xml += `    <g:link>${escapeXml(link)}</g:link>\n`;
            if (imageUrl) {
                xml += `    <g:image_link>${escapeXml(imageUrl)}</g:image_link>\n`;
            }
            xml += `    <g:availability>${part.stock > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>\n`;
            xml += `    <g:price>${price} HUF</g:price>\n`;
            const gCondition = (part.condition || "USED").toUpperCase() === "NEW" ? "new" : "used";
            xml += `    <g:condition>${gCondition}</g:condition>\n`;
            if (part.VehicleBrand?.name) {
                xml += `    <g:brand>${escapeXml(part.VehicleBrand.name)}</g:brand>\n`;
            }
            if (part.sku) {
                xml += `    <g:mpn>${escapeXml(part.sku)}</g:mpn>\n`;
            }
            xml += `    <g:google_product_category>Vehicles &amp; Parts &gt; Vehicle Parts &amp; Accessories</g:google_product_category>\n`;
            xml += `  </item>\n`;
        }

        xml += `</channel>\n`;
        xml += `</rss>`;

        return new NextResponse(xml, {
            headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, s-maxage=14400, stale-while-revalidate=86400'
            }
        });
    } catch (error: any) {
        console.error('Google Shopping Feed Generation Error:', error);
        return new NextResponse(`Error generating feed: ${error?.message || error}`, { status: 500 });
    }
}
