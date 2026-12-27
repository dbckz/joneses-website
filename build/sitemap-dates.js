/**
 * Vite plugin: dates each page in the sitemap by when it last changed. The
 * site rebuilds daily, so a page that matches the live one keeps its live date.
 */

import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';

const today = () => new Date().toISOString().split('T')[0];

async function live(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.text();
}

/**
 * @param {string} sitemap - Sitemap with __BUILD_DATE__ for each page's date
 * @param {(path: string) => string} built - The new HTML of a page
 */
export async function dateSitemap(sitemap, built, fetchLive = live) {
    const origin = new URL(/<loc>([^<]+)</.exec(sitemap)[1]).origin;
    const old = await fetchLive(`${origin}/sitemap.xml`).catch(() => '');
    const oldDates = Object.fromEntries([...old.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([\d-]+)</g)].map(m => [m[1], m[2]]));

    const parts = await Promise.all(sitemap.split(/(?<=<\/url>)/).map(async entry => {
        const url = /<loc>([^<]+)</.exec(entry)?.[1];
        if (!url) return entry;
        const same = oldDates[url] && await fetchLive(url).then(html => html === built(new URL(url).pathname), () => false);
        return entry.replace('__BUILD_DATE__', same ? oldDates[url] : today());
    }));
    return parts.join('');
}

export default function sitemapDates(dist) {
    return {
        name: 'sitemap-dates',
        apply: 'build',
        closeBundle: {
            order: 'post', // after the CSS is inlined, so the HTML is final
            sequential: true,
            async handler() {
                const file = resolve(dist, 'sitemap.xml');
                const dated = await dateSitemap(readFileSync(file, 'utf-8'), path => readFileSync(resolve(dist, `.${path}index.html`), 'utf-8'));
                writeFileSync(file, dated);
                console.log(`[sitemap-dates] ${[...dated.matchAll(/<lastmod>([\d-]+)</g)].map(m => m[1]).join(', ')}`);
            },
        },
    };
}
