/**
 * Vite plugin: gives each gig its own page at /gigs/<date>-<town>/.
 *
 * Links to a gig have to outlast changes on Bandsintown, so the site publishes
 * a record of its gig pages and every build starts from the live one:
 *   - a gig that has happened keeps its page
 *   - a gig whose date or town changes moves, and its old address redirects
 *   - a gig taken off Bandsintown keeps a page saying it is no longer listed
 * The venue isn't in the address, so renaming it there changes nothing.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { loadGigs } from './gig-data.js';
import { escapeHtml, generateGigStructuredData, isPastGig, jsonLd, parseDate, safeUrl, SITE, streetOf, toSortable } from './gig-utils.js';

export const RECORD = '/gigs/pages.json';

const slug = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const pathsById = pages => Object.fromEntries(Object.entries(pages).map(([id, page]) => [id, page.path]));

/**
 * Work out the page for every gig, starting from those already published.
 * Gigs that were over before gig pages existed don't get one.
 *
 * @returns {Record<string, {path: string, was: string[], gone: boolean, Date: string, Venue: string, Location: string}>}
 */
export function planPages(gigs, record = {}) {
    const listed = gigs.filter(g => g['Id'] && (record[g['Id']] || !isPastGig(g['Date'])));
    const base = gig => `/gigs/${toSortable(gig['Date'])}-${slug(gig['Location'] || gig['Venue'])}`;
    const settled = gig => record[gig['Id']]?.path.startsWith(base(gig));
    const taken = new Set(listed.filter(settled).map(g => record[g['Id']].path));
    const pages = {};

    for (const gig of listed) {
        const old = record[gig['Id']];
        let path = old?.path;
        if (!settled(gig)) {
            path = [`${base(gig)}/`, `${base(gig)}-${slug(gig['Venue'])}/`, `${base(gig)}-${gig['Id']}/`].find(p => !taken.has(p));
            taken.add(path);
        }
        const was = [...(old?.was || []), old?.path].filter(p => p && p !== path);
        pages[gig['Id']] = { path, was: [...new Set(was)], gone: false, 'Date': gig['Date'], 'Venue': gig['Venue'], 'Location': gig['Location'] };
    }

    for (const [id, old] of Object.entries(record)) {
        if (pages[id] || taken.has(old.path)) continue; // still listed, or listed again under a new id
        pages[id] = { ...old, gone: old.gone || !isPastGig(old['Date']) };
        taken.add(old.path);
    }

    for (const page of Object.values(pages)) page.was = page.was.filter(p => !taken.has(p));
    return pages;
}

const longDate = date => parseDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
const shortDate = date => parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');

