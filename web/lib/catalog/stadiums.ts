/**
 * Real stadiums in India with their published seating capacity. Plain data shared by the 3D
 * engine build (which builds a bowl of about that many seats for each) and the web server.
 *
 * Capacities: Wikipedia, "List of cricket grounds by capacity" and "List of football stadiums
 * in India" (read December 2026, CC BY-SA 4.0). The 3D bowls match the seat count, not the exact
 * shape of each stand: those layouts are approximate, and the site says so.
 */
export type StadiumShape = 'oval' | 'athletics' | 'rect';

export interface CatalogStadium {
  slug: string;
  name: string;
  /** Other names the venue goes by in fixture lists. */
  aliases?: string[];
  city: string;
  /** Area or address line. */
  area: string;
  capacity: number;
  sport: 'cricket' | 'football';
  /** Cricket: oval. Football: rect for a football-only ground, athletics for one with a track. */
  shape: StadiumShape;
  /** Teams that play home games here (fixture feeds name venues inconsistently). */
  homeTeams?: string[];
  source: string;
}

const CRICKET = 'https://en.wikipedia.org/wiki/List_of_cricket_grounds_by_capacity';
const FOOTBALL = 'https://en.wikipedia.org/wiki/List_of_football_stadiums_in_India';

export const STADIUMS: CatalogStadium[] = [
  // Cricket
  { slug: 'narendra-modi-stadium', name: 'Narendra Modi Stadium', aliases: ['Motera Stadium'], city: 'ahmedabad', area: 'Motera, Ahmedabad', capacity: 132000, sport: 'cricket', shape: 'oval', homeTeams: ['Gujarat Titans'], source: CRICKET },
  { slug: 'eden-gardens', name: 'Eden Gardens', city: 'kolkata', area: 'BBD Bagh, Kolkata', capacity: 68000, sport: 'cricket', shape: 'oval', homeTeams: ['Kolkata Knight Riders'], source: CRICKET },
  { slug: 'shaheed-veer-narayan-singh-stadium', name: 'Shaheed Veer Narayan Singh International Cricket Stadium', city: 'raipur', area: 'Nava Raipur', capacity: 65000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'greenfield-stadium', name: 'Greenfield International Stadium', aliases: ['The Sports Hub', 'The Sports Hub Trivandrum'], city: 'thiruvananthapuram', area: 'Kariavattom, Thiruvananthapuram', capacity: 50000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'ekana-cricket-stadium', name: 'Ekana Cricket Stadium', aliases: ['Bharat Ratna Shri Atal Bihari Vajpayee Ekana Cricket Stadium'], city: 'lucknow', area: 'Gomti Nagar Extension, Lucknow', capacity: 50000, sport: 'cricket', shape: 'oval', homeTeams: ['Lucknow Super Giants'], source: CRICKET },
  { slug: 'jsca-stadium', name: 'JSCA International Cricket Stadium', city: 'ranchi', area: 'Dhurwa, Ranchi', capacity: 50000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'brabourne-stadium', name: 'Brabourne Stadium', city: 'mumbai', area: 'Churchgate, Mumbai', capacity: 50000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'scindia-cricket-stadium', name: 'Shrimant Madhavrao Scindia Cricket Stadium', city: 'gwalior', area: 'Shankarpur, Gwalior', capacity: 50000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'aca-stadium-guwahati', name: 'ACA Stadium, Barsapara', aliases: ['Assam Cricket Association Stadium', 'Barsapara Cricket Stadium'], city: 'guwahati', area: 'Barsapara, Guwahati', capacity: 46000, sport: 'cricket', shape: 'oval', homeTeams: ['Rajasthan Royals'], source: CRICKET },
  { slug: 'dy-patil-stadium', name: 'DY Patil Stadium', aliases: ['Dr. DY Patil Sports Stadium'], city: 'mumbai', area: 'Nerul, Navi Mumbai', capacity: 45300, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'vca-stadium-jamtha', name: 'VCA Stadium, Jamtha', aliases: ['Vidarbha Cricket Association Stadium'], city: 'nagpur', area: 'Jamtha, Nagpur', capacity: 45000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'barabati-stadium', name: 'Barabati Stadium', city: 'cuttack', area: 'Cantonment Road, Cuttack', capacity: 45000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'mca-stadium-pune', name: 'MCA Stadium, Pune', aliases: ['Maharashtra Cricket Association Stadium'], city: 'pune', area: 'Gahunje, Pune', capacity: 42700, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'mullanpur-stadium', name: 'Maharaja Yadavindra Singh International Cricket Stadium', aliases: ['Mullanpur Stadium', 'New PCA Stadium'], city: 'chandigarh', area: 'Mullanpur, New Chandigarh', capacity: 38000, sport: 'cricket', shape: 'oval', homeTeams: ['Punjab Kings'], source: CRICKET },
  { slug: 'bca-stadium-kotambi', name: 'BCA Stadium, Kotambi', aliases: ['Baroda Cricket Association Stadium', 'Kotambi Stadium'], city: 'vadodara', area: 'Kotambi, Vadodara', capacity: 40000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'm-chinnaswamy-stadium', name: 'M. Chinnaswamy Stadium', aliases: ['M.Chinnaswamy Stadium', 'Chinnaswamy Stadium'], city: 'bengaluru', area: 'MG Road, Bengaluru', capacity: 40000, sport: 'cricket', shape: 'oval', homeTeams: ['Royal Challengers Bengaluru', 'Royal Challengers Bangalore'], source: CRICKET },
  { slug: 'rajiv-gandhi-cricket-stadium', name: 'Rajiv Gandhi International Cricket Stadium', aliases: ['Uppal Stadium'], city: 'hyderabad', area: 'Uppal, Hyderabad', capacity: 39200, sport: 'cricket', shape: 'oval', homeTeams: ['Sunrisers Hyderabad'], source: CRICKET },
  { slug: 'ma-chidambaram-stadium', name: 'M. A. Chidambaram Stadium', aliases: ['Chepauk', 'MA Chidambaram Stadium'], city: 'chennai', area: 'Chepauk, Chennai', capacity: 38200, sport: 'cricket', shape: 'oval', homeTeams: ['Chennai Super Kings'], source: CRICKET },
  { slug: 'arun-jaitley-stadium', name: 'Arun Jaitley Stadium', aliases: ['Feroz Shah Kotla', 'Arun Jaitley Cricket Stadium'], city: 'delhi-ncr', area: 'Bahadur Shah Zafar Marg, New Delhi', capacity: 35200, sport: 'cricket', shape: 'oval', homeTeams: ['Delhi Capitals'], source: CRICKET },
  { slug: 'wankhede-stadium', name: 'Wankhede Stadium', city: 'mumbai', area: 'Churchgate, Mumbai', capacity: 33108, sport: 'cricket', shape: 'oval', homeTeams: ['Mumbai Indians'], source: CRICKET },
  { slug: 'green-park-stadium', name: 'Green Park Stadium', city: 'kanpur', area: 'Civil Lines, Kanpur', capacity: 32000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'holkar-stadium', name: 'Holkar Cricket Stadium', aliases: ['Holkar Stadium'], city: 'indore', area: 'Race Course Road, Indore', capacity: 30000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'pca-is-bindra-stadium', name: 'PCA IS Bindra Stadium', aliases: ['Punjab Cricket Association IS Bindra Stadium', 'IS Bindra Stadium'], city: 'chandigarh', area: 'Phase 9, Mohali', capacity: 28000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'niranjan-shah-stadium', name: 'Niranjan Shah Stadium', aliases: ['Saurashtra Cricket Association Stadium'], city: 'rajkot', area: 'Khandheri, Rajkot', capacity: 28000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'aca-vdca-stadium', name: 'ACA–VDCA Cricket Stadium', aliases: ['Dr. YS Rajasekhara Reddy ACA-VDCA Cricket Stadium', 'ACA-VDCA Cricket Stadium', 'Visakhapatnam Stadium'], city: 'visakhapatnam', area: 'PM Palem, Visakhapatnam', capacity: 27500, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'dehradun-cricket-stadium', name: 'Rajiv Gandhi International Cricket Stadium, Dehradun', aliases: ['Dehradun International Cricket Stadium'], city: 'dehradun', area: 'Raipur, Dehradun', capacity: 25000, sport: 'cricket', shape: 'oval', source: CRICKET },
  { slug: 'sawai-mansingh-stadium', name: 'Sawai Mansingh Stadium', city: 'jaipur', area: 'Janpath, Jaipur', capacity: 23185, sport: 'cricket', shape: 'oval', homeTeams: ['Rajasthan Royals'], source: CRICKET },
  { slug: 'hpca-stadium', name: 'HPCA Stadium', aliases: ['Himachal Pradesh Cricket Association Stadium'], city: 'dharamshala', area: 'Dharamshala', capacity: 23000, sport: 'cricket', shape: 'oval', source: CRICKET },

  // Football
  { slug: 'salt-lake-stadium', name: 'Salt Lake Stadium', aliases: ['Vivekananda Yuba Bharati Krirangan', 'VYBK'], city: 'kolkata', area: 'Bidhannagar, Kolkata', capacity: 85000, sport: 'football', shape: 'athletics', homeTeams: ['East Bengal', 'Mohun Bagan Super Giant', 'Mohun Bagan', 'Mohammedan'], source: FOOTBALL },
  { slug: 'jln-stadium-delhi', name: 'Jawaharlal Nehru Stadium, Delhi', aliases: ['Jawaharlal Nehru Stadium'], city: 'delhi-ncr', area: 'Lodhi Road, New Delhi', capacity: 60254, sport: 'football', shape: 'athletics', homeTeams: ['SC Delhi', 'Punjab', 'Punjab FC'], source: FOOTBALL },
  { slug: 'jln-stadium-kochi', name: 'Jawaharlal Nehru International Stadium, Kochi', aliases: ['Jawaharlal Nehru Stadium', 'Kaloor Stadium'], city: 'kochi', area: 'Kaloor, Kochi', capacity: 41000, sport: 'football', shape: 'athletics', homeTeams: ['Kerala Blasters'], source: FOOTBALL },
  { slug: 'jln-stadium-chennai', name: 'Jawaharlal Nehru Stadium, Chennai', aliases: ['Jawaharlal Nehru Stadium'], city: 'chennai', area: 'Periyamet, Chennai', capacity: 40000, sport: 'football', shape: 'athletics', homeTeams: ['Chennaiyin', 'Chennaiyin FC'], source: FOOTBALL },
  { slug: 'jrd-tata-sports-complex', name: 'JRD Tata Sports Complex', aliases: ['Furnace'], city: 'jamshedpur', area: 'Northern Town, Jamshedpur', capacity: 40000, sport: 'football', shape: 'athletics', homeTeams: ['Jamshedpur', 'Jamshedpur FC'], source: FOOTBALL },
  { slug: 'sree-kanteerava-stadium', name: 'Sree Kanteerava Stadium', aliases: ['Kanteerava Stadium'], city: 'bengaluru', area: 'Sampangi Rama Nagar, Bengaluru', capacity: 25810, sport: 'football', shape: 'athletics', homeTeams: ['Bengaluru', 'Bengaluru FC'], source: FOOTBALL },
  { slug: 'indira-gandhi-athletic-stadium', name: 'Indira Gandhi Athletic Stadium', aliases: ['Arjuna Bhogeswar Baruah Sports Complex', 'Sarusajai Stadium'], city: 'guwahati', area: 'Sarusajai, Guwahati', capacity: 21600, sport: 'football', shape: 'athletics', homeTeams: ['NorthEast United', 'Inter Kashi'], source: FOOTBALL },
  { slug: 'fatorda-stadium', name: 'Fatorda Stadium', aliases: ['Pandit Jawaharlal Nehru Stadium', 'Nehru Stadium, Fatorda'], city: 'goa', area: 'Fatorda, Margao', capacity: 19000, sport: 'football', shape: 'rect', homeTeams: ['Goa', 'FC Goa', 'Churchill Brothers'], source: FOOTBALL },
  { slug: 'gmc-balayogi-stadium', name: 'GMC Balayogi Athletic Stadium', aliases: ['Gachibowli Stadium'], city: 'hyderabad', area: 'Gachibowli, Hyderabad', capacity: 18000, sport: 'football', shape: 'athletics', homeTeams: ['Sreenidi Deccan', 'Hyderabad'], source: FOOTBALL },
  { slug: 'kalinga-stadium', name: 'Kalinga Stadium', city: 'bhubaneswar', area: 'Nayapalli, Bhubaneswar', capacity: 15000, sport: 'football', shape: 'athletics', homeTeams: ['Odisha', 'Odisha FC'], source: FOOTBALL },
];

/** Name used for a stadium's 3D model (public/engine/data/venues/<id>/stadium.json). */
export const engineVenueFor = (s: Pick<CatalogStadium, 'slug'>) => `real-${s.slug}`;
