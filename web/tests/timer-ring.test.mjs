// timer-ring.test.mjs - SStimer (subsystem/timer.ts) keeps every bucket's ring whole when a timer is deleted while fire()
// is part-way through that bucket: paused between two timers, or from inside a timer's own callback. tg's 2017 fire() kept
// its place in globals (timer, head) that a deleted timer left dangling: "Invalid timer" runtimes, a fire() that loops a
// broken ring for ever (timers stall), then shift_buckets walks it and the world stops (bugs list 2026-12-08, F9 22-48-23).
// No boot. Usage (from web/, after `npx tsc -p .` and `node tools/translate-tg.mjs`): node tests/timer-ring.test.mjs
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
const setGlobal = (name, v) => vm.setGlobal(tree.globalNames.indexOf(name), v);
rt.world().tick_lag = 0.5;

// each timer calls process() on its own datum; what that does is up to the case
const hits = new Map(),
	onHit = new Map();
let pauseAfterHit = false,
	timerSS = null;
rt.override(
	rt.P("/datum/proc/process"),
	function (f) {
		hits.set(this, (hits.get(this) ?? 0) + 1);
		onHit.get(this)?.();
		if (pauseAfterHit) timerSS.setVar("state", 0); // not SS_RUNNING: fire() pauses at its next check
		return null;
	},
	false,
);
const qdel = (x) => vm.call(rt.P("/proc/qdel"), [x]);

/** A fresh SStimer at world time 100 with `n` timers due at 110 (one bucket), the clock moved on to when they run; returns it, the timers and their datums. */
function setup(n) {
	errors.length = 0;
	hits.clear();
	onHit.clear();
	vm.sched.time = 100;
	const SS = vm.newObject(tree.getType("/datum/controller/subsystem/timer"));
	setGlobal("SStimer", SS);
	SS.setVar("bucket_list", rt.list()); // New's Recover() copied the old one's timers in: start empty
	SS.setVar("processing", rt.list());
	SS.setVar("state", 2); // SS_RUNNING
	setGlobal("current_ticklimit", 1e9);
	vm.call(rt.P("/datum/controller/subsystem/timer/proc/shift_buckets"), [], SS); // makes the buckets, from now
	const objs = [],
		timers = [];
	for (let i = 0; i < n; i++) {
		const o = vm.newBare(tree.getType("/datum/callback"), [], null);
		const cb = vm.newObject(tree.getType("/datum/callback"), [o, rt.P("/datum/proc/process")]);
		vm.call(rt.P("/proc/addtimer"), [cb, 10, 0]);
		objs.push(o);
		timers.push([...o.getVar("active_timers").items][0]);
	}
	vm.sched.time = 110.5; // tg runs a bucket one tick after its time
	timerSS = SS;
	return { SS, objs, timers };
}
/** One fire(); `pauseEach`: it pauses after each timer it runs. A fire() that loops pauses after ~0.5 s (tick_usage 1000%). */
function fire1(SS, resumed, pauseEach) {
	pauseAfterHit = pauseEach;
	SS.setVar("state", 2);
	setGlobal("current_ticklimit", 1000);
	vm.sched.tickStart = performance.now();
	vm.call(rt.P("/datum/controller/subsystem/timer/proc/fire"), [resumed], SS);
	return SS.getVar("state") === 2; // ended without pausing
}
/** Fires until the bucket is done (at most `max` calls). Returns the calls, or -1. */
function fireAll(SS, { pauseEach = true, max = 12, first = 0 } = {}) {
	for (let i = 0; i < max; i++) {
		if (fire1(SS, i === 0 ? first : 1, pauseEach) && SS.getVar("practical_offset") > 21) return i + 1;
	}
	return -1;
}
const count = (o) => hits.get(o) ?? 0;

// 1. paused after the second timer; the first (the bucket's head, already run) is deleted, as when its datum is deleted
{
	const { SS, objs, timers } = setup(5);
	fire1(SS, 0, true); // runs timer 1, pauses
	fire1(SS, 1, true); // runs timer 2, pauses
	qdel(timers[0]);
	const calls = fireAll(SS, { first: 1 });
	ok("head deleted while paused: the bucket finishes", calls > 0, "still going after 12 fires");
	ok(
		"head deleted while paused: each timer runs once",
		objs.every((o) => count(o) === 1),
		objs.map(count).join(","),
	);
	ok("head deleted while paused: no runtimes", errors.length === 0, errors[0]);
}
// 2. paused; the next timer to run (not run yet) is deleted (deltimer)
{
	const { SS, objs, timers } = setup(5);
	fire1(SS, 0, true); // runs timer 1, pauses
	qdel(timers[1]);
	const calls = fireAll(SS, { first: 1 });
	ok("next deleted while paused: the bucket finishes", calls > 0);
	ok("next deleted while paused: the rest run once, it never", objs.map(count).join(",") === "1,0,1,1,1", objs.map(count).join(","));
	ok("next deleted while paused: no runtimes", errors.length === 0, errors[0]);
}
// 3. paused just as the walk came back round to the head; the head is deleted
{
	const { SS, objs, timers } = setup(3);
	onHit.set(objs[2], () => SS.setVar("state", 0)); // pause after the last one, the walk now back at the head
	fire1(SS, 0, false);
	qdel(timers[0]);
	const calls = fireAll(SS, { pauseEach: false, first: 1 });
	ok("head deleted at the wrap: the bucket finishes", calls > 0);
	ok(
		"head deleted at the wrap: each runs once",
		objs.every((o) => count(o) === 1),
		objs.map(count).join(","),
	);
	ok("head deleted at the wrap: no runtimes", errors.length === 0, errors[0]);
}
// 4. a callback deletes the bucket's head (already run) and a timer not run yet, no pause
{
	const { SS, objs, timers } = setup(5);
	onHit.set(objs[2], () => {
		qdel(timers[0]);
		qdel(timers[3]);
	});
	const calls = fireAll(SS, { pauseEach: false, max: 3 });
	ok("callback deletes others: the bucket finishes", calls > 0);
	ok("callback deletes others: the rest run once", objs.map(count).join(",") === "1,1,1,0,1", objs.map(count).join(","));
	ok("callback deletes others: no runtimes", errors.length === 0, errors[0]);
}
// 5. each callback deletes its own datum (and so its own timer), pausing after each
{
	const { SS, objs } = setup(4);
	for (const o of objs) onHit.set(o, () => qdel(o));
	const calls = fireAll(SS);
	ok("own datum deleted: the bucket finishes", calls > 0);
	ok(
		"own datum deleted: each runs once",
		objs.every((o) => count(o) === 1),
		objs.map(count).join(","),
	);
	ok("own datum deleted: no runtimes", errors.length === 0, errors[0]);
}
// 6. after all that, shift_buckets still finds every timer still waiting, once
{
	const { SS, objs } = setup(4);
	vm.sched.time = 105;
	SS.setVar("bucket_resolution", null); // forces shift_buckets on the next fire
	fire1(SS, 0, false);
	const lens = SS.getVar("bucket_count");
	ok("shift_buckets keeps each waiting timer once", lens === 4, `bucket_count ${lens}`);
	vm.sched.time = 110.5; // tg runs a bucket one tick after its time
	fireAll(SS);
	ok(
		"shift_buckets: each then runs once",
		objs.every((o) => count(o) === 1),
		objs.map(count).join(","),
	);
}

console.log(failures ? `timer-ring: ${failures} failed` : "timer-ring: all ok");
process.exit(failures ? 1 : 0);
