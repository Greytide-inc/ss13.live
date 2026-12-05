// tile-dump - One map tile as the list of appearances a living player would see there, in appearance-dump's
// per-tile format ({x, y, appearances}). Shared by station-dump.ts (the whole station) and
// client-dump.ts (the tiles around a client's eye).

import { type VM, type DMAtom, DMObject, live } from "../vm/index.js";
import { buildAppearance, SEE_INVISIBLE_LIVING, type BuiltAppearance, type Tile } from "../appearance/appearance.js";


function invisibilityOf(a: DMAtom): number {
	const v = a.getVar("invisibility");
	return typeof v === "number" ? v : 0;
}

/** The tile at (x, y, z), or null if there is no turf there. `counts` (optional) is incremented
 *  with how many objs/mobs were drawn and how many were hidden by invisibility. `withArea` also adds
 *  the turf's area (BYOND draws an area on each of its turfs; tg's areas are invisibility 20, and
 *  unlit ones carry a /obj/effect/fullbright overlay on the lighting plane). */
export function buildTile(vm: VM, x: number, y: number, z: number, counts?: { drawn: number; hidden: number }, withArea = false): Tile | null {
	const turf = vm.map.turfAt(x, y, z);
	if (!turf) return null;
	const appearances: BuiltAppearance[] = [buildAppearance(turf)];
	const area = withArea ? live(vm.getField(turf, "loc")) : null;
	if (area instanceof DMObject && invisibilityOf(area as DMAtom) <= SEE_INVISIBLE_LIVING) appearances.push(buildAppearance(area));
	for (const c of turf.contents) {
		if (invisibilityOf(c) > SEE_INVISIBLE_LIVING) {
			if (counts) counts.hidden++;
			continue;
		}
		appearances.push(buildAppearance(c));
		if (counts) counts.drawn++;
	}
	appearances.sort((a, b) => a.plane - b.plane || a.layer - b.layer);
	return { x, y, appearances };
}
