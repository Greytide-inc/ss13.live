// long-ping: walking with the server's answers 700 ms late (a Canada VPN at its worst; longer than three steps at walking pace) (live-move.ts).
// Held east, every step goes out at the walking pace; three are drawn ahead, the ones past those are sent all the same and drawn as the
// answers come, and the server taking them never jumps the mob. A step the server bumps on, and one it never answers, each glide back to
// the server's tile.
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
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => null } as never as HTMLElement;
const PING = 700;
const sent: number[] = []; // when each step went out
const v = liveClientView(
	host,
	() => assert.fail("resync asked"),
	() => sent.push(clock),
);
const eye = { x: 100, y: 50, z: 2 },
	ME = 3,
	FLOOR = 7,
	ALL = 2 ** 49 - 1;
let seq = 0,
	serverX = eye.x,
	done = 0;
const base = (full: boolean) =>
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
		pred: [ME, ALL],
	}) as any;
const vs = viewStats as any;
vs.pingRecent = [PING]; // as the page's ping messages fill it
// where your mob is drawn, map px east of eye.x's left edge (its tile's origin plus its glide)
const meX = (): number => {
	for (let dx = -12; dx <= 12; dx++) {
		const it = (vs.tileItems(eye.x + dx, eye.y) as { originX: number; appearance: any }[]).find((i) => i.appearance.iconState === "human");
		if (it) return it.originX - eye.x * 32;
	}
	return NaN;
};
// the server: each step sent is answered PING ms later, a step east (walk) or a bump (nothing moves); `answer` false: never answered
const due: { at: number; walk: boolean }[] = [];
let plan: (n: number) => boolean | null = () => true;
let lastSent = 0;
const serve = (): void => {
	for (; lastSent < sent.length; lastSent++) {
		const w = plan(lastSent + 1);
		if (w !== null) due.push({ at: sent[lastSent] + PING, walk: w });
	}
	while (due.length && due[0].at <= clock) {
		const d = due.shift()!,
			u = base(false);
		done++;
		if (d.walk) {
			u.moved.push([ME, serverX, eye.y, serverX + 1, eye.y, 8, 1]);
			u.tiles.push([serverX, eye.y, [FLOOR]], [serverX + 1, eye.y, [FLOOR, ME]]);
			serverX++;
			u.eyeTile.x = serverX;
		}
		u.steps = done;
		v.update(u as never);
	}
};
let mostAhead = 0,
	sentPastDrawn = false;
const frames = (ms: number) => {
	for (let t = 0; t < ms; t += 16) {
		clock += 16;
		serve();
		step();
		const ahead = vs.predSteps - vs.predOk;
		mostAhead = Math.max(mostAhead, ahead);
		if (sent.length - done > ahead && ahead === 3) sentPastDrawn = true;
	}
};

const u0 = base(true);
u0.apps.push([ME, app({ iconState: "human", layer: 4 })], [FLOOR, app({ iconState: "floor", layer: 1 })]);
for (let dy = -4; dy <= 4; dy++) for (let dx = -12; dx <= 12; dx++) u0.tiles.push([eye.x + dx, eye.y + dy, dx === 0 && dy === 0 ? [FLOOR, ME] : [FLOOR]]);
v.update(u0 as never);
step();

// 1. six steps held east: three drawn ahead, the rest sent all the same and drawn as the answers come
v.predictKey("EAST", true);
step();
while (sent.length < 6) frames(16);
v.predictKey("EAST", false);
frames(PING + 600);
assert.strictEqual(sent.length, 6, `six steps sent (${sent.length})`);
const gaps = sent.slice(1).map((t, i) => t - sent[i]);
assert.ok(
	gaps.every((g) => g <= 216),
	`sent at the walking pace, none held back for an answer (gaps ${gaps})`,
);
assert.strictEqual(mostAhead, 3, `three steps drawn ahead at most (${mostAhead})`);
assert.ok(sentPastDrawn, "steps past the three drawn ahead were sent before their turn to be drawn");
assert.strictEqual(vs.predSteps, 6, `every step drawn (${vs.predSteps}, skips ${JSON.stringify(vs.predSkip)})`);
assert.strictEqual(vs.predOk, 6, `every step taken as drawn (ok ${vs.predOk}, wrong ${vs.predWrong}, late ${vs.predLate})`);
assert.deepStrictEqual(vs.predJumps, [], "your mob and the camera don't jump");
assert.strictEqual(meX(), 6 * 32, `the mob drawn on its server tile (${meX()})`);

// 2. a step the server bumps on: drawn, then glides back when the answer comes
plan = () => false;
frames(300);
v.predictKey("EAST", true);
step();
frames(48);
v.predictKey("EAST", false);
frames(PING - 100);
assert.strictEqual(meX(), 7 * 32, `the bumped step drawn ahead (${meX()})`);
frames(100);
const back0 = meX();
assert.ok(back0 > 6 * 32 && back0 < 7 * 32, `the answer came: gliding back, no snap (${back0})`);
frames(300);
assert.strictEqual(meX(), 6 * 32, `back on the server tile (${meX()})`);

// 3. a step never answered (a dropped message): drawn, then glides back once the server is past its slowest answer
plan = () => null;
frames(300);
const late0 = vs.predLate;
v.predictKey("EAST", true);
step();
frames(48);
v.predictKey("EAST", false);
frames(PING + 200);
assert.strictEqual(meX(), 7 * 32, `still drawn ahead past one ping (${meX()})`);
frames(1600);
assert.strictEqual(vs.predLate, late0 + 1, "counted late");
assert.strictEqual(meX(), 6 * 32, `glided back to the server tile (${meX()})`);
console.log(
	"long-ping: ok (700 ms late answers: three steps drawn ahead, the rest sent at pace and drawn as answered, no jump; a bump and a lost step glide back)",
);
