// all.mjs - `npm test`: runs every quick test below (after tsc), up to 8 at once, prints one line each in list order, exits 1 if any failed.
// TEST_JOBS=1 npm test runs them one by one (TEST_JOBS=N: N at once). A test still running after TEST_TIMEOUT seconds (default 120;
// the slowest takes ~15) is killed and fails: one froze for 20 min on Node 24 (2026-11-11) and held up the whole run. A test in ALONE runs by itself after the rest (it measures real time).
// A new *.test.mjs / *.test.ts file under tests/ or src/ runs with no list to edit; slow, browser and known-bug ones are kept out in
// tests/find-tests.mjs and have their own npm scripts. tests/static/mem-budget.mjs and snap-time.mjs are browser measurements, not tests. Run from web/.
// A fresh copy (a git worktree) lacks the generated files some tests read: PREP makes the missing ones first.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import { findTests } from "./find-tests.mjs";

const PREP = [
	// [files, script that makes them, what], in order (the appearance dump needs both bundles)
	[["build/game-types.js", "build/translated-tg.js"], "tools/translate-tg.mjs", "the game bundle"],
	[["build/vfs-bundle.json"], "build/dist/src/tools/bundle-vfs.js", "the file bundle"],
	[["build/2c/appearances.json"], "build/dist/src/tools/appearance-dump.js", "the draw test's appearances"],
];
for (const [files, script, what] of PREP) {
	if (files.every((f) => existsSync(f))) continue;
	console.log(`making ${what} (missing): node ${script}`);
	if (spawnSync(process.execPath, [script], { stdio: ["ignore", "ignore", "inherit"] }).status !== 0) {
		console.log(`FAIL making ${what}`);
		process.exit(1);
	}
}

// every *.test file under tests/ and src/, found on disk (tests/find-tests.mjs; kept-out ones listed there)
const { tests, unknownKeptOut } = findTests(".");
if (unknownKeptOut.length) {
	console.log(`FAIL tests/find-tests.mjs keeps out files that don't exist: ${unknownKeptOut.join(", ")}`);
	process.exit(1);
}

const ALONE = new Set(["tests/tick-wait.test.mjs"]);
// started first (output order is unchanged): the longest ones, so none begins last and holds up the end
const FIRST = [
	"tests/server-private.test.mjs",
	"tests/static/csp.test.mjs",
	"tests/static/lobby-art.test.mjs",
	"build/dist/tests/sight-shadow/sight-shadow.test.js",
	"tools/tgui-quick.mjs",
];
const LIMIT = 1000 * (Number(process.env.TEST_TIMEOUT) || 120);
const JOBS = Math.max(1, Number(process.env.TEST_JOBS) || Math.min(8, os.availableParallelism()));

const run = (args) =>
	new Promise((done) => {
		const t1 = Date.now(),
			out = [];
		const p = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
		p.stdout.on("data", (d) => out.push(d));
		p.stderr.on("data", (d) => out.push(d));
		const timer = setTimeout(() => {
			out.push(Buffer.from(`(timed out: still running after ${LIMIT / 1000} s, killed)\n`));
			p.kill("SIGKILL");
		}, LIMIT);
		p.on(
			"close",
			(code, signal) => clearTimeout(timer) ?? done({ code, signal, out: Buffer.concat(out).toString("utf8"), s: ((Date.now() - t1) / 1000).toFixed(1) }),
		);
	});

const failed = [];
const t0 = Date.now();
const jobs = tests.map((args) => ({ args: ["--experimental-websocket", ...args], name: args[0] })); // the flag: a few page tests use WebSocket
const results = new Array(jobs.length);
const waiting = [];
for (let i = 0; i < jobs.length; i++) results[i] = new Promise((r) => (waiting[i] = r));
let shown = 0;
const show = async () => {
	// print finished results in list order
	for (; shown < jobs.length; shown++) {
		const r = await results[shown],
			{ name } = jobs[shown];
		if (r.code === 0) console.log(`ok   ${name} (${r.s} s)`);
		else {
			failed.push(name);
			console.log(`FAIL ${name} (${r.s} s, exit ${r.code ?? r.signal})\n${r.out.trimEnd()}\n`);
		}
	}
};
const printer = show();
const side = jobs.map((j, i) => i).filter((i) => !ALONE.has(jobs[i].name));
side.sort((a, b) => (FIRST.includes(jobs[a].name) ? 0 : 1) - (FIRST.includes(jobs[b].name) ? 0 : 1) || a - b);
let next = 0;
await Promise.all(
	Array.from({ length: JOBS }, async () => {
		while (next < side.length) {
			const i = side[next++];
			waiting[i](await run(jobs[i].args));
		}
	}),
);
for (let i = 0; i < jobs.length; i++) if (ALONE.has(jobs[i].name)) waiting[i](await run(jobs[i].args));
await printer;
console.log(
	`\n${tests.length - failed.length}/${tests.length} ok in ${((Date.now() - t0) / 1000).toFixed(0)} s${failed.length ? `; FAILED: ${failed.join(", ")}` : ""}`,
);
process.exit(failed.length ? 1 : 0);
