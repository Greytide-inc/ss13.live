// tour: one short round through the live view's parts that the other draw tests leave out, so tests/outcome (which records every frame
// drawn) covers them too: walking with a speech bubble over your mob (the mob's images, pred[2..], glide with it; the server names the
// bubble's step before the mob's), HUD clicks (throw mode, walk/run, hand swap), throwing the held item (hidden till the server answers),
// an animate() on a door, zooming out and back (client.view bigger than default_view), and the pointer's look-ups (pointAt, locate,
// hudState), which go into the recording as notes. Not covered: flick() (it needs a loaded icon sheet).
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
const note = (s: string) => (globalThis as { outcomeNote?: (s: string) => void }).outcomeNote?.(s);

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
};
const frames = (ms: number) => {
	for (let t = 0; t < ms; t += 16) {
		clock += 16;
		step();
	}
};
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 480 }) };
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => canvas } as never as HTMLElement;
const sent: number[] = [];
const v = liveClientView(
	host,
	() => assert.fail("resync asked"),
	(d) => sent.push(d),
);
const eye = { x: 100, y: 50, z: 2 },
	ME = 3,
	BUBBLE = 4,
	DOOR = 5,
	FLOOR = 6,
	THROW = 7,
	MOVE = 8,
	HAND_R = 9,
	HAND_L = 10,
	ITEM = 11,
	ALL = 2 ** 49 - 1;
const vs = viewStats as any;
let seq = 0,
	at = { ...eye };
const base = (full: boolean) =>
	({
		seq: ++seq,
		full,
		worldTime: seq * 0.5,
		key: "k",
		view: 7,
		eyeTile: { ...at },
		sight: null,
		apps: [] as [number, any][],
		gone: [] as number[],
		tiles: [] as [number, number, number[]][],
		moved: [] as any[],
		screen: null as any,
		anims: [] as any[],
		pred: [ME, ALL, BUBBLE],
	}) as any;
const active = app({ iconState: "hand_active", layer: 21, plane: 20 });
const hud: [number, string, unknown][] = [
	[THROW, "/obj/screen/throw_catch", "EAST-1:28,SOUTH+1:7"],
	[MOVE, "/obj/screen/mov_intent", "EAST-2:26,SOUTH:5"],
	[HAND_R, "/obj/screen/inventory/hand/right", "CENTER:-16,SOUTH:5"],
	[HAND_L, "/obj/screen/inventory/hand/left", "CENTER:16,SOUTH:5"],
	[ITEM, "/obj/item/weapon/crowbar", "CENTER:-16,SOUTH:5"],
];
const pointer = (what: string) => {
	const spots = ["eye", "rel:1,0", "rel:-2,3", "hud:throw", "hud:hand#2", "px:10,470"].map((s) => `${s}=${JSON.stringify(v.locate(s))}`);
	const points = [
		[240, 240],
		[250, 260],
		[5, 5],
		[470, 470],
	].map(([x, y]) => {
		const p = v.pointAt(x, y);
		return `${x},${y}=${p ? `${p.px},${p.py} tile ${p.tile} id ${p.id}` : "none"}`;
	});
	const states = ["throw", "mov_intent", "hand#1", "hand#2", "held"].map((s) => `${s}=${v.hudState(s)}`);
	note(`${what}: ${spots.join(" ")} | ${points.join(" ")} | ${states.join(" ")}`);
};

