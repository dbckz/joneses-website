/**
 * The gigs for one build: Bandsintown's list, plus the details it lacks and the
 * page each gig has. Read once and shared by the plugins that need it.
 */

import { readFileSync } from 'fs';
import { fetchBandsintownEvents, normalizeBandsintownEvent } from './bandsintown.js';
import { planPages, pathsById, RECORD } from './gig-pages.js';
import { linkGigs, SITE } from './gig-utils.js';

const readJson = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf-8'));

async function retry(task, tries = 3) {
    try {
        return await task();
    } catch (error) {
        if (tries <= 1) throw error;
        await new Promise(resolve => setTimeout(resolve, 3000));
        return retry(task, tries - 1);
    }
}

/** The live site's record of the gig pages it has published. */
async function liveRecord() {
    const response = await fetch(`${SITE}${RECORD}`, { signal: AbortSignal.timeout(15_000) });
    if (response.status === 404) return {}; // nothing published yet
    if (!response.ok) throw new Error(`${RECORD} answered ${response.status}`);
    return response.json();
}

export function addDetails(gig, { venues, gigs }) {
    const own = gigs[gig['Id']];
    return { ...gig, ...venues[gig['Venue']], ...(own?.starts === gig['Starts'] && own) };
}

async function load({ artistId, appId }) {
    const live = artistId && appId;
    if (!live) console.warn('[bandsintown] no credentials — using fixture data');
    const found = live
        ? await retry(() => fetchBandsintownEvents({ artistId, appId, includePast: true }))
        : readJson('fixtures/bandsintown-events.json').map(normalizeBandsintownEvent);
    const record = live ? await retry(liveRecord) : {};
    if (!found.length && Object.keys(record).length) throw new Error('Bandsintown returned no gigs at all');

    const details = readJson('gig-details.json');
    const gigs = found.filter(g => g['Date'] && g['Venue']).map(g => addDetails(g, details));
    const pages = planPages(gigs, record);
    return { gigs: linkGigs(gigs, pathsById(pages)), pages };
}

let loading;
export const loadGigs = options => (loading ??= load(options));
