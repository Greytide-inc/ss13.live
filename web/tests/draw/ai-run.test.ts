// ai-run: the AI eye's predicted run (u.predRun = [sprint, acceleration], runTiles in live-move.ts). AIMove moves the eye ceil(sprint / 20)
// tiles a step (sprint at least 10, at most 50): the first step after a pause is one tile, then each drawn step is as long as the server's
// sprint says, and a step that would end past PRED_MAX (3) tiles ahead of the server's tile waits for the server.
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
	EYE = 3,
	FLOOR = 7,
	ALL = 2 ** 49 - 1;
let seq = 0,
	serverX = eye.x,
	done = 0;
const base = (full: boolean, run: [number, number]) =>
	({
		seq: ++seq,
		full,
		worldTime: seq * 0.5,
		key: "k",
		view: 7,
		eyeTile: { ...eye, x: serverX },
		sight: null,
		apps: [] as [number, any][],
		gone: [] as number[],
		tiles: [] as [number, number, number[]][],
		moved: [] as any[],
		screen: null as any,
		anims: [] as any[],
		pred: [EYE, ALL],
		predRun: run,
	}) as any;
const vs = viewStats as any;
// where the eye is drawn, tiles east of eye.x (its tile plus its glide)
const eyeAt = (): number => {
	for (let dx = -12; dx <= 12; dx++) {
		const it = (vs.tileItems(eye.x + dx, eye.y) as { originX: number; appearance: any }[]).find((i) => i.appearance.iconState === "eye");
		if (it) return (it.originX - eye.x * 32) / 32;
	}
	return NaN;
};
// the server takes the step: the eye moves `tiles` east; run: its sprint after that
const answer = (tiles: number, run: [number, number]): void => {
	const u = base(false, run);
	u.moved.push([EYE, serverX, eye.y, serverX + tiles, eye.y, 32, 1]);
	u.tiles.push([serverX, eye.y, [FLOOR]], [serverX + tiles, eye.y, [FLOOR, EYE]]);
	serverX += tiles;
	u.eyeTile.x = serverX;
	u.steps = ++done;
	v.update(u as never);
	step();
};
const tap = (): void => {
	v.predictKey("EAST", true);
	step();
	v.predictKey("EAST", false);
};

const u0 = base(true, [10, 1]);
u0.apps.push([EYE, app({ iconState: "eye", layer: 4 })], [FLOOR, app({ iconState: "floor", layer: 1 })]);
for (let dy = -4; dy <= 4; dy++) for (let dx = -12; dx <= 12; dx++) u0.tiles.push([eye.x + dx, eye.y + dy, dx === 0 && dy === 0 ? [FLOOR, EYE] : [FLOOR]]);
v.update(u0 as never);
step();

// 1. the first step after a pause: one tile (the server's sprint is back to 10)
tap();
frames(160);
assert.strictEqual(sent.length, 1, "one step sent");
assert.strictEqual(eyeAt(), 1, `one tile (${eyeAt()})`);
answer(1, [30, 1]);
assert.strictEqual(vs.predOk, 1, "taken as drawn");

// 2. sprint 30: two tiles a step. Held for a second step: it would end four tiles ahead of the server's tile, so it waits, sent but not
// drawn, until the server takes the first
frames(48);
v.predictKey("EAST", true);
step();
while (sent.length < 3) frames(16);
v.predictKey("EAST", false);
frames(144);
assert.strictEqual(eyeAt(), 3, `two tiles on (${eyeAt()})`);
assert.strictEqual(vs.predSteps, 2, `the step after it not drawn (${vs.predSteps})`);
assert.ok(Number(vs.predSkip.far) >= 1, `skipped as too far ahead (${JSON.stringify(vs.predSkip)})`);
answer(2, [30, 1]);
frames(160);
assert.strictEqual(vs.predSteps, 3, `drawn once the server took the one before (${vs.predSteps})`);
assert.strictEqual(eyeAt(), 5, `two more tiles on (${eyeAt()})`);
answer(2, [45, 1]);
assert.strictEqual(vs.predOk, 3, `all taken as drawn (wrong ${vs.predWrong})`);
// checked here, not after the three-tile step: that one (96 px in a 50 ms step, from standing) moves 31 px in its first frame, which the
// jump probe counts as a jump (it lets a fast mover through only once it is moving: predJumps' 2 * jumpPrev + 8)
assert.deepStrictEqual(vs.predJumps, [], "the eye and the camera don't jump on the server's answers");

// 3. sprint 45: three tiles a step; held, the next three-tile step would end six ahead of the server's tile: it waits too
frames(48);
const far0 = Number(vs.predSkip.far);
v.predictKey("EAST", true);
step();
frames(160);
assert.strictEqual(eyeAt(), 8, `three tiles on (${eyeAt()})`);
frames(100);
v.predictKey("EAST", false);
step();
assert.ok(sent.length >= 5, `the next step sent all the same (${sent.length})`);
assert.strictEqual(vs.predSteps, 4, `but not drawn (${vs.predSteps})`);
assert.ok(Number(vs.predSkip.far) > far0 || vs.predSkip.last === "far", `skipped as too far ahead (${JSON.stringify(vs.predSkip)})`);
assert.strictEqual(eyeAt(), 8, `never past three tiles ahead of the server (${eyeAt()})`);
assert.strictEqual(vs.predJumps.length, 1, `only the three-tile step's start counted as a jump (${JSON.stringify(vs.predJumps)})`);
console.log("ai-run: ok (one tile after a pause, then two and three as sprint grows, never past three tiles ahead of the server)");
