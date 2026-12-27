/**
 * Shared gig utilities used by both the Vite pre-render plugin (Node)
 * and the client-side hydration/rendering (browser).
 *
 * All functions here must be environment-agnostic (no DOM APIs).
 */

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

function toSortable(dateStr) {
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
        <${heading}>${venue}</${heading}>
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
            'description': `The Joneses — the UK's best Smiths tribute band — performing live at ${gig['Venue']}${gig['Location'] ? `, ${gig['Location']}` : ''}.`,
            'startDate': isoDate,
            'endDate': isoDate,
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
                        'addressLocality': gig['Location'],
                        'addressCountry': 'GB',
                    }
                    : undefined,
            },
        };

        const ticketUrl = safeUrl(gig['Ticket URL']);
        if (ticketUrl) {
            event.offers = {
                '@type': 'Offer',
                'url': ticketUrl,
                'availability': 'https://schema.org/InStock',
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
