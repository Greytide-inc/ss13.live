// live-light - the light your mob carries, drawn by the page for liveClientView: it moves with the mob as drawn instead of a tile per server step.
// makeCarriedLight(ctx) returns what liveClientView calls; makeLightFades() is every lighting object's fade from its old look to its new one.

import type { BuiltAppearance } from "../appearance/appearance.js";
import type { viewStats as ViewStats } from "./client-scene.js";
import type { makeMovePredict } from "./live-move.js";
import { cornersOf, lessLight, parseLight, strengthAt, type CarriedLight } from "./carried-light.js";
import { glideAt, type Glide } from "./glide.js";
import { isLighting, TILE_PX } from "./station-client.js";

/** What liveClientView shares with the carried light. */
export interface CarriedLightCtx {
	apps: Map<number, BuiltAppearance>;
	tiles: Map<number, { x: number; y: number; ids: number[] }>;
	idx: Map<number, number | Set<number>>;
	idxAdd: (id: number, key: number) => void;
	idxDel: (id: number, key: number) => void;
	dirty: Set<number>;
	glides: Map<number, Glide>;
	fades: ReturnType<typeof makeLightFades>;
	mv: ReturnType<typeof makeMovePredict>;
	viewStats: typeof ViewStats;
	markId: (id: number) => void;
}

// ?carrylight=0 turns the carried light off. Ids CARRIED_ID0 and down are the page's own lighting tiles for it, redone on every update: the
// server's tiles and looks may have changed under them.
// The tiles stay put and only each corner's strength follows the mob: a light shape that glided with the mob lit wall corners mid-step, then
// snapped back when the next shape came (the seclite flicker round corners in dark maint).
// One item per corner, so alphas can change every frame while the four looks change only when the light does.
export const CARRIED_ID0 = -1000000;

/** How long a light's change takes: as long as the latest glide if it was under 500 ms ago (the light's update can come a tick or two after the step), else `none`. */
const fadeMs = (lastGlide: { at: number; ms: number }, now: number, none: number): number =>
	now - lastGlide.at < 500 ? Math.max(50, Math.min(400, lastGlide.ms)) : none;

// Light fades: a lighting object whose look changed is drawn as a mix of its old look and the new one, moving from old to new over the time of the latest
// glide: a carried light then slides with its carrier instead of jumping a tile per step. Lighting objects are BLEND_ADD (they add up on their plane), so
// the looks are drawn with alphas that sum to 1: one at full alpha under another at part alpha would be too bright. 2017 tg sets the new colours at once.
// ?lightfade=0: lights change at once.
export function makeLightFades(viewStats: typeof ViewStats) {
	const on = new URLSearchParams(location.search).get("lightfade") !== "0";
	// Per id: the looks oldest first, each later one coming in from its t0; the last is apps.get(id).
	const fades = new Map<number, { a: BuiltAppearance; t0: number; ms: number }[]>();
	let fresh: { ms: number }[] = []; // fades started by the update being applied: settle() sets their length once its moves are known
	return {
		on,
		fades,
		/** An id's new look `a` (old: its look until now, if any; none on a full update): a lighting object's starts fading in. */
		change(id: number, old: BuiltAppearance | undefined, a: BuiltAppearance, arrived: number): void {
			if (!on || !old || !isLighting(old) || !isLighting(a)) return;
			let lf = fades.get(id);
			if (!lf) fades.set(id, (lf = [{ a: old, t0: 0, ms: 0 }]));
			lf.push({ a, t0: arrived, ms: 100 });
			fresh.push(lf[lf.length - 1]);
			viewStats.lightFades++;
			if (lf.length > 4) lf.shift(); // many changes inside one fade: the oldest look goes
		},
		/** After an update's moves: its new fades last as long as the latest glide. */
		settle(lastGlide: { at: number; ms: number }, now: number): void {
			for (const f of fresh) f.ms = fadeMs(lastGlide, now, f.ms);
			fresh = [];
		},
		/** id's looks at `now` while it fades, each at its share, pushed on `list` (base: its look now); false when it isn't fading. */
		pushLooks(
			id: number,
			base: BuiltAppearance,
			now: number,
			g: Glide | undefined,
			list: { id: number; a: BuiltAppearance; g: Glide | undefined }[],
		): boolean {
			const lf = fades.size ? fades.get(id) : undefined;
			if (!lf) return false;
			const w: number[] = new Array(lf.length); // each look's share: how far it has come in, times what the later ones have left of it
			let rest = 1;
			for (let i = lf.length - 1; i > 0; i--) {
				const k = Math.max(0, Math.min(1, (now - lf[i].t0) / lf[i].ms));
				w[i] = k * rest;
				rest *= 1 - k;
			}
			w[0] = rest;
			for (let i = 0; i < lf.length; i++) {
				const la = i === lf.length - 1 ? base : lf[i].a;
				list.push({ id, a: w[i] === 1 ? la : { ...la, alpha: la.alpha * w[i] }, g });
			}
			return true;
		},
		/** At the top of a rebuild: finished fades go (their tile is still dynamic, so this frame draws the new look alone); mark(id) for each still running. Returns how many run. */
		expire(now: number, mark: (id: number) => void): number {
			let n = 0;
			for (const [id, lf] of fades) {
				const top = lf[lf.length - 1];
				if (now >= top.t0 + top.ms) fades.delete(id);
				else {
					n++;
					mark(id);
				}
			}
			return n;
		},
		/** The carried light took itself out of `server`: a fade under way keeps `ours` as a look to come (once the next update makes it an older look, it is drawn as it is: light doubled). */
		swapLook(id: number, server: BuiltAppearance, ours: BuiltAppearance): void {
			for (const e of fades.get(id) ?? []) if (e.a === server) e.a = ours;
		},
	};
}

