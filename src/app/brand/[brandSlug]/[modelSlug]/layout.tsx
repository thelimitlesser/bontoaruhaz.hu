export const revalidate = 3600;
import { Metadata } from 'next'
import { getBrandAndModelBySlugAction } from '@/app/actions/vehicle'

export async function generateMetadata({ params }: { params: Promise<{ brandSlug: string; modelSlug: string }> }): Promise<Metadata> {
    const { brandSlug, modelSlug } = await params
    const { brand, model } = await getBrandAndModelBySlugAction(brandSlug, modelSlug);

    if (!brand || !model) return { title: 'Modell nem található' }

    const title = `${brand.name} ${model.name} bontott alkatrészek - BONTÓÁRUHÁZ`
    const description = `Keress és rendelj bontott alkatrészeket ${brand.name} ${model.name} típushoz. Motor, váltó, karosszéria és egyéb alkatrészek garanciával, azonnal raktárról.`

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            type: 'website',
            images: brand.logo ? [{ url: brand.logo }] : [],
        },
    }
}

export default function ModelLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>
}
