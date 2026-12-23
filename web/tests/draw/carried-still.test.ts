// carried-still: a carried light standing still. An update that changes nothing the light sits on (a HUD change, a look elsewhere) leaves its
// tiles alone: the page used to take the light out and put it back on every tile it reaches at every update, then redraw them all (a level 5
// cyborg headlamp: ~220 tiles rebuilt 20 times a second while standing, ~3 ms each on the desktop). A tile list or a lighting look changing
// under it still redoes it, and the light stays the same.
import assert from "node:assert";
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
(globalThis as Record<string, unknown>).document = {
	createElement: () => ({ width: 0, height: 0, className: "", style: {}, getContext: () => ctx }),
	getElementById: (id: string) => (id === "status" ? { textContent: "" } : null),
	head: { append() {} },
};
(globalThis as Record<string, unknown>).window = globalThis;
(globalThis as Record<string, unknown>).location = { search: "?renderer=canvas" };
let clock = 1000;
Object.defineProperty(globalThis, "performance", { value: { now: () => clock }, configurable: true });
let frame: ((t: number) => void) | null = null;
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: (t: number) => void) => {
	frame = f;
	return 1;
};
const { liveClientView, viewStats } = await import("../../src/render/client-scene.js");

const app = (o: Record<string, unknown> = {}) =>
	({
		icon: null,
		iconState: "",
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
const dark = () => app({ plane: 15, layer: 15, blendMode: 2, mouseOpacity: 0, iconState: "dark" });
let raf = 0;
const step = () => {
	const f = frame;
	frame = null;
	if (f) f(++raf);
};
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => null } as never as HTMLElement;
const v = liveClientView(host, () => assert.fail("resync asked"));
const eye = { x: 100, y: 50, z: 2 },
	MOB = 3,
	T = 32;
let seq = 0;
const base = (full: boolean) =>
	({
		seq: ++seq,
		full,
		worldTime: seq * 0.5,
		key: "k",
		view: 7,
		eyeTile: { ...eye },
		sight: null,
		apps: [] as [number, any][],
		gone: [] as number[],
		tiles: [] as [number, number, number[]][],
		moved: [] as any[],
		screen: null as any,
		anims: [] as any[],
	}) as any;
// the red light at world corner (cx, cy), in half tiles from the middle of tile (100, 50)
const lightAt = (cx: number, cy: number) => {
	const X = (eye.x + 0.5 + cx / 2) * T,
		Y = (1 - (eye.y + 0.5 + cy / 2)) * T;
	let n = 0;
	for (let x = eye.x - 6; x <= eye.x + 6; x++)
		for (let y = eye.y - 4; y <= eye.y + 4; y++)
			for (const it of (viewStats as any).tileItems(x, y) as { appearance: any; originX: number; originY: number }[]) {
				const a = it.appearance,
					u = (X - it.originX) / T,
					w = (Y - it.originY) / T;
				if (a.plane !== 15 || !Array.isArray(a.color) || u < 0 || u >= 1 || w < 0 || w >= 1) continue;
				const c = a.color,
					mix = c[0] * (1 - u) * w + c[4] * u * w + c[8] * (1 - u) * (1 - w) + c[12] * u * (1 - w); // SW, SE, NW, NE
				n += (a.alpha / 255) * mix;
			}
	return n;
};
// a light of power 1, range 3, white, from tile (sx, 0): every corner it reaches but `cut` (half tiles from tile (100, 50)), as the server sends it
const RANGE = 3,
	k = (cx: number, cy: number, sx: number) => Math.max(0, 1 - Math.sqrt((cx / 2 - sx) ** 2 + (cy / 2) ** 2 + 1) / RANGE);
const light = (sx: number, cut: [number, number]) => {
	const out = [MOB, 0, 0, 1, 1, RANGE, 1, 1, 1];
	for (let cx = -9; cx <= 11; cx += 2)
		for (let cy = -7; cy <= 7; cy += 2) {
			if ((cx === cut[0] && cy === cut[1]) || k(cx, cy, sx) <= 0) continue;
			out.push(cx - 2 * sx, cy, 0, 0, 0);
		}
	return out;
};
const u0 = base(true);
u0.apps.push([MOB, app({ layer: 4 })], [99, app({ plane: 20, layer: 20 })]);
let id = 10;
for (let dy = -4; dy <= 4; dy++)
	for (let dx = -6; dx <= 6; dx++) {
		u0.apps.push([id, dark()]);
		u0.tiles.push([eye.x + dx, eye.y + dy, dx || dy ? [id] : [id, MOB]]);
		id++;
	}
u0.light = light(0, [99, 99]);
u0.screen = [[99, "1,1"]];
v.update(u0 as never);
step();
clock += 1000;
step();
const near = (a: number, b: number, what: string, tol = 0.02) => assert.ok(Math.abs(a - b) < tol, `${what}: ${a.toFixed(3)} vs ${b.toFixed(3)}`);
const sw = k(-1, -1, 0);
near(lightAt(-1, -1), sw, "standing: the mob tile's SW corner");
const stats = viewStats as any;
const quiet = (what: string, fill: (u: any) => void) => {
	const ch = stats.changed,
		n = stats.carriedTiles;
	const u = base(false);
	fill(u);
	v.update(u as never);
	step();
	assert.ok(n > 20, `the light reaches ${n} tiles`);
	assert.equal(
		stats.changed,
		ch + (u.apps.length || u.screen ? 1 : 0),
		`${what}: the page redraws only for what changed (redraws asked ${stats.changed - ch})`,
	);
	near(lightAt(-1, -1), sw, `${what}: the light stays`);
};
quiet("an empty update", () => {});
quiet("a HUD look change", (u) => {
	u.apps.push([99, app({ plane: 20, layer: 20, iconState: "lamp10" })]);
});
// a tile list under the light comes again: the light is put back on it
const u2 = base(false);
u2.tiles.push([eye.x - 1, eye.y - 1, [10 + 3 * 13 + 5]]);
v.update(u2 as never);
step();
near(lightAt(-1, -1), sw, "a tile list under the light sent again: the light stays");
// a lighting look under the light changes: redone, so the light is still taken out of the server's look and drawn once
const u3 = base(false);
u3.apps.push([10 + 3 * 13 + 5, dark()]);
v.update(u3 as never);
step();
clock += 1000;
step();
near(lightAt(-1, -1), sw, "a lighting look under the light changes: the light stays");
console.log("carried-still: ok (standing still, an update the light doesn't sit on leaves its tiles alone)");