export function makeCarriedLight(ctx: CarriedLightCtx) {
	const { apps, tiles, idx, idxAdd, idxDel, dirty, glides, fades, mv, viewStats, markId } = ctx;
	const carryOn = new URLSearchParams(location.search).get("carrylight") !== "0";
	let carried: CarriedLight | null = null,
		carriedN = 0;
	const carriedTiles = new Map<number, number>(); // our id -> the tile key it was put on
	const lessened = new Map<number, { server: BuiltAppearance; ours: BuiltAppearance }>(); // real lighting objects drawn with the light taken out
	const wck = (wcx: number, wcy: number): number => wcx * 8192 + wcy; // a corner in world half tiles (odd)
	let mask = new Set<number>(),
		maskOld: Set<number> | null = null,
		maskFade = { t0: 0, ms: 1 },
		appliedAt = { x: 0, y: 0 }; // appliedAt: the sources' applied turf
	let cornerLooks: BuiltAppearance[] = [],
		cornerKey = ""; // per matrix row (SW, SE, NW, NE): the light's look on that corner alone
	/** Our tile's draw looks at `now`: per corner the light reaches, its look at the alpha for the light there. dyn: it changes while the mob glides or the mask fades. */
	const carriedLooksAt = (id: number, now: number): { looks: BuiltAppearance[]; dyn: boolean } => {
		const key = carriedTiles.get(id),
			l = carried,
			at = l && idx.get(l.mob);
		if (key === undefined || !l || typeof at !== "number") return { looks: [], dyn: false };
		const g = glides.size ? glides.get(l.mob) : undefined,
			gv = (g && glideAt(g, now)) ?? [0, 0];
		const px = (at % 65536) + gv[0] / TILE_PX - appliedAt.x,
			py = Math.floor(at / 65536) + gv[1] / TILE_PX - appliedAt.y; // the source as drawn, from the applied turf
		const k = maskOld ? Math.max(0, Math.min(1, (now - maskFade.t0) / maskFade.ms)) : 1,
			tx = (key % 65536) - appliedAt.x,
			ty = Math.floor(key / 65536) - appliedAt.y;
		const looks: BuiltAppearance[] = [];
		cornersOf(tx, ty).forEach(([cx, cy], row) => {
			const w = 2 * appliedAt.x + cx,
				h = 2 * appliedAt.y + cy,
				wk = wck(w, h),
				m = (mask.has(wk) ? k : 0) + (maskOld?.has(wk) ? 1 - k : 0);
			const a = m > 0 ? 255 * Math.min(1, m * strengthAt(l, cx, cy, px, py)) : 0;
			if (a >= 0.5) looks.push({ ...cornerLooks[row], alpha: a });
		});
		return { looks, dyn: !!g || k < 1 };
	};
	const applyCarried = (fresh: number[] | undefined): void => {
		for (const [id, key] of carriedTiles) {
			const t = tiles.get(key);
			if (t && t.ids.includes(id)) {
				t.ids = t.ids.filter((i) => i !== id);
				idxDel(id, key);
				dirty.add(key);
			}
			apps.delete(id);
		}
		carriedTiles.clear();
		carriedN = 0;
		for (const [id, e] of lessened)
			if (apps.get(id) === e.ours) {
				apps.set(id, e.server);
				markId(id);
			}
		lessened.clear();
		const was = carried;
		if (fresh) carried = carryOn ? parseLight(fresh) : null;
		if (!carried) {
			mask = new Set();
			maskOld = null;
			return;
		}
		const l = carried,
			at = idx.get(l.mob);
		if (typeof at !== "number") return;
		const mx = at % 65536,
			my = Math.floor(at / 65536),
			now = performance.now();
		if (fresh) {
			const old = mask;
			appliedAt = { x: mx + l.ax, y: my + l.ay };
			mask = new Set(
				[...l.bases.keys()].map((c) => {
					const cx = Math.floor(c / 8192) - 4096,
						cy = (c % 8192) - 4096;
					return wck(2 * appliedAt.x + cx, 2 * appliedAt.y + cy);
				}),
			);
			const going = maskOld && now < maskFade.t0 + maskFade.ms ? maskOld : null; // mid-fade: what the old mask still shows goes on fading out with it
			if (fades.on && was && was.mob === l.mob && old.size) {
				maskOld = going ? new Set([...old, ...going]) : old;
				maskFade = { t0: now, ms: fadeMs(mv.lastGlide, now, 100) };
			} else maskOld = null;
		}
		if (maskOld && now >= maskFade.t0 + maskFade.ms) maskOld = null;
		const ck = l.colour.join(",");
		const lightingOf = (key: number): number | undefined =>
			tiles.get(key)?.ids.find((i) => {
				const a = apps.get(i);
				return i > CARRIED_ID0 && !!a && isLighting(a);
			});
		for (const [tx, ty] of l.tiles) {
			// the server's tiles under the light: the light taken out
			const rk = appliedAt.x + tx + (appliedAt.y + ty) * 65536,
				rid = lightingOf(rk);
			if (rid === undefined) continue;
			const server = apps.get(rid)!,
				m = lessLight(server.iconState, server.color, l, tx, ty);
			if (!m) continue;
			const ours = { ...server, iconState: "", color: m };
			lessened.set(rid, { server, ours });
			apps.set(rid, ours);
			markId(rid);
			fades.swapLook(rid, server, ours);
		}
		const ours = new Set<number>(); // the tiles round every corner the mask (old or new) lights
		for (const set of maskOld ? [mask, maskOld] : [mask])
			for (const c of set) {
				const w = Math.floor(c / 8192),
					h = c % 8192;
				for (const x of [(w - 1) / 2, (w + 1) / 2]) for (const y of [(h - 1) / 2, (h + 1) / 2]) ours.add(x + y * 65536);
			}
		for (const ok of ours) {
			const oid = lightingOf(ok);
			if (oid === undefined) continue; // no lighting object there (space, an always-lit area): nothing to light
			if (cornerKey !== ck || !cornerLooks.length) {
				cornerKey = ck;
				cornerLooks = [0, 1, 2, 3].map((row) => {
					const m = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
					for (let k = 0; k < 3; k++) m[row * 4 + k] = l.colour[k];
					return { ...apps.get(oid)!, iconState: "", color: m, alpha: 255, overlays: [] };
				});
			}
			const id = CARRIED_ID0 - carriedN++,
				t = tiles.get(ok)!;
			apps.set(id, { ...cornerLooks[0], alpha: 0 }); // a stand-in (nothing) for the paths that take one look per id: carriedLooksAt draws it
			t.ids = [...t.ids, id];
			idxAdd(id, ok);
			dirty.add(ok);
			carriedTiles.set(id, ok);
		}
		viewStats.carriedTiles = carriedN;
		viewStats.lessenedTiles = lessened.size;
	};
	/** Whether an update with no new light (its looks already applied) can change what applyCarried put down: a tile list (it drops our ids), a
	 *  lighting look (one we took the light out of, or one now on a tile the light reaches), the carrier gone, the old shape's fade over. Else redoing
	 *  it would put the same items back and redraw every tile the light reaches (a level 5 cyborg headlamp: ~220 tiles at every update). */
	const touchedBy = (u: { tiles: unknown[]; apps: [number, unknown][]; gone: number[] }, now: number): boolean => {
		if (u.tiles.length || (maskOld && now >= maskFade.t0 + maskFade.ms)) return true;
		for (const id of u.gone) if (lessened.has(id) || id === carried?.mob) return true;
		for (const [id] of u.apps) {
			const a = apps.get(id);
			if (lessened.has(id) || (a && isLighting(a))) return true;
		}
		return false;
	};
	return {
		lessened,
		carriedLooksAt,
		applyCarried,
		touchedBy,
		get carried() {
			return carried;
		},
		get carriedN() {
			return carriedN;
		},
	};
}
