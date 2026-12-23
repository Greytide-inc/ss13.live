// pull-walk: netcode 5, the pulled thing drawn with your predicted steps (predPull, live-move.ts). A step drawn ahead moves the crate into the
// tile the mob left (tg's /mob/living/Move rule); the server's own move of the two then carries both glides on with no jump; a step the server
// bumps on glides the mob and the crate back to their server tiles.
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
(globalThis as Record<string, unknown>).setTimeout = () => 0; // steps go out from frames here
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
let raf = 0;
const step = () => {
	const f = frame;
	frame = null;
	if (f) f(++raf);
}; // a frame number: the draw loop runs its hooks once per new frame time
const frames = (ms: number) => {
	for (let t = 0; t < ms; t += 16) {
		clock += 16;
		step();
	}
};
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => null } as never as HTMLElement;
const sent: number[] = [];
const v = liveClientView(
	host,
	() => assert.fail("resync asked"),
	(d) => sent.push(d),
);
const eye = { x: 100, y: 50, z: 2 },
	ME = 3,
	CRATE = 5,
	FLOOR = 7,
	ALL = 2 ** 49 - 1;
let seq = 0;
const base = (full: boolean, x = eye.x) =>
	({
		seq: ++seq,
		full,
		worldTime: seq * 0.5,
		key: "k",
		view: 7,
		eyeTile: { ...eye, x },
		sight: null,
		apps: [] as [number, any][],
		gone: [] as number[],
		tiles: [] as [number, number, number[]][],
		moved: [] as any[],
		screen: null as any,
		anims: [] as any[],
		pred: [ME, ALL],
		pull: [CRATE, -1, 0, 1],
	}) as any;
const vs = viewStats as any;
// where a thing is drawn, map px east of eye.x's left edge (its tile's origin plus its glide)
const drawnX = (state: string): number => {
	for (let dx = -6; dx <= 6; dx++) {
		const it = (vs.tileItems(eye.x + dx, eye.y) as { originX: number; appearance: any }[]).find((i) => i.appearance.iconState === state);
		if (it) return it.originX - eye.x * 32;
	}
	return NaN;
};
const crateX = () => drawnX("crate"),
	meX = () => drawnX("human");

const u0 = base(true);
u0.apps.push([ME, app({ iconState: "human", layer: 4 })], [CRATE, app({ iconState: "crate", layer: 3 })], [FLOOR, app({ iconState: "floor", layer: 1 })]);
for (let dy = -4; dy <= 4; dy++)
	for (let dx = -6; dx <= 6; dx++)
		u0.tiles.push([eye.x + dx, eye.y + dy, dx === 0 && dy === 0 ? [FLOOR, ME] : dx === -1 && dy === 0 ? [FLOOR, CRATE] : [FLOOR]]);
v.update(u0 as never);
step();
assert.strictEqual(crateX(), -32, `the crate starts a tile west (${crateX()})`);

// 1. a step east, drawn at once: the crate follows into the tile the mob left
v.predictKey("EAST", true);
step();
frames(48);
v.predictKey("EAST", false);
assert.deepStrictEqual(sent, [4], "the step is sent");
assert.strictEqual(vs.predSteps, 1, `the step is drawn ahead (skips ${JSON.stringify(vs.predSkip)})`);
assert.ok(vs.predPull >= 1, "the crate is drawn moving");
const mid = crateX();
assert.ok(mid > -32 && mid < 0, `the crate slides east behind the mob (${mid})`);
frames(250);
assert.strictEqual(meX(), 32, `the mob drawn a tile east (${meX()})`);
assert.strictEqual(crateX(), 0, `the crate drawn on the mob's old tile (${crateX()})`);

// 2. the server moves both (the mob first, then the crate it pulls): both stay where they are drawn
const u1 = base(false, eye.x + 1);
u1.steps = 1;
u1.moved.push([ME, eye.x, eye.y, eye.x + 1, eye.y, 8, 1], [CRATE, eye.x - 1, eye.y, eye.x, eye.y, 8, 1]);
u1.tiles.push([eye.x - 1, eye.y, [FLOOR]], [eye.x, eye.y, [FLOOR, CRATE]], [eye.x + 1, eye.y, [FLOOR, ME]]);
v.update(u1 as never);
step();
assert.strictEqual(crateX(), 0, `no jump when the server's move lands (crate ${crateX()})`);
frames(300);
assert.strictEqual(vs.predOk, 1, `the server's step matched the drawn one (ok ${vs.predOk}, wrong ${vs.predWrong})`);
assert.strictEqual(meX(), 32, `the mob stays a tile east (${meX()})`);
assert.strictEqual(crateX(), 0, `the crate stays on the mob's old tile (${crateX()})`);
assert.deepStrictEqual(vs.predJumps, [], "your mob and the camera don't jump");

// 3. another step east, which the server bumps on (it finishes the step, nothing moves): mob and crate glide back
v.predictKey("EAST", true);
step();
frames(100);
v.predictKey("EAST", false);
assert.deepStrictEqual(sent, [4, 4], "the second step is sent");
assert.strictEqual(vs.predSteps, 2, "the second step is drawn ahead");
const ahead = crateX();
assert.ok(ahead > 0 && ahead <= 32, `the crate follows again (${ahead})`);
const u2 = base(false, eye.x + 1);
u2.steps = 2;
v.update(u2 as never);
step();
const back0 = crateX();
assert.ok(back0 > 0, `the crate glides back from where it is drawn, no snap (${back0})`);
frames(300);
assert.strictEqual(meX(), 32, `the mob back on its server tile (${meX()})`);
assert.strictEqual(crateX(), 0, `the crate back on its server tile (${crateX()})`);
console.log("pull-walk: ok (the pulled crate follows a drawn step, the server's move doesn't jump it, a bump glides both back)");
