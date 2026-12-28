import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    isValidEmail,
    isValidPhone,
    showFieldError,
    clearFieldError,
    validateForm,
    initNavScroll,
    initMobileNav,
    initScrollAnimations,
} from '../../src/scripts/main.js';
import {
    safeUrl,
    renderGigItem,
    sortAndRenderGigs,
    generateGigStructuredData,
} from '../../build/gig-utils.js';
import { normalizeBandsintownEvent } from '../../build/bandsintown.js';
import { dateSitemap } from '../../build/sitemap-dates.js';
import { clock, planPages, renderGigPage } from '../../build/gig-pages.js';
import { addDetails } from '../../build/gig-data.js';
import { linkGigs } from '../../build/gig-utils.js';

// ============================================
// Email Validation Tests
// ============================================
describe('isValidEmail', () => {
    it('should return true for valid email addresses', () => {
        expect(isValidEmail('test@example.com')).toBe(true);
        expect(isValidEmail('user.name@domain.co.uk')).toBe(true);
        expect(isValidEmail('user+tag@example.org')).toBe(true);
        expect(isValidEmail('a@b.io')).toBe(true);
    });

    it('should return false for invalid email addresses', () => {
        expect(isValidEmail('')).toBe(false);
        expect(isValidEmail('notanemail')).toBe(false);
        expect(isValidEmail('missing@domain')).toBe(false);
        expect(isValidEmail('@nodomain.com')).toBe(false);
        expect(isValidEmail('spaces in@email.com')).toBe(false);
        expect(isValidEmail('two@@signs.com')).toBe(false);
    });
});

// ============================================
// Phone Validation Tests
// ============================================
describe('isValidPhone', () => {
    it('should return true for empty phone (optional field)', () => {
        expect(isValidPhone('')).toBe(true);
        expect(isValidPhone(null)).toBe(true);
        expect(isValidPhone(undefined)).toBe(true);
    });

    it('should return true for valid phone numbers', () => {
        expect(isValidPhone('07700900123')).toBe(true);
        expect(isValidPhone('+44 7700 900123')).toBe(true);
        expect(isValidPhone('020 7946 0958')).toBe(true);
        expect(isValidPhone('(020) 7946-0958')).toBe(true);
        expect(isValidPhone('+1-555-123-4567')).toBe(true);
    });

    it('should return false for invalid phone numbers', () => {
        expect(isValidPhone('123')).toBe(false); // Too short
        expect(isValidPhone('abc')).toBe(false); // Letters only
        expect(isValidPhone('12345678901234567890123')).toBe(false); // Too long
    });
});

// ============================================
// Form Field Error Tests
// ============================================
describe('showFieldError and clearFieldError', () => {
    let input;
    let errorSpan;
    let container;

    beforeEach(() => {
        container = document.createElement('div');
        input = document.createElement('input');
        errorSpan = document.createElement('span');
        errorSpan.className = 'error-message';
        container.appendChild(input);
        container.appendChild(errorSpan);
        document.body.appendChild(container);
    });

    afterEach(() => {
        document.body.removeChild(container);
    });

    it('should show error message and add error class', () => {
        showFieldError(input, 'This field is required');

        expect(errorSpan.textContent).toBe('This field is required');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-describedby')).toBe(errorSpan.id);
        expect(input.classList.contains('error')).toBe(true);
    });

    it('should clear error message and remove error class', () => {
        showFieldError(input, 'Error');
        clearFieldError(input);

        expect(errorSpan.textContent).toBe('');
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(input.classList.contains('error')).toBe(false);
    });
});

