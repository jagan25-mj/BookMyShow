/**
 * The 3D seat map as a component another site can mount: the booking site loads this bundle
 * (built by vite.embed.config.ts) and drives it with seat statuses that come from its server.
 * The viewer never decides who has a seat; it shows what it's told and reports clicks.
 */
import './embed.css';
import * as THREE from 'three';
import { CameraController } from '../camera/cameraController';
import { findFacilities, nearbyFacilities } from '../data/facilities';
import { stadiumFromJson, type SeatRef, type Stadium } from '../data/loadData';
import { wordsFor } from '../data/sport';
import { Tickets } from '../data/tickets';
import type { CategoryId, PriceCategory, TicketData } from '../data/types';
import { Picker } from '../interaction/picking';
import { PointerInput } from '../interaction/pointer';
import { buildAisles, findAisles } from '../scene/aisles';
import { buildClearance } from '../scene/clearance';
import { Crowd } from '../scene/crowd';
import { buildDetails } from '../scene/details';
import { FacilityLayer } from '../scene/facilities';
import { SectionLabels } from '../scene/labels';
import { Lighting } from '../scene/lighting';
import { buildOpenings } from '../scene/openings';
import { buildPitch } from '../scene/pitch';
import { AdaptiveResolution, applyQuality, defaultQuality } from '../scene/quality';
import { buildHandrails } from '../scene/rails';
import { buildRoof } from '../scene/roof';
import { createScene } from '../scene/sceneSetup';
import { SeatLayer } from '../scene/seats';
import { buildShell, buildSteps } from '../scene/stands';
import { buildSurroundings } from '../scene/surroundings';
import { createActions } from '../state/actions';
import { createStore, initialState, type AppState } from '../state/store';
import { seatNumbers, useSportLabels } from '../ui/labels';
import { mountOverlay } from '../ui/overlay';
import { Tooltip } from '../ui/tooltip';

/** Seat status codes, as the server's snapshot sends them. */
export const SEAT = { available: 0, held: 1, booked: 2, blocked: 3 } as const;

/** The booking site's seat colours. */
const COLORS = {
  available: new THREE.Color('#22a559'),
  vip: new THREE.Color('#d4af37'),
  selected: new THREE.Color('#2f6fed'),
  held: new THREE.Color('#f08a24'),
  booked: new THREE.Color('#c2362f'),
  blocked: new THREE.Color('#4a4f57'),
};

export interface ViewerCategory {
  id: string;
  label: string;
  /** Whole rupees, for the tooltip. */
  price: number;
}

export interface ViewerOptions {
  /** URL of the venue's stadium.json. */
  stadiumUrl: string;
  currency?: string;
  categories: ViewerCategory[];
  /** Price category id of each section, by section index. */
  sectionCategory: string[];
  /** Category that is shown gold as VIP. */
  vipCategory?: string;
  /** One status code per seat, in seat-index order. */
  status: Uint8Array;
  /** Seats the user has picked or holds, by seat index. */
  selected?: number[];
  maxSelect: number;
  /** A free seat was clicked: the host decides whether to add or remove it. */
  onSeatClick(index: number): void;
}

export interface SeatInfo {
  index: number;
  sectionIndex: number;
  code: string;
  section: string;
  row: string;
  seat: number;
}

export interface StadiumViewer {
  readonly totalSeats: number;
  setStatus(status: Uint8Array): void;
  setSelected(indexes: number[]): void;
  viewSeat(index: number): void;
  overview(): void;
  seatInfo(index: number): SeatInfo | null;
  destroy(): void;
}

const PALETTE = ['#D55E00', '#E69F00', '#56B4E9', '#009E73'];
const PATTERNS: PriceCategory['pattern'][] = ['solid', 'stripes', 'dots', 'cross'];