const u0 = base(true);
u0.apps.push(
	[ME, app({ iconState: "human", layer: 4 })],
	[BUBBLE, app({ iconState: "talk", layer: 20, plane: 15 })],
	[DOOR, app({ iconState: "door_closed", layer: 3 })],
	[FLOOR, app({ iconState: "floor", layer: 1 })],
	[THROW, app({ iconState: "act_throw_off", plane: 20, layer: 20 })],
	[MOVE, app({ iconState: "running", plane: 20, layer: 20 })],
	[HAND_R, app({ iconState: "hand_r", plane: 20, layer: 20, overlays: [active] })],
	[HAND_L, app({ iconState: "hand_l", plane: 20, layer: 20 })],
	[ITEM, app({ iconState: "crowbar", plane: 20, layer: 21 })],
);
for (let dy = -9; dy <= 9; dy++)
	for (let dx = -9; dx <= 12; dx++) {
		const ids = [FLOOR];
		if (dx === 0 && dy === 0) ids.push(ME, BUBBLE);
		if (dx === 4 && dy === 1) ids.push(DOOR);
		u0.tiles.push([eye.x + dx, eye.y + dy, ids]);
	}
u0.screen = hud;
v.update(u0 as never);
step();
pointer("start");

// 1. two steps east with the bubble over your mob; the server takes the first (naming the bubble's step first), then the second
v.predictKey("EAST", true);
step();
frames(250);
v.predictKey("EAST", false);
frames(250);
assert.deepStrictEqual(sent, [4, 4], `two steps sent (${sent})`);
for (let n = 1; n <= 2; n++) {
	const u = base(false);
	u.steps = n;
	const x0 = eye.x + n - 1,
		x1 = eye.x + n;
	at = { ...eye, x: x1 };
	u.eyeTile = { ...at };
	u.moved.push([BUBBLE, x0, eye.y, x1, eye.y, 8, 1], [ME, x0, eye.y, x1, eye.y, 8, 1]);
	u.tiles.push([x0, eye.y, [FLOOR]], [x1, eye.y, [FLOOR, ME, BUBBLE]]);
	v.update(u as never);
	step();
	frames(120);
}
frames(300);
assert.ok(vs.predImgFrames > 0, "the bubble was drawn with the mob's glide");
pointer("after the walk");

// 2. HUD: throw mode on, walk instead of run, the other hand and back; the server agrees with all of it
v.predictClick(THROW, "icon-x=16;icon-y=16;left=1");
step();
v.predictClick(MOVE, "icon-x=16;icon-y=16;left=1");
step();
assert.strictEqual(v.hudState("throw"), "/obj/screen/throw_catch act_throw_on", "throw mode drawn on at once");
v.predictSwap();
step();
frames(50);
v.predictSwap();
step();
frames(50);
pointer("after the HUD clicks");

// 3. throw the crowbar: it leaves the hand at once; the server's answer drops it from the screen and puts it on the floor two tiles east
v.predictThrow();
step();
frames(100);
assert.ok(!v.hudState("held").includes(`${ITEM} `), `the thrown item is hidden (${v.hudState("held")})`);
const u3 = base(false);
u3.steps = 2;
u3.screen = hud.filter((h) => h[0] !== ITEM);
u3.apps.push(
	[THROW, app({ iconState: "act_throw_off", plane: 20, layer: 20 })],
	[MOVE, app({ iconState: "walking", plane: 20, layer: 20 })],
	[ITEM, app({ iconState: "crowbar", layer: 3 })],
);
u3.tiles.push([at.x + 2, at.y, [FLOOR, ITEM]]);
v.update(u3 as never);
step();
frames(200);
pointer("after the throw");

// 4. the door animates open (alpha down over 5 ticks)
const u4 = base(false);
u4.steps = 2;
u4.anims.push(["a", DOOR, 1, 5, 1, 1, 0, [["alpha", 255, 0]]]);
v.update(u4 as never);
step();
frames(300);
assert.ok(vs.animEvents > 0, "the door's animation came in");

// 5. zoom out (view 9 against default 7: the HUD keeps its size), then back
const u5 = base(false);
u5.steps = 2;
u5.view = 9;
u5.baseView = 7;
v.update(u5 as never);
step();
frames(50);
pointer("zoomed out");
const u6 = base(false);
u6.steps = 2;
v.update(u6 as never);
step();
frames(50);
pointer("zoomed back");
console.log("tour: ok (bubble while walking, HUD clicks, throw, door animation, zoom, pointer look-ups)");