// ============================================
// Form Validation Tests
// ============================================
describe('validateForm', () => {
    let form;

    beforeEach(() => {
        form = document.createElement('form');
        form.innerHTML = `
            <div class="form-group">
                <input type="text" id="name" name="name">
                <span class="error-message"></span>
            </div>
            <div class="form-group">
                <input type="email" id="email" name="email">
                <span class="error-message"></span>
            </div>
            <div class="form-group">
                <input type="tel" id="phone" name="phone">
                <span class="error-message"></span>
            </div>
            <div class="form-group">
                <textarea id="message" name="message"></textarea>
                <span class="error-message"></span>
            </div>
        `;
        document.body.appendChild(form);
    });

    afterEach(() => {
        document.body.removeChild(form);
    });

    it('should return false when name is empty', () => {
        form.querySelector('#email').value = 'test@example.com';
        form.querySelector('#message').value = 'Hello';

        expect(validateForm(form)).toBe(false);
        expect(form.querySelector('#name').classList.contains('error')).toBe(true);
    });

    it('should return false when email is empty', () => {
        form.querySelector('#name').value = 'John';
        form.querySelector('#message').value = 'Hello';

        expect(validateForm(form)).toBe(false);
        expect(form.querySelector('#email').classList.contains('error')).toBe(true);
    });

    it('should return false when email is invalid', () => {
        form.querySelector('#name').value = 'John';
        form.querySelector('#email').value = 'invalid-email';
        form.querySelector('#message').value = 'Hello';

        expect(validateForm(form)).toBe(false);
    });

    it('should return false when message is empty', () => {
        form.querySelector('#name').value = 'John';
        form.querySelector('#email').value = 'test@example.com';

        expect(validateForm(form)).toBe(false);
        expect(form.querySelector('#message').classList.contains('error')).toBe(true);
    });

    it('should return false when phone is invalid format', () => {
        form.querySelector('#name').value = 'John';
        form.querySelector('#email').value = 'test@example.com';
        form.querySelector('#phone').value = '12';
        form.querySelector('#message').value = 'Hello';

        expect(validateForm(form)).toBe(false);
    });

    it('should return true when all required fields are valid', () => {
        form.querySelector('#name').value = 'John Doe';
        form.querySelector('#email').value = 'john@example.com';
        form.querySelector('#message').value = 'I would like to book you for an event.';

        expect(validateForm(form)).toBe(true);
    });

    it('should return true when phone is empty (optional)', () => {
        form.querySelector('#name').value = 'John Doe';
        form.querySelector('#email').value = 'john@example.com';
        form.querySelector('#phone').value = '';
        form.querySelector('#message').value = 'Hello there';

        expect(validateForm(form)).toBe(true);
    });

    it('should return true when phone has valid format', () => {
        form.querySelector('#name').value = 'John Doe';
        form.querySelector('#email').value = 'john@example.com';
        form.querySelector('#phone').value = '+44 7700 900123';
        form.querySelector('#message').value = 'Hello there';

        expect(validateForm(form)).toBe(true);
    });
});

// ============================================
// Navigation Scroll Tests
// ============================================
describe('initNavScroll', () => {
    let navbar;

    beforeEach(() => {
        navbar = document.createElement('nav');
        navbar.id = 'navbar';
        document.body.appendChild(navbar);
    });

    afterEach(() => {
        document.body.removeChild(navbar);
    });

    it('should add scrolled class when scrollY > 100', () => {
        initNavScroll();

        // Mock scrollY
        Object.defineProperty(window, 'scrollY', { value: 150, writable: true });
        window.dispatchEvent(new Event('scroll'));

        expect(navbar.classList.contains('scrolled')).toBe(true);
    });

    it('should not add scrolled class when scrollY <= 100', () => {
        initNavScroll();

        Object.defineProperty(window, 'scrollY', { value: 50, writable: true });
        window.dispatchEvent(new Event('scroll'));

        expect(navbar.classList.contains('scrolled')).toBe(false);
    });

    it('should remove scrolled class when scrolling back up', () => {
        initNavScroll();

        // First scroll down
        Object.defineProperty(window, 'scrollY', { value: 150, writable: true });
        window.dispatchEvent(new Event('scroll'));
        expect(navbar.classList.contains('scrolled')).toBe(true);

        // Then scroll back up
        Object.defineProperty(window, 'scrollY', { value: 50, writable: true });
        window.dispatchEvent(new Event('scroll'));
        expect(navbar.classList.contains('scrolled')).toBe(false);
    });
});

