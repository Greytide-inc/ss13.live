// probe.mjs - loaded before a live-view draw test (node --import) by outcome.test.mjs: records every frame the live view hands to the
// renderers (client-scene's show: map and HUD items with their looks and spots, plane masters, camera, sight shadow) as text, and when the
// test ends writes to the file named by OUTCOME_OUT its frame count and sha256 ({frames, sha}), or with OUTCOME_FULL=1 the whole text
// (dirty-scene's is ~100 MB). Two runs with the same text drew the same pictures.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const full = process.env.OUTCOME_FULL === "1",
	lines = [],
	hash = createHash("sha256");
let frames = 0;
// OUTCOME_REALCLOCK=1 (a test on the real clock, dirty-scene): an arrival time (appearedT0) is written as its place in arrival order
const arrivals = process.env.OUTCOME_REALCLOCK === "1" ? new Map() : null;
const arrival = (t) => {
	if (!arrivals.has(t)) arrivals.set(t, arrivals.size);
	return `arrival ${arrivals.get(t)}`;
};
const looks = new WeakMap(); // appearance object -> its text (looks are replaced, not edited, so one text per object holds)
/** plain data as text: functions, canvases and other non-plain objects left out, cycles cut */
const plain = (v, seen = new Set()) => {
	if (v === null || typeof v !== "object") return typeof v === "function" ? undefined : v;
	if (seen.has(v)) return "(cycle)";
	seen.add(v);
	let r;
	if (Array.isArray(v)) r = v.map((x) => plain(x, seen) ?? null);
	else if (v instanceof Map) r = { map: [...v].map(([k, x]) => [k, plain(x, seen)]) };
	else if (v instanceof Set) r = { set: [...v].map((x) => plain(x, seen)) };
	else if (ArrayBuffer.isView(v)) r = [...v];
	else if (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null) {
		r = {};
		for (const k of Object.keys(v)) {
			const x = arrivals && k === "appearedT0" ? arrival(v[k]) : plain(v[k], seen);
			if (x !== undefined) r[k] = x;
		}
	} else r = `(${v.constructor?.name ?? "object"})`;
	seen.delete(v);
	return r;
};
const look = (a) => {
	if (!a || typeof a !== "object") return JSON.stringify(a);
	let s = looks.get(a);
	if (s === undefined) {
		s = JSON.stringify(plain(a));
		looks.set(a, s);
	}
	return s;
};
const item = (it) => {
	const { appearance, ...rest } = it;
	return `${JSON.stringify(plain(rest))}${look(appearance)}`;
};

globalThis.shownProbe = (p) => {
	const sh = p.shadow;
	const head = {
		canvasW: p.canvasW,
		canvasH: p.canvasH,
		boxW: p.boxW,
		animated: p.animated,
		gliding: p.gliding,
		geom: p.geom,
		shadowAlpha: p.shadowAlpha,
		shadow: sh ? { x0: sh.x0, y0: sh.y0, w: sh.w, h: sh.h, res: sh.res, version: sh.version } : null,
		masters: plain(p.masters),
	};
	const text = `frame ${frames++} ${JSON.stringify(head)}\n map ${p.mapItems.map(item).join("\n  ")}\n hud ${p.hudItems.map(item).join("\n  ")}\n`;
	hash.update(text);
	if (full) lines.push(text);
};

// a test's own notes (tour.test.ts: what the pointer look-ups returned) go into the recording between frames
globalThis.outcomeNote = (s) => {
	const text = `note ${s}\n`;
	hash.update(text);
	if (full) lines.push(text);
};

process.on("exit", () => {
	if (process.env.OUTCOME_OUT) writeFileSync(process.env.OUTCOME_OUT, full ? lines.join("") : JSON.stringify({ frames, sha: hash.digest("hex") }));
});
