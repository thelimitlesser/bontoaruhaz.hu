import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: ['/admin/', '/api/', '/auth/', '/profile/', '/login', '/register', '/checkout', '/orders'],
            },
            {
                // Aggressive scrapers, bulk AI training crawlers and third-party SEO audit bots that drain CPU & CDN bandwidth
                // (Live AI search/shopping bots like ChatGPT-User, OAI-SearchBot, PerplexityBot, Googlebot stay allowed)
                userAgent: [
                    'AhrefsBot',
                    'SemrushBot',
                    'MJ12bot',
                    'DotBot',
                    'PetalBot',
                    'DataForSeoBot',
                    'Bytespider',
                    'Amazonbot',
                    'ClaudeBot',
                    'CCBot',
                    'GPTBot',
                    'Google-Extended',
                    'Baiduspider',
                    'YandexBot',
                    'Sogou',
                    'SeekportBot'
                ],
                disallow: ['/'],
            }
        ],
        sitemap: 'https://www.bontoaruhaz.hu/sitemap.xml',
    }
}