// ============================================
// Mobile Navigation Tests
// ============================================
describe('initMobileNav', () => {
    let navToggle;
    let navLinks;

    beforeEach(() => {
        navToggle = document.createElement('button');
        navToggle.id = 'navToggle';
        navToggle.innerHTML = '<span class="nav-toggle-icon">&#9776;</span>';
        navToggle.setAttribute('aria-expanded', 'false');

        navLinks = document.createElement('ul');
        navLinks.id = 'navLinks';
        navLinks.innerHTML = `
            <li><a href="#about">About</a></li>
            <li><a href="#contact">Contact</a></li>
        `;

        document.body.appendChild(navToggle);
        document.body.appendChild(navLinks);
    });

    afterEach(() => {
        document.body.removeChild(navToggle);
        document.body.removeChild(navLinks);
    });

    it('should toggle nav open on click', () => {
        initMobileNav();

        navToggle.click();

        expect(navLinks.classList.contains('active')).toBe(true);
        expect(navToggle.getAttribute('aria-expanded')).toBe('true');
    });

    it('should toggle nav closed on second click', () => {
        initMobileNav();

        navToggle.click();
        navToggle.click();

        expect(navLinks.classList.contains('active')).toBe(false);
        expect(navToggle.getAttribute('aria-expanded')).toBe('false');
    });

    it('should close nav when link is clicked', () => {
        initMobileNav();

        navToggle.click();
        expect(navLinks.classList.contains('active')).toBe(true);

        navLinks.querySelector('a').click();
        expect(navLinks.classList.contains('active')).toBe(false);
    });

    it('should close nav on Escape key', () => {
        initMobileNav();

        navToggle.click();
        expect(navLinks.classList.contains('active')).toBe(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(navLinks.classList.contains('active')).toBe(false);
    });
});

// ============================================
// Scroll Animation Tests
// ============================================
describe('initScrollAnimations', () => {
    let mockObserve;
    let mockUnobserve;
    let mockDisconnect;

    beforeEach(() => {
        mockObserve = vi.fn();
        mockUnobserve = vi.fn();
        mockDisconnect = vi.fn();

        global.IntersectionObserver = vi.fn().mockImplementation(function (callback) { return {
            observe: mockObserve,
            unobserve: mockUnobserve,
            disconnect: mockDisconnect,
        }; });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should create IntersectionObserver with correct options', () => {
        initScrollAnimations();

        expect(IntersectionObserver).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
                threshold: 0.15,
                rootMargin: '0px 0px -80px 0px'
            })
        );
    });

    // gig-item observation is now handled dynamically by gigs.js

    it('should observe band-member elements', () => {
        const bandMember = document.createElement('div');
        bandMember.className = 'band-member';
        document.body.appendChild(bandMember);

        initScrollAnimations();

        expect(mockObserve).toHaveBeenCalledWith(bandMember);

        document.body.removeChild(bandMember);
    });

});

