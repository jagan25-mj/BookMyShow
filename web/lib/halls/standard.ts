/**
 * Typical Indian cinema halls, for screens whose cinema hasn't drawn its own layout yet.
 * Written in the same layout text a theatre types (see layout.ts), so a theatre that takes over
 * starts from the hall Grandstand shows and only corrects it.
 *
 * They follow how Indian halls are laid out and sold: rows lettered from the screen (A nearest,
 * skipping I and O as most cinemas do), three blocks between two aisles, the cheapest rows at the
 * front, the dearest at the back, and a back row of recliners in most multiplex screens. A
 * single-screen theatre has stalls below a balcony, with the balcony dearest.
 * Pure, no imports beyond layout.ts, so unit tests run it with node --test.
 */

/** Row letters as Indian cinemas print them: A, B ... H, J, K ... N, P ... Z, then AA, AB... */
export function rowLetters(n: number): string[] {
  const single = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");
  const out: string[] = [];
  for (let i = 0; out.length < n; i++) out.push(i < single.length ? single[i] : `${single[Math.floor(i / single.length) - 1]}${single[i % single.length]}`);
  return out;
}

/** A band of rows of one shape and price, front to back. */
interface Band { rows: number; blocks: string; category: "A" | "B" | "C" | "D"; recliner?: boolean }

function hall(levels: Array<{ name: string; bands: Band[] }>): string {
  return levels
    .map((l) => {
      const letters = rowLetters(l.bands.reduce((n, b) => n + b.rows, 0));
      let i = 0;
      const lines = l.bands.flatMap((b) =>
        Array.from({ length: b.rows }, () => `${letters[i++]}: ${b.blocks} : ${b.category}${b.recliner ? " recliner" : ""}`),
      );
      return [l.name, ...lines].join("\n");
    })
    .join("\n");
}

/** Price names that go with these halls, by category A..D, by kind of screen. */
export const HALL_LABELS = {
  multiplex: ["Recliner", "Prime", "Executive", "Classic"],
  lounge: ["Recliner", "Recliner", "Recliner", "Recliner"],
  single: ["Balcony", "First class", "Stalls", "Front stalls"],
} as const;

/** The typical hall for each screen template (the size picked for a real screen from what is known about it). */
export const STANDARD_HALLS: Record<string, string> = {
  // A recliner-only lounge screen: a few rows of wide seats either side of one aisle.
  "hall-lounge": hall([{ name: "Recliners", bands: [{ rows: 5, blocks: "5 | 5", category: "A", recliner: true }] }]),
  // Small screen, about 150 seats.
  "hall-s": hall([
    {
      name: "Stalls",
      bands: [
        { rows: 2, blocks: "4 | 9 | 4", category: "D" },
        { rows: 5, blocks: "4 | 10 | 4", category: "C" },
        { rows: 2, blocks: "4 | 10 | 4", category: "B" },
        { rows: 1, blocks: "3 | 6 | 3", category: "A", recliner: true },
      ],
    },
  ]),
  // Medium screen, about 260 seats.
  "hall-m": hall([
    {
      name: "Stalls",
      bands: [
        { rows: 3, blocks: "5 | 12 | 5", category: "D" },
        { rows: 6, blocks: "6 | 14 | 6", category: "C" },
        { rows: 2, blocks: "6 | 14 | 6", category: "B" },
        { rows: 1, blocks: "4 | 8 | 4", category: "A", recliner: true },
      ],
    },
  ]),
  // Large screen (a multiplex's screen 1), about 360 seats.
  "hall-l": hall([
    {
      name: "Stalls",
      bands: [
        { rows: 3, blocks: "6 | 14 | 6", category: "D" },
        { rows: 7, blocks: "7 | 16 | 7", category: "C" },
        { rows: 3, blocks: "7 | 16 | 7", category: "B" },
        { rows: 1, blocks: "4 | 10 | 4", category: "A", recliner: true },
      ],
    },
  ]),
  // Large-format screen (IMAX and similar): wider and steeper, no recliners.
  "hall-xl": hall([
    {
      name: "Stalls",
      bands: [
        { rows: 3, blocks: "7 | 18 | 7", category: "D" },
        { rows: 7, blocks: "9 | 20 | 9", category: "C" },
        { rows: 4, blocks: "9 | 20 | 9", category: "B" },
      ],
    },
  ]),
  // Single-screen theatre: stalls and a balcony, about 700 seats.
  "hall-single": singleScreen(700),
};

/**
 * A single-screen theatre of about `seats` seats (its published capacity, where OpenStreetMap or
 * Wikipedia gives one): a third in the balcony, the rest in the stalls.
 */
export function singleScreen(seats: number): string {
  const total = Math.max(200, Math.min(1500, Math.round(seats)));
  const balconyRows = Math.max(4, Math.min(14, Math.round((total / 3) / 30)));
  const perBalconyRow = Math.max(16, Math.min(40, Math.round(total / 3 / balconyRows)));
  const stallSeats = total - balconyRows * perBalconyRow;
  const stallRows = Math.max(8, Math.min(30, Math.round(stallSeats / 36)));
  const perStallRow = Math.max(20, Math.min(54, Math.round(stallSeats / stallRows)));
  const three = (n: number) => {
    const side = Math.round(n * 0.27);
    return `${side} | ${n - 2 * side} | ${side}`;
  };
  const two = (n: number) => `${Math.floor(n / 2)} | ${n - Math.floor(n / 2)}`;
  const front = Math.max(3, Math.round(stallRows * 0.3));
  return hall([
    {
      name: "Stalls",
      bands: [
        { rows: front, blocks: three(perStallRow - 4), category: "D" },
        { rows: stallRows - front, blocks: three(perStallRow), category: "B" },
      ],
    },
    { name: "Balcony", bands: [{ rows: balconyRows, blocks: two(perBalconyRow), category: "A" }] },
  ]);
}

/** The typical hall text for a screen: its template's, or a single screen sized to its capacity. */
export function standardHall(template: string, capacity?: number | null): string {
  if (template === "hall-single" && capacity) return singleScreen(capacity);
  return STANDARD_HALLS[template] ?? STANDARD_HALLS["hall-m"];
}
