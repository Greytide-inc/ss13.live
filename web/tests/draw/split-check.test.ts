// split-check: the page view check (`?check=1`, check()) compares the page's kept view with the server's full snapshot.
// The page points looks on the giant sheets (screen_full.dmi, station_explosion.dmi) at their per-state small sheets
// (icons/_split/..., split-sheets.ts); the snapshot keeps the whole sheet's path. That rename is the page's own, so the
// check must not count it: before this, every check with a full-screen overlay on the HUD failed with "screen".
import assert from "node:assert";
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
(globalThis as Record<string, unknown>).document = {
	createElement: () => ({ width: 0, height: 0, className: "", style: {}, getContext: () => ctx }),
	getElementById: (id: string) => (id === "status" ? { textContent: "" } : null),
	head: { append() {} },
};
(globalThis as Record<string, unknown>).window = globalThis;
(globalThis as Record<string, unknown>).location = { search: "?renderer=canvas" };
let frame: ((t: number) => void) | null = null;
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: (t: number) => void) => {
	frame = f;
	return 1;
};
const { liveClientView } = await import("../../src/render/client-scene.js");

const app = (o: Record<string, unknown> = {}) =>
	({
		icon: null,
		iconState: "s",
		dir: 2,
		alpha: 255,
		color: null,
		transform: null,
		pixelX: 0,
		pixelY: 0,
		layer: 2,
		plane: 0,
		overlays: [],
		mouseOpacity: 1,
		invisibility: 0,
		...o,
	}) as never as any;
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => null } as never as HTMLElement;
const v = liveClientView(host, () => {});

const eye = { x: 100, y: 50, z: 2 };
const floor = app({ icon: "icons/turf/floors.dmi", iconState: "floor" });
const boom = app({ icon: "icons/effects/station_explosion.dmi", iconState: "start_nuke", layer: 5 });
const dark = app({ icon: "icons/mob/screen_full.dmi", iconState: "nightvision", layer: 15, plane: 15 });
const tiles: [number, number, number[]][] = [];
for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) tiles.push([eye.x + dx, eye.y + dy, dx === 0 && dy === 0 ? [1, 2] : [1]]);
v.update({
	seq: 1,
	full: true,
	worldTime: 1,
	key: "k",
	view: 7,
	eyeTile: { ...eye },
	sight: null,
	apps: [
		[1, floor],
		[2, boom],
		[3, dark],
	],
	gone: [],
	tiles,
	moved: [],
	screen: [[3, "/obj/screen/fullscreen/see_through_darkness", "CENTER-7,CENTER-7"]],
	anims: [],
} as never);
const f = frame as ((t: number) => void) | null;
frame = null;
assert(f, "no frame requested");
f(performance.now());

const dump = {
	builtAt: "",
	worldTime: 1,
	clients: [
		{
			key: "k",
			ckey: "k",
			view: 7,
			eyeTile: { ...eye },
			screen: [{ type: "/obj/screen/fullscreen/see_through_darkness", screen_loc: "CENTER-7,CENTER-7", appearance: dark }],
			viewTiles: tiles.map(([x, y, ids]) => ({ x, y, appearances: ids.map((id) => (id === 1 ? floor : boom)) })),
		},
	],
} as never;
const d = v.check(dump);
assert.deepStrictEqual(d, [], `the check counts the page's own cut-sheet paths: ${d.join("; ")}`);
console.log("split-check: ok");
