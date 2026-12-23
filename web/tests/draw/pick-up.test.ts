// pick-up: predicted pick-up on the page (predictPick, live-items.ts). A click on an item the server listed in pick, within reach, with the
// active hand empty, takes it off the floor and into the hand slot at once, its in-hand sprite on the mob and a copy flying to the mob (tg's
// do_pickup_animation). A click the server refused (its answer sends the item's look again, still on the floor) puts it back; one it took
// keeps it in the hand. An item out of reach isn't guessed.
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
let raf = 0;
const step = () => {
	const f = frame;
	frame = null;
	if (f) f(++raf);
}; // a frame number: the draw loop runs its hooks once per new frame time
const host = { innerHTML: "", appendChild() {}, style: { setProperty() {} }, dispatchEvent() {}, querySelector: () => null } as never as HTMLElement;
const v = liveClientView(host, () => assert.fail("resync asked"));
const eye = { x: 100, y: 50, z: 2 },
	MOB = 3,
	ITEM = 4,
	FAR = 5,
	HAND = 6,
	FLOOR = 7,
	ALL = 2 ** 49 - 1;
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
		pred: [MOB, ALL],
		pick,
	}) as any;
const mobApp = app({ layer: 4, iconState: "body" });
const onFloor = app({ iconState: "wrench", layer: 3 });
const handSlot: [number, string, unknown] = [HAND, "/obj/screen/inventory/hand/right", "CENTER:-16,SOUTH:5"];
const pick = [
	[ITEM, 1, 0, "inhand.dmi", "ih-wrench"],
	[FAR, 2, 0, "inhand.dmi", "ih-wrench"],
];
const vs = viewStats as any;
const items = (x: number, y: number) => vs.tileItems(x, y) as { appearance: any }[];
const floorCopy = () => items(eye.x + 1, eye.y).find((it) => it.appearance.iconState === "wrench" && it.appearance.layer === 3);
const flyCopy = () => items(eye.x + 1, eye.y).find((it) => it.appearance.iconState === "wrench" && it.appearance.layer === 4.5);
const hasInHand = () =>
	items(eye.x, eye.y).some((it) => it.appearance.iconState === "ih-wrench" || it.appearance.overlays?.some((o: any) => o.iconState === "ih-wrench"));
const held = () => v.hudState("held");

const u0 = base(true);
u0.apps.push(
	[MOB, mobApp],
	[ITEM, onFloor],
	[FAR, app({ iconState: "far", layer: 3 })],
	[HAND, app({ overlays: [app({ iconState: "hand_active" })] })],
	[FLOOR, app({ iconState: "floor", layer: 1 })],
);
for (let dy = -4; dy <= 4; dy++)
	for (let dx = -6; dx <= 6; dx++)
		u0.tiles.push([
			eye.x + dx,
			eye.y + dy,
			dx === 0 && dy === 0 ? [FLOOR, MOB] : dx === 1 && dy === 0 ? [FLOOR, ITEM] : dx === 2 && dy === 0 ? [FLOOR, FAR] : [FLOOR],
		]);
u0.screen = [handSlot];
v.update(u0 as never);
step();
v.predictKey("X", false); // prediction on (the page turns it on at the first key)
assert.ok(floorCopy() && held() === "none" && !hasInHand(), `before: on the floor, the hand empty (${held()})`);

// 1. an item two tiles away is out of reach: nothing guessed
v.predictPick(FAR);
step();
assert.strictEqual(vs.predPick, 0, "out of reach: not guessed");

// 2. a click on the item next to the mob: off the floor, in the hand, the in-hand sprite on the mob, a copy flying to the mob
v.predictPick(ITEM);
step();
assert.strictEqual(vs.predPick, 1, "guessed");
assert.ok(!floorCopy(), "at the click: off the floor");
assert.ok(held().includes(`${ITEM} (predicted)`), `at the click: in the hand (${held()})`);
assert.ok(hasInHand(), "at the click: in-hand sprite on the mob");
assert.ok(flyCopy(), "at the click: the pick-up copy flies from the item's tile");
clock += 600;
step();
assert.ok(!flyCopy(), "the flying copy has faded after 0.5 s");

// 3. the server refuses (its answer sends the item's look again, still on the floor): back on the floor, out of the hand
const u1 = base(false);
u1.apps.push([ITEM, onFloor]);
v.update(u1 as never);
step();
assert.strictEqual(vs.predPickBack, 1, "counted back");
assert.ok(floorCopy(), "refused: back on the floor");
assert.strictEqual(held(), "none", "refused: out of the hand");
assert.ok(!hasInHand(), "refused: in-hand sprite off the mob");

// 4. clicked again, and the server takes it: it stays in the hand
clock += 3000;
step();
v.predictPick(ITEM);
step();
assert.ok(!floorCopy() && held().includes(`${ITEM} (predicted)`), "guessed again");
const u2 = base(false);
u2.apps.push(
	[ITEM, app({ iconState: "wrench", layer: 20, plane: 20 })],
	[MOB, app({ ...mobApp, overlays: [app({ icon: "inhand.dmi", iconState: "ih-wrench", layer: 4.997 })] })],
);
u2.screen = [handSlot, [ITEM, "/obj/item/wrench", "CENTER:-16,SOUTH:5"]];
u2.tiles.push([eye.x + 1, eye.y, [FLOOR]]);
v.update(u2 as never);
step();
assert.strictEqual(vs.predPickOk, 1, "counted ok");
assert.ok(!floorCopy(), "taken: not on the floor");
assert.ok(held().includes(`${ITEM} /obj/item/wrench`), `taken: in the hand by the server's own list (${held()})`);
assert.ok(hasInHand(), "taken: the server's in-hand sprite on the mob");
console.log("pick-up: ok (out of reach not guessed, picked up at the click with its flying copy, a refused one back on the floor, a taken one kept)");
