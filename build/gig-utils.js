/**
 * Shared gig utilities used by both the Vite pre-render plugin (Node)
 * and the client-side hydration/rendering (browser).
 *
 * All functions here must be environment-agnostic (no DOM APIs).
 */

export const SITE = 'https://www.thejonesesband.co.uk';

export function escapeHtml(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Only http(s) URLs are safe to render as links or emit in structured data.
 * Anything else (javascript:, data:, etc.) is rejected.
 */
export function safeUrl(url) {
    const trimmed = (url || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export function parseDate(dateStr) {
    const [day, month, year] = dateStr.split('/');
    return new Date(`${year}-${month}-${day}T00:00:00`);
}

export function toSortable(dateStr) {
    const [day, month, year] = dateStr.split('/');
    return `${year}-${month}-${day}`;
}

function formatGigDate(dateStr, withYear) {
    const date = parseDate(dateStr);
    const part = options => date.toLocaleDateString('en-GB', options);
    return {
        weekday: part({ weekday: 'short' }),
        day: date.getDate(),
        month: part({ month: 'short', ...(withYear && { year: 'numeric' }) }),
    };
}

export function isPastGig(dateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return parseDate(dateStr) < today;
}

export function renderGigItem(gig, isPast, heading = 'h3') {
    // Past gigs sit under a heading for their year
    const { weekday, day, month } = formatGigDate(gig['Date'], !isPast);
    const venue = escapeHtml(gig['Venue'] || '');
    const location = escapeHtml(gig['Location'] || '');
    const ticketUrl = safeUrl(gig['Ticket URL']);

    const name = gig['Page'] ? `<a href="${escapeHtml(gig['Page'])}">${venue}</a>` : venue;

    let linkHtml = '';
    if (!isPast && ticketUrl) {
        linkHtml = `<a href="${escapeHtml(ticketUrl)}" class="gig-link" target="_blank" rel="noopener" aria-label="Tickets for ${venue}, ${day} ${month}">Tickets</a>`;
    } else if (!isPast) {
        linkHtml = '<span class="gig-link-unavailable">Not yet on sale</span>';
    }

    return `<article class="gig-item">
    <time class="gig-date" datetime="${toSortable(gig['Date'])}">
        <span class="day">${day}</span>
        <span class="weekday">${weekday}</span>
        <span class="month">${month}</span>
    </time>
    <div class="gig-info">
        <${heading}>${name}</${heading}>
        <p>${location}</p>
    </div>
    ${linkHtml}
</article>`;
}

export function renderPastGigs(past, heading) {
    const byYear = {};
    past.forEach(g => {
        const year = parseDate(g['Date']).getFullYear();
        if (!byYear[year]) byYear[year] = [];
        byYear[year].push(g);
    });

    const years = Object.keys(byYear).sort((a, b) => b - a);
    return years.map((year, i) => {
        const isLatest = i === 0;
        return `<div class="past-gigs-year">
                    <button class="past-gigs-year-toggle${isLatest ? ' active' : ''}" aria-expanded="${isLatest}">
                        <span class="past-gigs-year-arrow" aria-hidden="true">&#9656;</span>
                        <span>${year}</span>
                    </button>
                    <div class="past-gigs-year-list${isLatest ? ' active' : ''}">
                        ${byYear[year].map(g => renderGigItem(g, true, heading)).join('')}
                    </div>
                </div>`;
    }).join('');
}

/** A script tag of event data, with `<` escaped so event text can't close it */
export function jsonLd(data) {
    const json = JSON.stringify(data, null, 4).replace(/</g, '\\u003c');
    return `<script type="application/ld+json">\n    ${json.split('\n').join('\n    ')}\n    </script>`;
}

/** Point each gig at its own page. `pages` maps a gig's Bandsintown id to its path. */
export function linkGigs(gigs, pages) {
    return gigs.map(gig => ({ ...gig, 'Page': pages[gig['Id']] }));
}

/** A UK venue's local time with its offset, which event data needs: "2027-06-05T19:30:00+01:00" */
function withOffset(local, country) {
    if (country !== 'GB') return local;
    const summer = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' })
        .format(new Date(`${local}Z`)).endsWith('BST');
    return `${local}${summer ? '+01:00' : '+00:00'}`;
}

/** The street, unless it only repeats the venue's name */
export function streetOf(gig) {
    const street = gig['Street'] || '';
    return street.startsWith(gig['Venue']) ? street.slice(gig['Venue'].length).replace(/^[,\s]+/, '') : street;
}

/**
 * Generate JSON-LD MusicEvent structured data for upcoming gigs.
 */
export function generateGigStructuredData(allGigs) {
    const valid = allGigs.filter(g => g['Date'] && g['Venue']);
    const upcoming = valid.filter(g => !isPastGig(g['Date']));

    return upcoming.map(gig => {
        // Reformat the date string directly: parseDate gives local midnight,
        // and toISOString would shift BST dates back a day.
        const isoDate = toSortable(gig['Date']);

        const event = {
            '@context': 'https://schema.org',
            '@type': 'MusicEvent',
            'name': `The Joneses live at ${gig['Venue']}`,
            'description': `The Joneses, a five-piece Smiths tribute band from London, performing live at ${gig['Venue']}${gig['Location'] ? `, ${gig['Location']}` : ''}.`,
            'startDate': gig['Starts'] ? withOffset(gig['Starts'], gig['Country']) : isoDate,
            ...(gig['Doors'] && { 'doorTime': withOffset(`${isoDate}T${gig['Doors']}:00`, gig['Country']) }),
            ...(gig['Page'] && { 'url': `${SITE}${gig['Page']}` }),
            'eventStatus': 'https://schema.org/EventScheduled',
            'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
            'image': 'https://www.thejonesesband.co.uk/og-image.jpg',
            'performer': {
                '@type': 'MusicGroup',
                'name': 'The Joneses',
            },
            'organizer': {
                '@type': 'MusicGroup',
                'name': 'The Joneses',
                'url': 'https://www.thejonesesband.co.uk',
            },
            'location': {
                '@type': 'Place',
                'name': gig['Venue'],
                'address': gig['Location']
                    ? {
                        '@type': 'PostalAddress',
                        'streetAddress': streetOf(gig) || undefined,
                        'addressLocality': gig['Location'],
                        'postalCode': gig['Postcode'] || undefined,
                        'addressCountry': gig['Country'] || 'GB',
                    }
                    : undefined,
            },
        };

        const price = gig['Free'] ? 0 : gig['Price'];
        const ticketUrl = safeUrl(gig['Ticket URL']);
        if (ticketUrl) {
            event.offers = {
                '@type': 'Offer',
                'url': ticketUrl,
                'availability': 'https://schema.org/InStock',
                ...(price !== undefined && { price, 'priceCurrency': 'GBP' }),
            };
        }

        return event;
    });
}

/**
 * Sort and split gigs into upcoming and past, returning rendered HTML for each.
 * `heading` is the level for each venue: the gigs page has no h2 above its list.
 */
export function sortAndRenderGigs(allGigs, heading = 'h3') {
    const valid = allGigs.filter(g => g['Date'] && g['Venue']);

    const upcoming = valid
        .filter(g => !isPastGig(g['Date']))
        .sort((a, b) => toSortable(a['Date']).localeCompare(toSortable(b['Date'])));

    const past = valid
        .filter(g => isPastGig(g['Date']))
        .sort((a, b) => toSortable(b['Date']).localeCompare(toSortable(a['Date'])));

    const upcomingHtml = upcoming.length > 0
        ? upcoming.map(g => renderGigItem(g, false, heading)).join('')
        : '<p class="gigs-message">No upcoming gigs — check back soon!</p>';

    const pastHtml = past.length > 0 ? renderPastGigs(past, heading) : '';

    return { upcomingHtml, pastHtml, hasPast: past.length > 0 };
}