/** "19:30" to "7:30pm" */
export function clock(time) {
    const [hour, minute] = time.split(':').map(Number);
    return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}${hour < 12 ? 'am' : 'pm'}`;
}

function entry(gig) {
    if (gig['Entry']) return gig['Entry'];
    if (gig['Free']) return 'Free';
    if (!gig['Price']) return '';
    const pounds = Number.isInteger(gig['Price']) ? gig['Price'] : gig['Price'].toFixed(2);
    return `£${pounds}${gig['Fee'] ? ' plus booking fee' : ''}`;
}

/** Fill the built template for one gig. */
export function renderGigPage(template, gig, page) {
    const over = !page.gone && isPastGig(gig['Date']);
    const open = !page.gone && !over;
    const venue = gig['Venue'];
    const starts = gig['Starts'] ? clock(gig['Starts'].split('T')[1]) : '';
    const doors = gig['Doors'] ? clock(gig['Doors']) : '';
    const price = entry(gig);
    const ticketUrl = safeUrl(gig['Ticket URL']);

    const rows = [
        ['Date', longDate(gig['Date'])],
        ['Doors', open && doors],
        ['Starts', open && starts],
        ['Venue', [venue, streetOf(gig), gig['Location'], gig['Postcode']].filter(Boolean).join(', ')],
        ['Entry', open && price],
    ].filter(([, value]) => value);

    const intro = page.gone
        ? 'This gig is no longer listed. It may have been cancelled or moved.'
        : over ? 'This gig has been and gone. Thanks to everyone who came.'
            : 'A full live show from London\'s five-piece Smiths tribute band.';

    let action = '';
    if (open && ticketUrl && !gig['Free']) action = `<a href="${escapeHtml(ticketUrl)}" class="gig-link" target="_blank" rel="noopener">Tickets</a>`;
    else if (open && !gig['Free']) action = '<span class="gig-link-unavailable">Not yet on sale</span>';

    const times = [doors && `doors ${doors}`, starts && `starts ${starts}`].filter(Boolean).join(', ');
    const description = open
        ? `Smiths tribute band The Joneses live at ${venue}${gig['Location'] ? `, ${gig['Location']}` : ''}, on ${longDate(gig['Date'])}.${times ? ` ${times[0].toUpperCase()}${times.slice(1)}.` : ''}${price ? ` Entry: ${price[0].toLowerCase()}${price.slice(1)}.` : ''}`
        : `The Joneses at ${venue}, ${longDate(gig['Date'])}. ${intro}`;

    const fill = {
        title: `The Joneses at ${venue}, ${shortDate(gig['Date'])} | Smiths tribute`,
        description,
        url: `${SITE}${page.path}`,
        heading: `The Joneses at ${venue}`,
        intro,
    };
    const html = {
        head: [page.gone && '<meta name="robots" content="noindex">', open && jsonLd(generateGigStructuredData([gig])[0])].filter(Boolean).join('\n    '),
        details: rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('\n                '),
        action,
    };
    return template.replace(/<!--gig:(\w+)-->|__GIG_(\w+)__/g, (_, block, text) => (block ? html[block] : escapeHtml(fill[text.toLowerCase()])));
}

const redirect = path => `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>The Joneses</title>
    <link rel="canonical" href="${SITE}${path}">
    <meta http-equiv="refresh" content="0; url=${path}">
</head>
<body><a href="${path}">The Joneses</a></body>
</html>
`;

export default function gigPages({ artistId, appId, dist }) {
    return {
        name: 'gig-pages',
        apply: 'build',
        closeBundle: {
            order: 'post', // after the CSS is inlined into the template
            sequential: true,
            async handler() {
                // A failure here stops the build, so the live site and its gig pages stay up.
                const { gigs, pages } = await loadGigs({ artistId, appId });
                const byId = Object.fromEntries(gigs.map(g => [g['Id'], g]));
                const template = readFileSync(resolve(dist, 'gig/index.html'), 'utf-8');
                rmSync(resolve(dist, 'gig'), { recursive: true });

                const write = (path, content) => {
                    const file = resolve(dist, `.${path}`);
                    mkdirSync(dirname(file), { recursive: true });
                    writeFileSync(file, content);
                };

                const upcoming = [];
                for (const [id, page] of Object.entries(pages)) {
                    write(`${page.path}index.html`, renderGigPage(template, byId[id] || page, page));
                    for (const old of page.was) write(`${old}index.html`, redirect(page.path));
                    if (!page.gone && !isPastGig(page['Date'])) upcoming.push(page.path);
                }
                write('/gigs/index.html', redirect('/upcoming-gigs/'));
                write(RECORD, JSON.stringify(pages, null, 2));

                const sitemap = resolve(dist, 'sitemap.xml');
                const entries = upcoming.sort().map(path => `  <url>
    <loc>${SITE}${path}</loc>
    <lastmod>__BUILD_DATE__</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>\n`).join('');
                writeFileSync(sitemap, readFileSync(sitemap, 'utf-8').replace('</urlset>', `${entries}</urlset>`));
                console.log(`[gig-pages] ${upcoming.length} upcoming, ${Object.keys(pages).length - upcoming.length} kept from before`);
            },
        },
    };
}
