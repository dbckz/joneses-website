/**
 * Vite plugin to pre-render gig data from the Bandsintown public API at build
 * time. Injects static HTML (and MusicEvent JSON-LD) into the gig pages so
 * search engines can index gig content without executing JavaScript.
 *
 * When no Bandsintown credentials are configured, sample fixture data is used
 * instead so local previews still show a representative layout.
 */

import { loadGigs } from './gig-data.js';
import { jsonLd, sortAndRenderGigs, generateGigStructuredData } from './gig-utils.js';
import { pathsById } from './gig-pages.js';

// The gigs page's list sits straight under its h1; the homepage's has an h2.
const headingLevel = html => (html.includes('gigs-page') ? 'h2' : 'h3');

export default function prerenderGigs({ artistId, appId } = {}) {
    return {
        name: 'prerender-gigs',
        async transformIndexHtml(html, ctx) {
            // Only pages that render the gigs list (homepage, upcoming-gigs page) need this.
            if (!html.includes('id="gigsList"')) return html;

            // Point the follow button at the real artist when configured; in
            // fixture mode it stays a visible-but-inert placeholder ("#").
            if (artistId) {
                html = html.replace(
                    'id="bandsintownFollow" href="#"',
                    `id="bandsintownFollow" href="https://www.bandsintown.com/a/${artistId}"`
                );
            }

            try {
                const { gigs: allGigs, pages } = await loadGigs({ artistId, appId });
                const events = generateGigStructuredData(allGigs);
                const { upcomingHtml, pastHtml, hasPast } = sortAndRenderGigs(allGigs, headingLevel(html));

                html = html.replace(
                    '<p class="gigs-message">Loading gigs...</p>',
                    upcomingHtml
                );

                if (hasPast) {
                    html = html.replace(
                        'id="pastGigsToggle" style="display: none"',
                        'id="pastGigsToggle"'
                    );
                    html = html.replace(
                        'id="pastGigsList"></div>',
                        `id="pastGigsList">${pastHtml}</div>`
                    );
                }

                html = html.replace(
                    'id="gigsList"',
                    'id="gigsList" data-prerendered="true"'
                );

                // Tells the browser which gigs have a page when it refreshes the list
                html = html.replace('</head>', `<script type="application/json" id="gigPages">${JSON.stringify(pathsById(pages))}</script>\n</head>`);

                // Inject MusicEvent structured data for upcoming gigs
                if (events.length > 0) {
                    html = html.replace('</head>', `${jsonLd(events)}\n</head>`);
                }

                const status = upcomingHtml.includes('gig-item') ? 'gigs' : 'no-gigs message';
                console.log(`[prerender-gigs] Pre-rendered ${status} (${events.length} events) into ${ctx.path}`);
                return html;
            } catch (error) {
                console.warn(`[prerender-gigs] Failed to pre-render ${ctx.path}: ${error.message}`);
                console.warn('[prerender-gigs] Falling back to client-side rendering');
                return html;
            }
        },
    };
}
