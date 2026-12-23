// smooth-beat.test.mjs - smooth-ticks step 1: a subsystem with a beat (subsystem.ts beat_take) runs each thing once per
// beat, spread over the beat's ticks instead of all in one; beat_spread 0 gives tg's shared beat back. No boot.
// Usage (from web/, after `npx tsc -p .` and `node tools/translate-tg.mjs`): node tests/smooth-beat.test.mjs
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const web = resolve(import.meta.dirname, "..");
const imp = (p) => import(pathToFileURL(resolve(web, p)).href);
const { loadGame } = await imp("build/dist/src/tools/game-tree.js");
const { VM } = await imp("build/dist/src/vm/interpreter.js");
const rt = await imp("build/dist/src/translate/runtime.js");
const { tree, install } = await loadGame();
const vm = new VM(tree);
const errors = [];
vm.onRuntimeError = (e) => errors.push(e.message);
install(vm);
vm.runGlobalInit();

let failures = 0;
const ok = (what, cond, detail = "") => {
	if (!cond) {
		failures++;
		console.log(`FAIL ${what}${detail ? ` (${detail})` : ""}`);
	}
};
const call = (src, name, args = []) => vm.call(rt.P(`/datum/controller/subsystem/proc/${name}`), args, src);
const items = (L) => [...L.items];
rt.world().tick_lag = 0.5;

for (const path of ["mobs", "obj", "npcpool"]) {
	const SS = vm.newObject(tree.getType(`/datum/controller/subsystem/${path}`));
	ok(`${path}: beat 20`, SS.getVar("beat") === 20, `beat ${SS.getVar("beat")}`);
	const slices = 40; // ticks per beat at 20 ticks a second (tick_lag 0.5)
	const things = Array.from({ length: 3 * slices + 1 }, () => vm.newObject(tree.getType("/datum/callback")));
	const L = rt.list(...things);
	for (const spread of [1, 0]) {
		SS.setVar("beat_spread", spread);
		const runs = new Map(),
			busyTicks = new Set();
		SS.setVar("beat_last", null);
		vm.sched.time = 1000;
		call(SS, "beat_take", [L]); // the first fire only starts the clock
		for (let t = 0; t < 2 * slices; t++) {
			// two whole beats
			vm.sched.time = 1000 + (t + 1) * 0.5;
			const got = items(call(SS, "beat_take", [L]));
			for (const x of got) {
				runs.set(x, (runs.get(x) ?? 0) + 1);
				busyTicks.add(t);
			}
			ok(`${path}: beat_rounds`, SS.getVar("beat_rounds") === Math.floor((1000 + (t + 1) * 0.5) / 20));
		}
		ok(
			`${path} spread ${spread}: each thing runs once per beat`,
			things.every((x) => runs.get(x) === 2),
			[...new Set(runs.values())].join(","),
		);
		const want = spread ? 2 * slices : 2;
		ok(`${path} spread ${spread}: ticks with work`, busyTicks.size === want, `${busyTicks.size}, want ${want}`);
	}
}
{
	// beat_take_also: another beat over the same game time as beat_take
	const SS = vm.newObject(tree.getType("/datum/controller/subsystem/npcpool"));
	const things = Array.from({ length: 50 }, () => vm.newObject(tree.getType("/datum/callback")));
	const L = rt.list(...things),
		runs = new Map();
	vm.sched.time = 2000;
	call(SS, "beat_take", [L]);
	for (let t = 0; t < 80; t++) {
		vm.sched.time = 2000 + (t + 1) * 0.5;
		call(SS, "beat_take", [L]);
		for (const x of items(call(SS, "beat_take_also", [L, 5]))) runs.set(x, (runs.get(x) ?? 0) + 1);
	}
	ok(
		"beat_take_also: each thing runs once per quick beat (8 in 4 s)",
		things.every((x) => runs.get(x) === 8),
		[...new Set(things.map((x) => runs.get(x)))].join(","),
	);
}
ok("no runtime errors", errors.length === 0, errors.join("; "));
console.log(failures ? `smooth-beat: ${failures} failed` : "smooth-beat: ok");
process.exit(failures ? 1 : 0);
