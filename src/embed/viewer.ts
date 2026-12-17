/**
 * The 3D seat map as a component another site can mount: the booking site loads this bundle
 * (built by vite.embed.config.ts) and drives it with seat statuses that come from its server.
 * The viewer never decides who has a seat; it shows what it's told and reports clicks.
 */
import './embed.css';
import * as THREE from 'three';
import { CameraController } from '../camera/cameraController';
import { describeFacilities, findFacilities, nearbyFacilities } from '../data/facilities';
import { stadiumFromJson, type SeatRef, type Stadium } from '../data/loadData';
import { wordsFor } from '../data/sport';
import { Tickets } from '../data/tickets';
import type { CategoryId, PriceCategory, TicketData } from '../data/types';
import { describeView, viewNotes } from '../data/viewNotes';
import { findVipBoxes, vipPerks, VipBoxes } from '../data/vipBoxes';
import { attachKeyboard } from '../interaction/keyboard';
import { buildVipBoxes } from '../scene/vipBoxes';
import { mountHudControls } from '../ui/hud';
import { mountIntro } from '../ui/intro';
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
import { escapeHtml, sectionArea, seatNumbers, useSportLabels } from '../ui/labels';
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
  /** Venue name for the opening fly-in over the ground. Omit to open straight on the overview. */
  venueName?: string;
  /**
   * What a click on a seat does at first: 'view' flies into the seat and shows its card, as in the
   * stand-alone seat viewer (default); 'select' adds it to the selection straight away. The user
   * can switch between them in the viewer.
   */
  clickMode?: 'view' | 'select';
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
  // Glazed hospitality boxes over the main stand (not in a cinema). Their seats are still sold one
  // by one here; the box is the look and the perks. Worked out on a throwaway copy of the tickets.
  const boxes =
    stadium.data.sport === 'cinema' ? new VipBoxes([]) : new VipBoxes(findVipBoxes(stadium, new Tickets(ticketData(() => false), stadium)));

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
  // A cinema is seen from inside the auditorium: no ceiling over the rows (it would hide them from
  // every view above the seats), and no gates, car parks or neighbouring buildings outside.
  const cinema = data.sport === 'cinema';
  const shell = data.shell ? buildShell(data.shell) : null;
  const roof = data.shell && !cinema ? buildRoof(data.shell) : null;
  const details = data.shell ? buildDetails(data.shell) : null;
  const openings = data.shell ? buildOpenings(data.shell) : null;
  const surroundings = data.shell && !cinema ? buildSurroundings(data.shell) : null;
  for (const o of [aisles, handrails, shell, details, openings, roof?.group, surroundings]) if (o) ctx.scene.add(o);
  const vipGroup = boxes.boxes.length ? buildVipBoxes(stadium, boxes.boxes) : null;
  if (vipGroup) ctx.scene.add(vipGroup);
  const facilityList = cinema ? [] : findFacilities(data);
  const facilities = new FacilityLayer(facilityList);
  ctx.scene.add(facilities.group);
  const built: Array<THREE.Object3D | null | undefined> = [steps, aisles, handrails, shell, details, openings, roof?.group, vipGroup, pitch.getObjectByName('venue-structures')];
  const inner = buildClearance(built.filter((o): o is THREE.Object3D => !!o));
  const outer = surroundings ? buildClearance([surroundings], { cell: 2 }) : null;
  const clearance = outer ? (x: number, z: number) => Math.max(inner(x, z), outer(x, z)) : inner;
  const materialsOf = (names: string[]) =>
    names
      .map((name) => ctx.scene.getObjectByName(name))
      .filter((o): o is THREE.Mesh => o instanceof THREE.Mesh)
      .map((o) => o.material as THREE.MeshStandardMaterial);
  const boards: THREE.MeshStandardMaterial[] = [];
  pitch.getObjectByName('ad-boards')?.traverse((o) => {
    if (o instanceof THREE.Mesh) boards.push(o.material as THREE.MeshStandardMaterial);
  });
  lighting.attach(roof?.fixtures ?? null, boards, materialsOf(['roof-slab', 'facade', 'facade-cladding', 'apron', 'surroundings']), materialsOf(['facade-glass']));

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
  let clickMode = opts.clickMode ?? 'view';
  const setClickMode = (mode: 'view' | 'select') => {
    clickMode = mode;
    pointer.onSeatClick = mode === 'select' ? (ref) => opts.onSeatClick(indexOf(ref)) : null;
  };
  setClickMode(clickMode);
  pointer.seatStatus = (ref) => {
    const i = indexOf(ref);
    if (selected.has(i)) return { text: '● Selected', free: true, hint: 'Click to remove it from your selection' };
    const code = status[i];
    if (code === SEAT.held) return { text: '● Held by someone else', free: false, hint: 'Being booked right now, may come free again' };
    if (code === SEAT.booked) return { text: '✕ Booked', free: false, hint: 'Already sold' };
    if (code === SEAT.blocked) return { text: '✕ Not on sale', free: false, hint: 'Not available for this show' };
    return { text: '✓ Available', free: true, hint:
        clickMode === 'view'
          ? store.get().mode === 'seat'
            ? 'Click to move to this seat'
            : 'Click to see the view from this seat'
          : selected.size >= opts.maxSelect
            ? `You can pick up to ${opts.maxSelect} seats`
            : 'Click to select' };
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
    if (s.timeOfDay !== p.timeOfDay) lighting.setTime(s.timeOfDay);
    if (s.quality !== p.quality) applyQuality(s.quality, resolution, lighting, crowd, seats);
    if (s.showFacilities !== p.showFacilities) facilities.setShown(s.showFacilities);
    if (s.fov !== p.fov) camera.setSeatFov(s.fov);
    if (s.aim !== p.aim) camera.setAim(s.aim);
  });
  mountOverlay(overlay, stadium, store, actions, {
    orbit: 'Click a block to zoom in',
    section: 'Click a seat to see the view from it',
  });
  const hint = overlay.querySelector<HTMLElement>('#hint');
  const sectionHint = () =>
    clickMode === 'view' ? 'Click a seat to see the view from it' : 'Click seats to add them to your selection';

  // Top-right controls: what a seat click does, time of day, quality, facilities.
  const hud = document.createElement('div');
  hud.className = 'gs-hud';
  hud.innerHTML = `
    <div class="seg" role="radiogroup" aria-label="What a seat click does">
      <span class="seg-label" aria-hidden="true">Click</span>
      <label><input type="radio" name="gs-click" value="view" /><span>View seat</span></label>
      <label><input type="radio" name="gs-click" value="select" /><span>Quick select</span></label>
    </div>`;
  const clickSeg = hud.querySelector<HTMLElement>('.seg')!;
  const syncClickSeg = () => clickSeg.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.checked = i.value === clickMode));
  clickSeg.addEventListener('change', (e) => {
    setClickMode((e.target as HTMLInputElement).value as 'view' | 'select');
    if (store.get().mode === 'section' && hint) hint.textContent = sectionHint();
  });
  syncClickSeg();
  mountHudControls(hud, store);
  overlay.append(hud);
  store.subscribe((s, p) => {
    if (s.mode !== p.mode && s.mode === 'section' && hint) hint.textContent = sectionHint();
  });

  // The seat card: everything about the seat you are sitting in, and a button to take it.
  const card = document.createElement('section');
  card.className = 'gs-seatcard';
  card.setAttribute('aria-live', 'polite');
  card.setAttribute('aria-label', 'This seat');
  card.hidden = true;
  overlay.append(card);
  const priceOf = new Map(opts.categories.map((c) => [c.id, c]));
  const money = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: opts.currency ?? 'INR', maximumFractionDigits: 0 }).format(n);
  const words = wordsFor(data);
  const row = (label: string, text: string, cls = '') => `<div class="gs-row"><dt>${label}</dt><dd class="${cls}">${escapeHtml(text)}</dd></div>`;
  const renderCard = () => {
    const s = store.get();
    const ref = s.mode === 'seat' ? s.selectedSeat : null;
    card.hidden = !ref;
    host.classList.toggle('gs-in-seat', !!ref);
    if (!ref) return;
    const i = indexOf(ref);
    const n = seatNumbers(stadium, ref);
    const sec = stadium.sections[ref.section];
    const cat = priceOf.get(opts.sectionCategory[ref.section]);
    const box = boxes.boxOf(ref);
    const mine = selected.has(i);
    const code = status[i];
    const free = code === SEAT.available;
    const statusText = mine ? '● In your selection' : code === SEAT.held ? '● Held by someone else' : code === SEAT.booked ? '✕ Booked' : code === SEAT.blocked ? '✕ Not on sale' : '✓ Available';
    const button = mine
      ? '<button type="button" class="btn" data-act="toggle">Remove from selection</button>'
      : !free
        ? '<button type="button" class="btn" disabled>Not available</button>'
        : selected.size >= opts.maxSelect
          ? `<button type="button" class="btn" disabled>Up to ${opts.maxSelect} seats per booking</button>`
          : `<button type="button" class="btn btn-primary" data-act="toggle">Select this seat${cat ? ` · ${money(cat.price)}` : ''}</button>`;
    card.innerHTML = `
      <header>
        <p class="gs-kicker">${box ? `<span class="gs-vip">★ VIP ${escapeHtml(box.name)}</span>` : escapeHtml(sectionArea(stadium, sec))}</p>
        <h3>Section ${escapeHtml(n.section)} · Row ${escapeHtml(n.row)} · Seat ${n.seat}</h3>
      </header>
      <dl>
        ${cat ? row('Ticket', `${cat.label} · ${money(cat.price)}`) : ''}
        ${row('Status', statusText, mine || free ? 'status-free' : 'status-sold')}
        ${describeView(viewNotes(stadium, ref), words).map(([l, t]) => row(l, t)).join('')}
        ${describeFacilities(facilityList, stadium.eye(ref)).map(([l, t]) => row(l, t)).join('')}
      </dl>
      ${box ? `<ul class="gs-perks">${vipPerks(data).map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : ''}
      <div class="gs-card-actions">${button}</div>
      <p class="muted gs-keys">Arrow keys: next seat · W A S D: look around · Esc: overview</p>`;
  };
  card.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act="toggle"]');
    const ref = store.get().selectedSeat;
    if (btn && ref) opts.onSeatClick(indexOf(ref));
  });
  store.subscribe((s, p) => {
    if (s.mode !== p.mode || s.selectedSeat !== p.selectedSeat) renderCard();
  });
  const detachKeys = attachKeyboard(store, actions);

  // Fly in over the ground on the first visit, as the stand-alone viewer does.
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.webdriver;
  if (opts.venueName && !quiet && !cinema) {
    camera.playIntro();
    // Signs over the whole ground would bury the title; they come back as the flight lands.
    facilities.setShown(false);
    const title = mountIntro(overlay, opts.venueName, () => camera.skipIntro());
    const watch = () => {
      if (camera.introPlaying) return void requestAnimationFrame(watch);
      title.hide();
      facilities.setShown(store.get().showFacilities);
    };
    requestAnimationFrame(watch);
  }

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
    renderCard();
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
      detachKeys();
      ctx.renderer.setAnimationLoop(null);
      ctx.renderer.dispose();
      ctx.renderer.forceContextLoss();
      host.innerHTML = '';
      host.classList.remove('gs-viewer', 'gs-in-seat');
    },
  };
}

export type { Stadium };
