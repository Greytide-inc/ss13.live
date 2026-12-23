// runtime-icons: a runtime icon (tg's blood overlay) whose files aren't loaded yet waits for them instead of being drawn
// without them (src/worker/runtime-icons.ts). The bug: a bloody item showed as a solid white copy (F9 2026-12-08T23-06-08).
import assert from "node:assert";
import { makeRuntimeIcons } from "../src/worker/runtime-icons.js";
import { decodePng } from "../src/dmi/dmi-node.js";
import type { IconImage, IconRecipe } from "../src/dmi/icon-ops.js";

const icon = (name: string, rgba: number[]): IconImage => ({
	width: 1,
	height: 1,
	states: [{ name, dirs: 1, frames: 1, delay: [1], loop: 0, rewind: false, movement: false, hotspot: null, px: [[new Uint8ClampedArray(rgba)]] }],
});
const GUN = "icons/obj/gun.dmi",
	BLOOD = "icons/effects/blood.dmi";
// atoms.dm add_blood_overlay: icon(item).Blend("#fff", ICON_ADD), then .Blend(icon(blood.dmi, "itemblood"), ICON_MULTIPLY)
const recipe: IconRecipe = {
	src: GUN,
	state: "gun",
	dir: 0,
	frame: 0,
	ops: [
		{ mode: 0, color: [255, 255, 255, 255] },
		{ mode: 2, x: 1, y: 1, icon: { src: BLOOD, state: "itemblood", dir: 0, frame: 0, ops: [] } },
	],
};
const pixels = new Map<string, IconImage | null>([[GUN, icon("gun", [90, 90, 90, 255])]]);
let fetched: () => void = () => {};
const fetchDone = new Promise<void>((r) => (fetched = r));
const posts: { type: string; dmi: Uint8Array }[] = [];
const rt = makeRuntimeIcons({
	runtimeIcons: new Map([["rsc/icon1.dmi", recipe]]),
	pixels,
	fetchPixels: async (p) => {
		await Promise.resolve();
		setTimeout(fetched, 0);
		return p === BLOOD ? icon("itemblood", [200, 0, 0, 20]) : null;
	},
	normPath: (p) => p,
	loadIcon: (p) => pixels.get(p) ?? null,
	post: (m) => posts.push(m as { type: string; dmi: Uint8Array }),
	log: () => {},
	tag: "t",
});

// blood.dmi isn't loaded: nothing is sent yet (before the fix a solid white icon was sent and kept)
assert.strictEqual(rt.runtimeUrl("rsc/icon1.dmi"), null, "an icon whose files are still loading has no URL yet");
assert.strictEqual(posts.length, 0, "nothing sent while its files load");
assert.strictEqual(rt.takeReady(), false);
await fetchDone;
await new Promise((r) => setTimeout(r, 0));
assert.strictEqual(rt.takeReady(), true, "the files arrived: the views are to be resent");
assert.strictEqual(rt.takeReady(), false, "once");
const url = rt.runtimeUrl("rsc/icon1.dmi");
assert.ok(url?.startsWith("blob:rticon("), "now it has a URL");
assert.strictEqual(posts.length, 1);
const png = decodePng(posts[0].dmi)!;
assert.deepStrictEqual([...png.rgba.slice(0, 4)], [200, 0, 0, 20], "white times the faint red pattern: faint red, not solid white");
console.log("runtime-icons: ok");
