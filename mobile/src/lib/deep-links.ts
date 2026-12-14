/**
 * Website links the app opens itself (Universal Links on iOS, App Links on Android, and the
 * grandstand:// scheme), turned into the app's own screens. Anything else opens Home.
 *
 *   /events/<slug or id>   → event         /movies/<slug>  → film
 *   /book/<event id>       → seat picker   /bookings/<ref> → tickets for that booking
 *   /bookings              → Tickets tab   /app, /         → Home
 */
const SEGMENT = /^[A-Za-z0-9-]{1,160}$/;
const REF = /^GS-[A-Z0-9]{8}$/;

export function appPathFor(input: string): string {
  let path = input;
  try {
    // Full URLs (https://site/…, grandstand://…) come in as well as bare paths.
    if (/^[a-z][a-z0-9+.-]*:/i.test(input)) {
      const u = new URL(input);
      // grandstand://events/x puts "events" in the host.
      path = u.protocol === 'https:' || u.protocol === 'http:' ? u.pathname : `/${u.host}${u.pathname}`;
    }
  } catch {
    return '/';
  }
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  const [head, id] = parts;
  if (!head) return '/';
  if (head === 'events' && id && SEGMENT.test(id)) return `/event/${id}`;
  if (head === 'movies' && id && SEGMENT.test(id)) return `/movie/${id}`;
  if (head === 'book' && id && SEGMENT.test(id)) return `/book/${id}`;
  if (head === 'bookings' && id && REF.test(id)) return `/booking/${id}`;
  if (head === 'bookings' || head === 'tickets') return '/tickets';
  if (head === 'search') return '/search';
  // The app's own paths pass through unchanged.
  if (['event', 'movie', 'booking'].includes(head) && id && SEGMENT.test(id)) return `/${head}/${id}`;
  return '/';
}
