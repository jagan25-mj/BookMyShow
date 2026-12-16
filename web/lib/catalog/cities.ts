/**
 * Cities Grandstand serves, with the coordinates of each city centre (used to find the nearest
 * city to a visitor and to search for cinemas around it). Plain data: the 3D engine build and
 * the web server both import it, so keep it free of imports.
 */
export interface CatalogCity {
  slug: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  /** Radius, in km, to look for cinemas around the centre. */
  radiusKm: number;
  /** Languages most films play in here, most common first. Hindi and English play everywhere. */
  languages: string[];
  popular?: boolean;
}

const AP = ['Telugu'];
const TS = ['Telugu', 'Urdu'];
const TN = ['Tamil'];
const KA = ['Kannada', 'Tamil', 'Telugu'];
const KL = ['Malayalam', 'Tamil'];
const MH = ['Marathi'];
const WB = ['Bengali'];

export const CITIES: CatalogCity[] = [
  { slug: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lon: 77.5946, radiusKm: 18, languages: KA, popular: true },
  { slug: 'mumbai', name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lon: 72.8777, radiusKm: 22, languages: MH, popular: true },
  { slug: 'delhi-ncr', name: 'Delhi-NCR', state: 'Delhi', lat: 28.6139, lon: 77.209, radiusKm: 25, languages: ['Punjabi'], popular: true },
  { slug: 'hyderabad', name: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.4867, radiusKm: 18, languages: TS, popular: true },
  { slug: 'chennai', name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lon: 80.2707, radiusKm: 18, languages: TN, popular: true },
  { slug: 'kolkata', name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lon: 88.3639, radiusKm: 16, languages: WB, popular: true },
  { slug: 'pune', name: 'Pune', state: 'Maharashtra', lat: 18.5204, lon: 73.8567, radiusKm: 15, languages: MH, popular: true },
  { slug: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lon: 72.5714, radiusKm: 15, languages: ['Gujarati'], popular: true },
  { slug: 'vijayawada', name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lon: 80.648, radiusKm: 12, languages: AP },
  { slug: 'guntur', name: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lon: 80.4365, radiusKm: 10, languages: AP },
  { slug: 'visakhapatnam', name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lon: 83.2185, radiusKm: 15, languages: AP },
  { slug: 'tirupati', name: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lon: 79.4192, radiusKm: 10, languages: AP },
  { slug: 'jaipur', name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lon: 75.7873, radiusKm: 14, languages: ['Rajasthani'] },
  { slug: 'lucknow', name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lon: 80.9462, radiusKm: 14, languages: [] },
  { slug: 'kanpur', name: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lon: 80.3319, radiusKm: 12, languages: [] },
  { slug: 'chandigarh', name: 'Chandigarh Tricity', state: 'Chandigarh', lat: 30.7333, lon: 76.7794, radiusKm: 15, languages: ['Punjabi'] },
  { slug: 'kochi', name: 'Kochi', state: 'Kerala', lat: 9.9312, lon: 76.2673, radiusKm: 14, languages: KL },
  { slug: 'thiruvananthapuram', name: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lon: 76.9366, radiusKm: 12, languages: KL },
  { slug: 'coimbatore', name: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lon: 76.9558, radiusKm: 12, languages: TN },
  { slug: 'madurai', name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lon: 78.1198, radiusKm: 10, languages: TN },
  { slug: 'mysuru', name: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394, radiusKm: 10, languages: KA },
  { slug: 'mangaluru', name: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lon: 74.856, radiusKm: 10, languages: ['Kannada', 'Tulu'] },
  { slug: 'indore', name: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lon: 75.8577, radiusKm: 12, languages: [] },
  { slug: 'bhopal', name: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lon: 77.4126, radiusKm: 12, languages: [] },
  { slug: 'gwalior', name: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lon: 78.1828, radiusKm: 12, languages: [] },
  { slug: 'nagpur', name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lon: 79.0882, radiusKm: 12, languages: MH },
  { slug: 'surat', name: 'Surat', state: 'Gujarat', lat: 21.1702, lon: 72.8311, radiusKm: 12, languages: ['Gujarati'] },
  { slug: 'vadodara', name: 'Vadodara', state: 'Gujarat', lat: 22.3072, lon: 73.1812, radiusKm: 14, languages: ['Gujarati'] },
  { slug: 'rajkot', name: 'Rajkot', state: 'Gujarat', lat: 22.3039, lon: 70.8022, radiusKm: 14, languages: ['Gujarati'] },
  { slug: 'ranchi', name: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lon: 85.3096, radiusKm: 12, languages: [] },
  { slug: 'jamshedpur', name: 'Jamshedpur', state: 'Jharkhand', lat: 22.8046, lon: 86.2029, radiusKm: 12, languages: ['Bengali'] },
  { slug: 'patna', name: 'Patna', state: 'Bihar', lat: 25.5941, lon: 85.1376, radiusKm: 12, languages: ['Bhojpuri'] },
  { slug: 'bhubaneswar', name: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lon: 85.8245, radiusKm: 12, languages: ['Odia'] },
  { slug: 'cuttack', name: 'Cuttack', state: 'Odisha', lat: 20.4625, lon: 85.883, radiusKm: 10, languages: ['Odia'] },
  { slug: 'raipur', name: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lon: 81.6296, radiusKm: 18, languages: ['Chhattisgarhi'] },
  { slug: 'guwahati', name: 'Guwahati', state: 'Assam', lat: 26.1445, lon: 91.7362, radiusKm: 14, languages: ['Assamese'] },
  { slug: 'dehradun', name: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lon: 78.0322, radiusKm: 12, languages: [] },
  { slug: 'dharamshala', name: 'Dharamshala', state: 'Himachal Pradesh', lat: 32.219, lon: 76.3234, radiusKm: 12, languages: [] },
  { slug: 'goa', name: 'Goa', state: 'Goa', lat: 15.2832, lon: 73.9862, radiusKm: 25, languages: ['Konkani', 'Marathi'] },
];

/** Straight-line distance in km between two points (haversine). */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLon - aLon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** The catalog city nearest a point, and how far away it is. */
export function nearestCity(lat: number, lon: number): { city: CatalogCity; km: number } {
  let best = { city: CITIES[0], km: Infinity };
  for (const c of CITIES) {
    const km = distanceKm(lat, lon, c.lat, c.lon);
    if (km < best.km) best = { city: c, km };
  }
  return best;
}