// ============================================
// Ticket URL Validation Tests
// ============================================
describe('safeUrl', () => {
    it('should allow http and https URLs', () => {
        expect(safeUrl('https://tickets.example.com/gig')).toBe('https://tickets.example.com/gig');
        expect(safeUrl('http://tickets.example.com')).toBe('http://tickets.example.com');
        expect(safeUrl('  HTTPS://tickets.example.com  ')).toBe('HTTPS://tickets.example.com');
    });

    it('should reject non-http(s) URLs and empty values', () => {
        expect(safeUrl('javascript:alert(1)')).toBe('');
        expect(safeUrl('  JaVaScRiPt:alert(1)')).toBe('');
        expect(safeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
        expect(safeUrl('')).toBe('');
        expect(safeUrl(undefined)).toBe('');
    });
});

describe('renderGigItem ticket links', () => {
    const gig = (ticketUrl) => ({
        'Date': '01/01/2099',
        'Venue': 'The Ritz',
        'Location': 'Manchester',
        'Ticket URL': ticketUrl,
    });

    it('should render a ticket link for a valid URL', () => {
        const html = renderGigItem(gig('https://tickets.example.com/gig'), false);

        expect(html).toContain('href="https://tickets.example.com/gig"');
        expect(html).toContain('Tickets');
    });

    it('should show the weekday and year for an upcoming gig', () => {
        const html = renderGigItem(gig('https://tickets.example.com/gig'), false);

        expect(html).toContain('datetime="2099-01-01"');
        expect(html).toContain('Thu');
        expect(html).toContain('Jan 2099');
    });

    it('should not offer tickets for a past gig', () => {
        const html = renderGigItem(gig('https://tickets.example.com/gig'), true);

        expect(html).toContain('The Ritz');
        expect(html).not.toContain('gig-link');
    });

    it('should fall back to "Not yet on sale" for a javascript: URL', () => {
        const html = renderGigItem(gig('javascript:alert(1)'), false);

        expect(html).not.toContain('javascript:');
        expect(html).toContain('Not yet on sale');
    });
});

describe('generateGigStructuredData offers', () => {
    it('should omit offers when the ticket URL is unsafe', () => {
        const [event] = generateGigStructuredData([{
            'Date': '01/01/2099',
            'Venue': 'The Ritz',
            'Ticket URL': 'javascript:alert(1)',
        }]);

        expect(event.offers).toBeUndefined();
    });

    it('should include offers when the ticket URL is safe', () => {
        const [event] = generateGigStructuredData([{
            'Date': '01/01/2099',
            'Venue': 'The Ritz',
            'Ticket URL': 'https://tickets.example.com/gig',
        }]);

        expect(event.offers.url).toBe('https://tickets.example.com/gig');
    });
});

// ============================================
// Bandsintown Normalization Tests
// ============================================
describe('normalizeBandsintownEvent', () => {
    const baseEvent = (overrides = {}) => ({
        datetime: '2026-11-14T20:00:00',
        url: 'https://www.bandsintown.com/e/1004',
        venue: {
            name: 'Concorde 2',
            city: 'Brighton',
            region: 'East Sussex',
            country: 'United Kingdom',
        },
        offers: [{ type: 'Tickets', url: 'https://tickets.example.com/1004' }],
        ...overrides,
    });

    it('maps the shared gig shape from a Bandsintown event', () => {
        const gig = normalizeBandsintownEvent(baseEvent());

        expect(gig).toMatchObject({
            'Date': '14/11/2026',
            'Venue': 'Concorde 2',
            'Location': 'Brighton',
            'Ticket URL': 'https://tickets.example.com/1004',
        });
    });

    it('converts the venue-local datetime to dd/mm/yyyy without timezone shift', () => {
        const gig = normalizeBandsintownEvent(baseEvent({ datetime: '2026-01-05T23:30:00' }));
        expect(gig['Date']).toBe('05/01/2026');
    });

    it('uses only the city for UK venues', () => {
        const gig = normalizeBandsintownEvent(baseEvent({
            venue: { name: 'The 100 Club', city: 'London', region: 'Greater London', country: 'United Kingdom' },
        }));
        expect(gig['Location']).toBe('London');
    });

    it('treats other UK country spellings as UK too', () => {
        const gig = normalizeBandsintownEvent(baseEvent({
            venue: { name: 'King Tut\'s', city: 'Glasgow', region: 'Scotland', country: 'Scotland' },
        }));
        expect(gig['Location']).toBe('Glasgow');
    });

    it('appends region/country for non-UK venues', () => {
        const gig = normalizeBandsintownEvent(baseEvent({
            venue: { name: 'Paradiso', city: 'Amsterdam', region: 'Noord-Holland', country: 'Netherlands' },
        }));
        expect(gig['Location']).toBe('Amsterdam, Noord-Holland');
    });

    it('falls back to country when a non-UK venue has no region', () => {
        const gig = normalizeBandsintownEvent(baseEvent({
            venue: { name: 'Le Trabendo', city: 'Paris', region: '', country: 'France' },
        }));
        expect(gig['Location']).toBe('Paris, France');
    });

    it('falls back to the event url when there are no offers', () => {
        const gig = normalizeBandsintownEvent(baseEvent({ offers: [] }));
        expect(gig['Ticket URL']).toBe('https://www.bandsintown.com/e/1004');
    });

    it('falls back to the event url when offers is missing entirely', () => {
        const event = baseEvent();
        delete event.offers;
        const gig = normalizeBandsintownEvent(event);
        expect(gig['Ticket URL']).toBe('https://www.bandsintown.com/e/1004');
    });

    it('produces a gig that flows through generateGigStructuredData', () => {
        const gig = normalizeBandsintownEvent(baseEvent({ datetime: '2099-05-01T20:00:00' }));
        const [event] = generateGigStructuredData([gig]);

        expect(event['@type']).toBe('MusicEvent');
        expect(event.location.name).toBe('Concorde 2');
        expect(event.offers.url).toBe('https://tickets.example.com/1004');
    });
});

describe('generateGigStructuredData location', () => {
    it('should emit a PostalAddress when a location is given', () => {
        const [event] = generateGigStructuredData([{
            'Date': '01/01/2099',
            'Venue': 'The Ritz',
            'Location': 'Manchester',
        }]);

        expect(event.eventAttendanceMode).toBe('https://schema.org/OfflineEventAttendanceMode');
        expect(event.location.address).toEqual({
            '@type': 'PostalAddress',
            'addressLocality': 'Manchester',
            'addressCountry': 'GB',
        });
    });

    it('should omit the address when no location is given', () => {
        const [event] = generateGigStructuredData([{
            'Date': '01/01/2099',
            'Venue': 'The Ritz',
        }]);

        expect(event.location.address).toBeUndefined();
    });
});

describe('gig list heading level', () => {
    const gigs = [
        { 'Date': '01/01/2099', 'Venue': 'The Ritz' },
        { 'Date': '01/01/2020', 'Venue': 'The Garage' },
    ];

    it('uses h3 by default and h2 when asked, for upcoming and past gigs', () => {
        const home = sortAndRenderGigs(gigs);
        const page = sortAndRenderGigs(gigs, 'h2');

        expect(home.upcomingHtml).toContain('<h3>The Ritz</h3>');
        expect(home.pastHtml).toContain('<h3>The Garage</h3>');
        expect(page.upcomingHtml).toContain('<h2>The Ritz</h2>');
        expect(page.pastHtml).toContain('<h2>The Garage</h2>');
    });
});

describe('dateSitemap', () => {
    const entry = (path, date) => `<url>\n<loc>https://example.com${path}</loc>\n<lastmod>${date}</lastmod>\n</url>`;
    const sitemap = date => `<urlset>${entry('/', date)}${entry('/gigs/', date)}</urlset>`;
    const today = new Date().toISOString().split('T')[0];
    const built = path => `new ${path}`;

    it('keeps the live date of a page that has not changed', async () => {
        const live = { 'https://example.com/sitemap.xml': sitemap('2026-01-02'), 'https://example.com/': 'old /', 'https://example.com/gigs/': 'new /gigs/' };

        expect(await dateSitemap(sitemap('__BUILD_DATE__'), built, async url => live[url]))
            .toBe(`<urlset>${entry('/', today)}${entry('/gigs/', '2026-01-02')}</urlset>`);
    });

    it('uses today when the live site cannot be read', async () => {
        const offline = async () => { throw new Error('offline'); };

        expect(await dateSitemap(sitemap('__BUILD_DATE__'), built, offline)).toBe(sitemap(today));
    });
});

describe('gig pages', () => {
    beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00') }));
    afterEach(() => vi.useRealTimers());

    const gig = (id, date, venue, location, more) => ({ 'Id': id, 'Date': date, 'Venue': venue, 'Location': location, 'Country': 'GB', ...more });
    const dover = gig('1', '13/02/2027', 'Old Harbour Station', 'Dover');
    const published = planPages([dover]);

    it('gives upcoming gigs a page, and leaves out gigs that were over before pages existed', () => {
        const pages = planPages([dover, gig('0', '17/12/2026', 'Signature Brew', 'London')]);
        expect(Object.values(pages).map(p => p.path)).toEqual(['/gigs/2027-02-13-dover/']);
    });

    it('keeps the address when a venue is renamed', () => {
        const page = planPages([{ ...dover, 'Venue': 'The Booking Hall' }], published)['1'];
        expect(page).toMatchObject({ path: '/gigs/2027-02-13-dover/', was: [], 'Venue': 'The Booking Hall' });
    });

    it('redirects the old address when a gig moves, and drops the redirect if it moves back', () => {
        const moved = planPages([{ ...dover, 'Date': '20/02/2027' }], published);
        expect(moved['1']).toMatchObject({ path: '/gigs/2027-02-20-dover/', was: ['/gigs/2027-02-13-dover/'] });
        expect(planPages([dover], moved)['1']).toMatchObject({ path: '/gigs/2027-02-13-dover/', was: ['/gigs/2027-02-20-dover/'] });
    });

    it('keeps a page for a gig taken off Bandsintown, and still does once its date has passed', () => {
        const gone = planPages([], published);
        expect(gone['1']).toMatchObject({ path: '/gigs/2027-02-13-dover/', gone: true });
        vi.setSystemTime(new Date('2027-03-01T12:00:00'));
        expect(planPages([], gone)['1'].gone).toBe(true);
    });

    it('keeps the page of a gig that has happened', () => {
        vi.setSystemTime(new Date('2027-03-01T12:00:00'));
        expect(planPages([dover], published)['1']).toMatchObject({ path: '/gigs/2027-02-13-dover/', gone: false });
        expect(planPages([], published)['1'].gone).toBe(false);
    });

    it('hands the address to a gig listed again under a new id', () => {
        const pages = planPages([{ ...dover, 'Id': '2' }], published);
        expect(Object.keys(pages)).toEqual(['2']);
        expect(pages['2'].path).toBe('/gigs/2027-02-13-dover/');
    });

    it('gives two gigs in one town on one day different addresses, which stay put', () => {
        const both = [gig('2', '13/02/2027', 'The Castle', 'Dover'), dover];
        const pages = planPages(both, published);
        expect(pages['1'].path).toBe('/gigs/2027-02-13-dover/');
        expect(pages['2'].path).toBe('/gigs/2027-02-13-dover-the-castle/');
        expect(planPages(both, pages)).toEqual(pages);
    });

    const template = '<title>__GIG_TITLE__</title><!--gig:head--><p>__GIG_INTRO__</p><!--gig:details--><!--gig:action-->';
    const full = { ...dover, 'Starts': '2027-06-05T19:30:00', 'Date': '05/06/2027', 'Doors': '18:30', 'Price': 22.5, 'Fee': true, 'Ticket URL': 'https://t.example/1' };

    it('shows the details of an upcoming gig, with British Summer Time in its event data', () => {
        const html = renderGigPage(template, full, published['1']);
        for (const text of ['Saturday 5 June 2027', '6:30pm', '7:30pm', '£22.50 plus booking fee', '2027-06-05T19:30:00+01:00', '2027-06-05T18:30:00+01:00', 'href="https://t.example/1"']) {
            expect(html).toContain(text);
        }
    });

    it('drops tickets and event data once a gig is over or gone, and hides a gone one from search', () => {
        const gone = renderGigPage(template, full, { ...published['1'], gone: true });
        expect(gone).toContain('noindex');
        expect(gone).toContain('no longer listed');
        vi.setSystemTime(new Date('2027-07-01T12:00:00'));
        const over = renderGigPage(template, full, published['1']);
        expect(over).not.toContain('noindex');
        for (const html of [gone, over]) expect(html).not.toMatch(/Tickets<|ld\+json/);
    });

    it('escapes a venue name', () => {
        expect(renderGigPage(template, { ...full, 'Venue': '<b>$&' }, published['1'])).not.toContain('<b>');
    });

    it('ignores saved door times when the start has changed', () => {
        const details = { venues: {}, gigs: { 1: { starts: '2027-06-05T19:30:00', 'Doors': '17:00' } } };
        expect(addDetails({ 'Id': '1', 'Starts': '2027-06-05T19:30:00' }, details)['Doors']).toBe('17:00');
        expect(addDetails({ 'Id': '1', 'Starts': '2027-06-05T21:00:00' }, details)['Doors']).toBeUndefined();
    });

    it('links a listed gig to its page, and one without a page to nothing', () => {
        const [linked, not] = linkGigs([dover, { ...dover, 'Id': '9' }], { 1: '/gigs/2027-02-13-dover/' });
        expect(renderGigItem(linked, false)).toContain('<a href="/gigs/2027-02-13-dover/">Old Harbour Station</a>');
        expect(renderGigItem(not, false)).toContain('<h3>Old Harbour Station</h3>');
    });

    it.each([['19:30', '7:30pm'], ['20:00:00', '8pm'], ['12:00', '12pm'], ['00:15', '12:15am']])('writes %s as %s', (time, text) => {
        expect(clock(time)).toBe(text);
    });
});
