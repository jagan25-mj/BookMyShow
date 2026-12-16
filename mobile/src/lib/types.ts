/** Shapes of the Grandstand API (/api/mobile/*). Money is always in paise. */
export type Role = 'customer' | 'organizer' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  city: string | null;
}

export interface City {
  slug: string;
  name: string;
}

export interface MovieCard {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  certificate: string;
  runtime_min: number | null;
  genres: string[];
  languages: string[];
  formats: string[];
  rating_x10: number | null;
  poster_hue: number;
  release_date: string;
  is_featured: boolean;
  synopsis?: string | null;
  /** TMDB poster and backdrop, for films that came from TMDB. */
  poster_url?: string | null;
  backdrop_url?: string | null;
  /** 'tmdb', 'wikipedia' or 'grandstand'. */
  source?: string;
}

export interface EventCard {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  category_slug: string;
  category: string;
  starts_at: string;
  venue_name: string;
  city: string;
  hero_hue: number;
  is_featured: boolean;
  min_price: number | null;
  status: string;
  source?: string;
  competition?: string | null;
}

export interface Showtime {
  id: string;
  starts_at: string;
  format: string | null;
  language: string | null;
  venue_name: string;
  venue_slug: string;
  address: string | null;
  screen: string;
  free: number;
  total: number;
  min_price: number | null;
  /** 'sample' for a generated schedule at a real cinema. */
  source?: string;
  is_approximate?: boolean;
}

export interface PriceRow {
  price_category: string;
  label: string;
  price_paise: number;
  fee_paise: number;
  free: number;
}

export interface EventDetail extends EventCard {
  description: string | null;
  duration_min: number;
  language: string | null;
  age_limit: number | null;
  address: string | null;
  stadium_name: string;
  sport: string;
  seat_count: number;
  max_per_order: number;
  format: string | null;
  movie_id: string | null;
  movie_slug: string | null;
  certificate: string | null;
  poster_url?: string | null;
  home_team?: string | null;
  away_team?: string | null;
  is_approximate?: boolean;
  capacity_published?: number | null;
  layout_note?: string | null;
  venue_slug?: string;
  source?: string;
  prices: PriceRow[];
}

export interface EventResponse {
  event: EventDetail;
  isMovie: boolean;
  onSale: boolean;
  seatMap: { seatCount: number; engineVenue: string; sectionCategory: string[]; url: string } | null;
  shareUrl: string;
}

export interface Hold {
  holdId: string;
  seats: number[];
  expiresAt: string;
}

export interface SeatState {
  held: number[];
  booked: number[];
  blocked: number[];
  mine: Hold | null;
}

export interface Quote {
  seats: number;
  fees: number;
  tax: number;
  discount: number;
  total: number;
  promoOk: boolean;
}

export interface SeatInfo {
  index: number;
  sectionIndex: number;
  code: string;
  section: string;
  row: string;
  seat: number;
}

export interface PaymentStart {
  ok: true;
  keyId: string;
  orderId: string;
  amount: number;
  expiresAt: string;
  checkoutUrl: string;
  testMode: boolean;
}

export interface BookingSummary {
  ref: string;
  status: string;
  payment: string;
  total_paise: number;
  created_at: string;
  title: string;
  starts_at: string;
  venue_name: string;
  city: string;
  seats: number;
  hero_hue: number;
  category_slug: string;
}

export interface Ticket {
  code: string;
  status: string;
  checked_in_at: string | null;
  seat_code: string;
  section: string;
  row_label: string;
  seat_number: number;
  label: string;
  price_paise: number;
}

export interface BookingDetail extends BookingSummary {
  id: string;
  event_id: string;
  seats_paise: number;
  fees_paise: number;
  tax_paise: number;
  discount_paise: number;
  promo_code: string | null;
  refund_paise: number;
  address: string | null;
  format: string | null;
  language: string | null;
  tickets: Ticket[];
  cancellable?: boolean;
}

export interface HomeData {
  city: City;
  cities: City[];
  movies: MovieCard[];
  events: EventCard[];
  /** True while the server is still loading this city's cinemas and shows. */
  loading?: boolean;
}

export interface SearchResults {
  movies: MovieCard[];
  events: EventCard[];
  venues: { slug: string; name: string; city: string; address: string | null }[];
}

export interface ServerConfig {
  apiVersion: number;
  minAppVersion: string;
  site: { name: string; url: string; supportEmail: string; company: string };
  payments: boolean;
}
