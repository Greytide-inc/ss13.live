// mob-push: a straight step into a mob the server listed in u.push (not both on help intent: /mob/living/MobBump falls through to PushAM) is
// drawn at once: your mob stays and turns, the other mob slides one tile on. Before, a push waited a whole ping for the server (bugs list,
// "walking into someone on harm intent still waits on the server"). Held keys go on: a step into the tile the pushed mob left, then the next
// push, all before the server answers; the server's pushes then take over the glides where they are: no jump back.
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
let frame: ((t: number) => void) | null = null,
	raf = 0;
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
	BOB = 5,
	FLOOR = 7;
const freeBut = (dx: number) => 2 ** 49 - 1 - 2 ** ((0 + 3) * 7 + dx + 3); // every tile but (dx, 0)
let seq = 0;
const base = (full: boolean, e = eye) =>
	({
		seq: ++seq,
		full,
		worldTime: seq * 0.5,
		key: "k",
		view: 7,
		eyeTile: { ...e },
		sight: null,
		apps: [] as [number, any][],
		gone: [] as number[],
		tiles: [] as [number, number, number[]][],
		moved: [] as any[],
		screen: null as any,
		anims: [] as any[],
		pred: [ME, freeBut(1)],
		push: [BOB, 1, 0],
	}) as any;
const vs = viewStats as any;
// where a mob is drawn, map px east of eye.x's left edge (its tile's origin plus its glide)
const drawnX = (st: string): number => {
	for (let dx = -2; dx <= 5; dx++) {
		const it = (vs.tileItems(eye.x + dx, eye.y) as { originX: number; appearance: any }[]).find((i) => i.appearance.iconState === st);
		if (it) return it.originX - eye.x * 32;
	}
	return NaN;
};
const bobX = () => drawnX("bob"),
	meX = () => drawnX("human");

const u0 = base(true);
u0.apps.push([ME, app({ iconState: "human", layer: 4 })], [BOB, app({ iconState: "bob", layer: 4 })], [FLOOR, app({ iconState: "floor", layer: 1 })]);
for (let dy = -4; dy <= 4; dy++)
	for (let dx = -6; dx <= 6; dx++)
		u0.tiles.push([eye.x + dx, eye.y + dy, dx === 0 && dy === 0 ? [FLOOR, ME] : dx === 1 && dy === 0 ? [FLOOR, BOB] : [FLOOR]]);
v.update(u0 as never);
step();
assert.strictEqual(bobX(), 32, `Bob starts a tile east (${bobX()})`);

// 1. East: the push is drawn at once, Bob slides east, your mob stays
v.predictKey("EAST", true);
step();
frames(48);
assert.deepStrictEqual(sent, [4], "the step is sent");
assert.strictEqual(vs.predPush, 1, `Bob is drawn pushed (skips ${JSON.stringify(vs.predSkip)})`);
assert.strictEqual(vs.predSteps, 0, "your mob doesn't step: tg's Move fails and Bump pushes");
const xMid = bobX();
assert.ok(xMid > 32 && xMid < 64, `Bob slides east (${xMid})`);
assert.strictEqual(meX(), 0, `your mob stays (${meX()})`);

// 2. still held: a step into the tile Bob left, then a second push, before the server answers anything
frames(450);
v.predictKey("EAST", false);
assert.deepStrictEqual(sent, [4, 4, 4], "three steps sent");
assert.strictEqual(vs.predSteps, 1, `the step into Bob's old tile is drawn (skips ${JSON.stringify(vs.predSkip)})`);
assert.strictEqual(vs.predPush, 2, "and the second push");

// 3. the server's first push: Bob's glide goes on from where he is
const xBefore = bobX();
const u1 = base(false);
u1.steps = 1;
u1.pred = [ME, freeBut(2)];
u1.push = [BOB, 2, 0];
u1.moved.push([BOB, eye.x + 1, eye.y, eye.x + 2, eye.y, 8, 1]);
u1.tiles.push([eye.x + 1, eye.y, [FLOOR]], [eye.x + 2, eye.y, [FLOOR, BOB]]);
v.update(u1 as never);
clock += 16;
step();
assert.ok(Math.abs(bobX() - xBefore) <= 8, `no jump when the server's push lands (${xBefore} -> ${bobX()})`);

// 4. the server's step and second push
const e1 = { ...eye, x: eye.x + 1 };
const u2 = base(false, e1);
u2.steps = 2;
u2.pred = [ME, freeBut(1)];
u2.push = [BOB, 1, 0];
u2.moved.push([ME, eye.x, eye.y, eye.x + 1, eye.y, 8, 1]);
u2.tiles.push([eye.x, eye.y, [FLOOR]], [eye.x + 1, eye.y, [FLOOR, ME]]);
v.update(u2 as never);
clock += 16;
step();
frames(48);
const u3 = base(false, e1);
u3.steps = 3;
u3.pred = [ME, freeBut(2)];
u3.push = [BOB, 2, 0];
u3.moved.push([BOB, eye.x + 2, eye.y, eye.x + 3, eye.y, 8, 1]);
u3.tiles.push([eye.x + 2, eye.y, [FLOOR]], [eye.x + 3, eye.y, [FLOOR, BOB]]);
v.update(u3 as never);
clock += 16;
step();
frames(400);
assert.strictEqual(bobX(), 96, `Bob ends three tiles east (${bobX()})`);
assert.strictEqual(meX(), 32, `your mob ends a tile east (${meX()})`);
assert.strictEqual(vs.predWrong, 0, "no step guessed wrong");
assert.deepStrictEqual(vs.predJumps, [], "your mob and the camera don't jump");

// 5. a diagonal into a listed mob isn't guessed (MobBump refuses mid-diagonal): it waits for the server
const pushes = vs.predPush;
v.predictKey("EAST", true);
v.predictKey("NORTH", true);
step();
frames(32);
v.predictKey("EAST", false);
v.predictKey("NORTH", false);
assert.strictEqual(vs.predPush, pushes, "no diagonal push");
console.log("mob-push: ok (a push is drawn at once, held keys walk on behind, the server's pushes don't jump)");