export async function createStadiumViewer(host: HTMLElement, opts: ViewerOptions): Promise<StadiumViewer> {
  const res = await fetch(opts.stadiumUrl);
  if (!res.ok) throw new Error(`Could not load the seat map (${res.status})`);
  const stadium = stadiumFromJson(await res.json());
  if (opts.status.length !== stadium.totalSeats) {
    throw new Error(`Seat map has ${stadium.totalSeats} seats but the event has ${opts.status.length}`);
  }
  useSportLabels(wordsFor(stadium.data));

  // Seat index <-> section/row/seat.
  const offsets: number[] = [];
  stadium.meta.reduce((n, m, i) => ((offsets[i] = n), n + m.seatCount), 0);
  const indexOf = (ref: SeatRef) => offsets[ref.section] + stadium.instanceIndex(ref);
  const refOf = (index: number): SeatRef | null => {
    if (!(index >= 0 && index < stadium.totalSeats)) return null;
    let lo = 0;
    let hi = offsets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (offsets[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    const local = index - offsets[lo];
    const starts = stadium.meta[lo].rowStart;
    let row = starts.length - 1;
    while (row > 0 && starts[row] > local) row--;
    return { section: lo, row, seat: local - starts[row] };
  };

  let status = opts.status;
  let selected = new Set(opts.selected ?? []);

  const categories: PriceCategory[] = opts.categories.map((c, i) => ({
    id: c.id as CategoryId,
    label: c.label,
    price: c.price,
    color: PALETTE[i % PALETTE.length],
    pattern: PATTERNS[i % PATTERNS.length],
  }));
  const ticketData = (soldIf: (code: number) => boolean): TicketData => ({
    version: 1,
    currency: opts.currency ?? 'INR',
    categories,
    sections: Object.fromEntries(stadium.sections.map((s, i) => [s.id, { category: opts.sectionCategory[i] as CategoryId }])),
    sold: Object.fromEntries(
      stadium.sections.map((s, si) => {
        const keys: string[] = [];
        s.rows.forEach((row, ri) =>
          row.seats.forEach((seat, ki) => {
            if (soldIf(status[offsets[si] + stadium.meta[si].rowStart[ri] + ki])) keys.push(`R${String(row.n).padStart(2, '0')}-N${String(seat[0]).padStart(2, '0')}`);
          }),
        );
        return [s.id, keys];
      }),
    ),
  });
  // Seats the user can't click: anything not free, unless it is in their own selection.
  const tickets = new Tickets(ticketData(() => false), stadium);
  const syncTaken = (sections?: Iterable<number>) => {
    for (const si of sections ?? stadium.sections.keys()) {
      const n = stadium.meta[si].seatCount;
      const taken: number[] = [];
      const free: number[] = [];
      for (let i = 0; i < n; i++) {
        const idx = offsets[si] + i;
        (status[idx] !== SEAT.available && !selected.has(idx) ? taken : free).push(i);
      }
      tickets.setSold(si, taken, true);
      tickets.setSold(si, free, false);
    }
  };
  syncTaken();

  host.classList.add('gs-viewer');
  host.innerHTML = `
    <div class="gs-viewport"></div>
    <div class="gs-overlay stage-overlay"></div>
    <div class="tooltip" role="tooltip" hidden></div>`;
  const viewport = host.querySelector<HTMLElement>('.gs-viewport')!;
  const overlay = host.querySelector<HTMLElement>('.gs-overlay')!;

  const ctx = createScene(viewport);
  const data = stadium.data;
  const lighting = new Lighting(ctx.scene, ctx.renderer, data.shell);
  const pitch = buildPitch(data, ctx.renderer.capabilities.getMaxAnisotropy());
  const steps = buildSteps(data);
  ctx.scene.add(pitch, steps);
  const aisles = buildAisles(data);
  const handrails = buildHandrails(data, findAisles(data));
  const shell = data.shell ? buildShell(data.shell) : null;
  const roof = data.shell ? buildRoof(data.shell) : null;
  const details = data.shell ? buildDetails(data.shell) : null;
  const openings = data.shell ? buildOpenings(data.shell) : null;
  const surroundings = data.shell ? buildSurroundings(data.shell) : null;
  for (const o of [aisles, handrails, shell, details, openings, roof?.group, surroundings]) if (o) ctx.scene.add(o);
  const facilityList = findFacilities(data);
  const facilities = new FacilityLayer(facilityList);
  ctx.scene.add(facilities.group);
  const built: Array<THREE.Object3D | null | undefined> = [steps, aisles, handrails, shell, details, openings, roof?.group, pitch.getObjectByName('venue-structures')];
  const inner = buildClearance(built.filter((o): o is THREE.Object3D => !!o));
  const outer = surroundings ? buildClearance([surroundings], { cell: 2 }) : null;
  const clearance = outer ? (x: number, z: number) => Math.max(inner(x, z), outer(x, z)) : inner;
  const materialsOf = (names: string[]) =>
    names
      .map((name) => ctx.scene.getObjectByName(name))
      .filter((o): o is THREE.Mesh => o instanceof THREE.Mesh)
      .map((o) => o.material as THREE.MeshStandardMaterial);
  lighting.attach(roof?.fixtures ?? null, [], materialsOf(['roof-slab', 'facade', 'facade-cladding', 'apron', 'surroundings']), materialsOf(['facade-glass']));

  const seats = new SeatLayer(stadium);
  // People in the seats already booked when the page opened, so a seat view looks like a real crowd.
  const crowd = new Crowd(stadium, new Tickets(ticketData((c) => c === SEAT.booked), stadium));
  const labels = new SectionLabels(stadium, tickets);
  ctx.scene.add(seats.group, crowd.group, seats.marker, labels.group);

  const store = createStore<AppState>({
    ...initialState,
    quality: defaultQuality(),
    showFacilities: true,
    filters: { ...initialState.filters, minPrice: tickets.minPrice, maxPrice: tickets.maxPrice },
  });
  const camera = new CameraController(ctx.camera, ctx.renderer.domElement, stadium, clearance);
  const actions = createActions(store, camera, stadium);
  const occluders = ([shell, openings, roof?.group, surroundings] as Array<THREE.Object3D | null | undefined>).filter((o): o is THREE.Object3D => !!o);
  const picker = new Picker(stadium, seats, ctx.camera, occluders);
  const tooltip = new Tooltip(host.querySelector<HTMLElement>('.tooltip')!, host);
  const pointer = new PointerInput(ctx.renderer.domElement, stadium, store, tickets, picker, camera, actions, tooltip);

  const vipCat = opts.vipCategory ?? 'A';
  seats.setBaseColor((ref, out) => {
    const i = indexOf(ref);
    if (selected.has(i)) return void out.copy(COLORS.selected);
    switch (status[i]) {
      case SEAT.held:
        return void out.copy(COLORS.held);
      case SEAT.booked:
        return void out.copy(COLORS.booked);
      case SEAT.blocked:
        return void out.copy(COLORS.blocked);
      default:
        out.copy(opts.sectionCategory[ref.section] === vipCat ? COLORS.vip : COLORS.available);
    }
  });
  pointer.onSeatClick = (ref) => opts.onSeatClick(indexOf(ref));
  pointer.seatStatus = (ref) => {
    const i = indexOf(ref);
    if (selected.has(i)) return { text: '● Selected', free: true, hint: 'Click to remove it from your selection' };
    const code = status[i];
    if (code === SEAT.held) return { text: '● Held by someone else', free: false, hint: 'Being booked right now, may come free again' };
    if (code === SEAT.booked) return { text: '✕ Booked', free: false, hint: 'Already sold' };
    if (code === SEAT.blocked) return { text: '✕ Not on sale', free: false, hint: 'Not available for this show' };
    return { text: '✓ Available', free: true, hint: selected.size >= opts.maxSelect ? `You can pick up to ${opts.maxSelect} seats` : 'Click to select' };
  };

  store.subscribe((s, p) => {
    if (s.focusedSection !== p.focusedSection || s.mode !== p.mode) return seats.invalidate();
    const touched = (x: AppState) =>
      [x.hoveredSection, x.hoveredSeat?.section, x.selectedSeat?.section].filter((v): v is number => v != null);
    if (s.hoveredSection !== p.hoveredSection || s.hoveredSeat !== p.hoveredSeat || s.selectedSeat !== p.selectedSeat) {
      seats.paint(s, new Set([...touched(s), ...touched(p)]));
    }
    if (s.mode === p.mode && s.selectedSeat === p.selectedSeat) return;
    if (s.mode !== 'seat' || !s.selectedSeat) return facilities.setFocus(null);
    const n = nearbyFacilities(facilityList, stadium.eye(s.selectedSeat));
    facilities.setFocus([n.gate, n.exit, n.washroom, n.parking].flatMap((x) => (x ? [x.facility] : [])));
  });
  seats.invalidate();

  const resolution = new AdaptiveResolution(ctx.renderer);
  lighting.setTime(store.get().timeOfDay);
  applyQuality(store.get().quality, resolution, lighting, crowd, seats);
  camera.setSeatFov(store.get().fov);
  camera.setAim(store.get().aim);
  camera.onFovWheel = (fov) => actions.setFov(fov);
  store.subscribe((s, p) => {
    if (s.fov !== p.fov) camera.setSeatFov(s.fov);
    if (s.aim !== p.aim) camera.setAim(s.aim);
  });
  mountOverlay(overlay, stadium, store, actions, {
    orbit: 'Click a block to zoom in',
    section: 'Click seats to select them · use “View” in your selection to sit there',
  });

  let last = performance.now();
  ctx.renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    camera.update(dt);
    pointer.update();
    seats.updateLod(ctx.camera);
    crowd.updateLod(ctx.camera);
    lighting.update(ctx.camera);
    const s = store.get();
    seats.flush(s);
    crowd.hideSeat(s.mode === 'seat' ? s.selectedSeat : null);
    seats.updateMarker(s.selectedSeat, s.mode !== 'seat', ctx.camera, now / 1000);
    labels.group.visible = s.showLabels && s.mode !== 'seat';
    if (labels.group.visible) labels.update(ctx.camera);
    ctx.renderer.render(ctx.scene, ctx.camera);
  });

  const repaintChanged = (before: Uint8Array | null, beforeSel: Set<number>) => {
    const sections = new Set<number>();
    for (let si = 0; si < offsets.length; si++) {
      const end = offsets[si] + stadium.meta[si].seatCount;
      for (let i = offsets[si]; i < end; i++) {
        if ((before && before[i] !== status[i]) || beforeSel.has(i) !== selected.has(i)) {
          sections.add(si);
          break;
        }
      }
    }
    if (!sections.size) return;
    syncTaken(sections);
    seats.paint(store.get(), sections);
  };

  return {
    totalSeats: stadium.totalSeats,
    setStatus(next) {
      if (next.length !== stadium.totalSeats) return;
      const before = status;
      status = next;
      repaintChanged(before, selected);
    },
    setSelected(indexes) {
      const before = selected;
      selected = new Set(indexes);
      repaintChanged(null, before);
    },
    viewSeat(index) {
      const ref = refOf(index);
      if (ref) actions.viewSeat(ref);
    },
    overview() {
      actions.overview();
    },
    seatInfo(index) {
      const ref = refOf(index);
      if (!ref) return null;
      const n = seatNumbers(stadium, ref);
      return { index, sectionIndex: ref.section, code: stadium.id(ref), ...n };
    },
    destroy() {
      ctx.renderer.setAnimationLoop(null);
      ctx.renderer.dispose();
      ctx.renderer.forceContextLoss();
      host.innerHTML = '';
      host.classList.remove('gs-viewer');
    },
  };
}

export type { Stadium };
