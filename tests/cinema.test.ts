import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cinemaOverview } from '../src/camera/cameraController.ts';
import { Stadium } from '../src/data/loadData.ts';
import type { StadiumData } from '../src/data/types.ts';
import { buildAisles, findAisles } from '../src/scene/aisles.ts';
import { buildClearance } from '../src/scene/clearance.ts';
import { buildDetails } from '../src/scene/details.ts';
import { buildOpenings } from '../src/scene/openings.ts';
import { buildHandrails } from '../src/scene/rails.ts';
import { buildShell, buildSteps } from '../src/scene/stands.ts';
import { buildHall, parseLayout } from '../web/lib/halls/layout.ts';
import { singleScreen, STANDARD_HALLS } from '../web/lib/halls/standard.ts';

/** The site's cinema halls (web/lib/halls): typical Indian screens, and halls a cinema types. */
const halls = Object.entries({ ...STANDARD_HALLS, 'single-1200': singleScreen(1200) }).map(([name, text]) => {
  const r = parseLayout(text);
  if (!r.ok) throw new Error(r.error);
  return { name, data: buildHall(r.layout, name).model as unknown as StadiumData };
});

describe('cinema halls', () => {
  it.each(halls)('$name builds: steps, aisles, rails, walls', ({ data }) => {
    expect(buildSteps(data)).toBeTruthy();
    expect(buildShell(data.shell!)).toBeTruthy();
    // These have nothing to draw in some halls; they must still build without throwing.
    buildAisles(data);
    buildHandrails(data, findAisles(data));
    buildDetails(data.shell!);
    buildOpenings(data.shell!);
  });

  it.each(halls)('$name: the overview shows every seat and the screen, on a laptop and a phone', ({ data }) => {
    const stadium = new Stadium(data);
    for (const aspect of [16 / 9, 9 / 16]) {
    const { pos, target } = cinemaOverview(stadium, aspect);
    // Behind the back row and above the top of the seating, looking forward at the screen.
    const back = Math.max(...data.sections.flatMap((s) => s.rows.map((r) => r.seats[0][3])));
    expect(pos.z).toBeGreaterThan(back);
    expect(target.z).toBeLessThan(pos.z);
    const screen = -data.pitch.width / 2;
    const points = [
      ...data.sections.flatMap((s) => s.rows.flatMap((r) => r.seats.map((t) => new THREE.Vector3(t[1], t[2] + 1, t[3])))),
      new THREE.Vector3(-data.pitch.length / 2, 1.4, screen),
      new THREE.Vector3(data.pitch.length / 2, 1.4, screen),
    ];
      const cam = new THREE.PerspectiveCamera(45, aspect, 0.5, 2000);
      cam.position.copy(pos);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let fill = 0;
      for (const p of points) {
        const v = p.clone().project(cam);
        expect(Math.abs(v.x), `x at aspect ${aspect.toFixed(2)}`).toBeLessThanOrEqual(1);
        expect(Math.abs(v.y), `y at aspect ${aspect.toFixed(2)}`).toBeLessThanOrEqual(1);
        fill = Math.max(fill, Math.abs(v.x), Math.abs(v.y));
      }
      // Not lost in the distance either: the hall fills most of the view.
      expect(fill).toBeGreaterThan(0.55);
    }
  });

  it.each(halls)('$name: the overview camera sits clear of the walls and steps', ({ data }) => {
    const built: THREE.Object3D[] = [buildSteps(data), buildShell(data.shell!)];
    const clearance = buildClearance(built);
    for (const aspect of [16 / 9, 9 / 16]) {
      const { pos } = cinemaOverview(new Stadium(data), aspect);
      expect(pos.y).toBeGreaterThan(clearance(pos.x, pos.z));
    }
  });
});
