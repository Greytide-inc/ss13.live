// outcome.test.mjs - "does the live view still draw the same?" Runs each live-view draw test below with probe.mjs, which records every frame
// handed to the renderers (every item's look and spot, camera, HUD, plane masters, sight shadow), and compares each test's recording with
// the one kept in expected.json (frame count + sha256). A code tidy-up must leave them all the same; a change meant to show updates them.
// Run from web/ after tsc (npm test runs it):
//   node tests/outcome/outcome.test.mjs              compare; on a difference, the first line that differs (needs a reference recording here)
//   node tests/outcome/outcome.test.mjs --save       the current code's recordings become the expected ones (only for a change meant to show)
//   node tests/outcome/outcome.test.mjs --ref REV    record a commit's code (a throwaway git worktree) as the reference recordings to show a
//                                                    difference against; REV must have client-scene's shownProbe (2026-12-06 on)
// Whole recordings (only when needed): build/outcome/NAME.ref.txt.gz (from --save or --ref), NAME.now.txt (a run that differed).
// Adding a draw test that drives liveClientView: add it to TESTS, then --save.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

const TESTS = [
	"pull-walk",
	"mob-swap",
	"pick-up",
	"put-down",
	"long-ping",
	"ai-run",
	"mech-turn",
	"carried-walk",
	"rider-cam",
	"light-fade",
	"dirty-scene",
	"tour",
];
const REAL_CLOCK = new Set(["dirty-scene"]); // tests on the real clock: arrival times written as arrival order (probe.mjs)
const HERE = path.resolve("tests/outcome"),
	OUT = path.resolve("build/outcome"),
	EXPECTED = path.join(HERE, "expected.json");
const PROBE = path.join(HERE, "probe.mjs");
const args = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const refFile = (name) => path.join(OUT, `${name}.ref.txt.gz`);

/** runs one test (compiled, under root/build/dist) with the probe: {frames, sha}, or with full the whole recording as text */
const record = (root, name, full) => {
	const file = path.join(OUT, `${name}.${process.pid}.tmp`);
	const r = spawnSync(process.execPath, ["--import", PROBE, path.join(root, `build/dist/tests/draw/${name}.test.js`)], {
		cwd: root,
		encoding: "utf8",
		env: { ...process.env, OUTCOME_OUT: file, OUTCOME_FULL: full ? "1" : "", OUTCOME_REALCLOCK: REAL_CLOCK.has(name) ? "1" : "" },
	});
	if (r.status !== 0) {
		console.log(`FAIL ${name}: the test itself failed\n${(r.stdout + r.stderr).trimEnd()}`);
		process.exit(1);
	}
	const out = readFileSync(file, "utf8");
	unlinkSync(file);
	return full ? out : JSON.parse(out);
};
const sum = (text) => ({ frames: text.split("\n").filter((l) => l.startsWith("frame ")).length, sha: createHash("sha256").update(text).digest("hex") });
const total = (sums) => Object.values(sums).reduce((s, x) => s + x.frames, 0);

if (args[0] === "--ref") {
	const rev = args[1];
	if (!rev) {
		console.log("--ref needs a commit");
		process.exit(1);
	}
	const wt = path.join(tmpdir(), `outcome-ref-${process.pid}`),
		git = (...a) => spawnSync("git", a, { encoding: "utf8" });
	const add = git("worktree", "add", "--detach", wt, rev);
	if (add.status !== 0) {
		console.log(add.stderr);
		process.exit(1);
	}
	try {
		const web = path.join(wt, "web");
		if (!readFileSync(path.join(web, "src/render/client-scene.ts"), "utf8").includes("shownProbe"))
			throw new Error(`${rev} has no shownProbe in client-scene.ts: it can't be recorded`);
		symlinkSync(path.resolve("node_modules"), path.join(web, "node_modules"));
		const tsc = spawnSync(process.execPath, [path.resolve("node_modules/typescript/bin/tsc"), "-p", "."], { cwd: web, encoding: "utf8" });
		if (tsc.status !== 0) throw new Error(`tsc failed in ${rev}:\n${tsc.stdout}`);
		for (const name of TESTS) {
			writeFileSync(refFile(name), gzipSync(record(web, name, true)));
			console.log(`reference recorded: ${name} at ${rev}`);
		}
	} catch (e) {
		console.log(String(e.message ?? e));
		process.exitCode = 1;
	} finally {
		git("worktree", "remove", "--force", wt);
	}
	process.exit();
}

if (args[0] === "--save") {
	const now = {};
	for (const name of TESTS) {
		const text = record(process.cwd(), name, true);
		now[name] = sum(text);
		writeFileSync(refFile(name), gzipSync(text));
	}
	writeFileSync(EXPECTED, JSON.stringify(now, null, "\t") + "\n");
	console.log(`saved: ${TESTS.length} recordings as expected (${total(now)} frames)`);
	process.exit();
}

const expected = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, "utf8")) : {};
const now = {},
	differs = [];
for (const name of TESTS) {
	now[name] = record(process.cwd(), name, false);
	const want = expected[name];
	if (want && want.sha === now[name].sha) continue;
	differs.push(name);
	if (!want) {
		console.log(`${name}: no expected recording yet (--save makes one)`);
		continue;
	}
	console.log(`${name}: draws differently (${now[name].frames} frames, expected ${want.frames})`);
	const ref = refFile(name),
		a = existsSync(ref) ? gunzipSync(readFileSync(ref)).toString("utf8") : "";
	if (!a || sum(a).sha !== want.sha) {
		console.log("  (no reference recording here to compare: --ref REV with the last commit that passed makes one)");
		continue;
	}
	const text = record(process.cwd(), name, true),
		file = path.join(OUT, `${name}.now.txt`);
	writeFileSync(file, text);
	const al = a.split("\n"),
		bl = text.split("\n");
	let i = 0;
	while (i < al.length && al[i] === bl[i]) i++;
	let f = i;
	while (f > 0 && !al[f].startsWith("frame ")) f--;
	console.log(
		`  first difference in ${al[f]?.slice(0, 60)}... (line ${i + 1}):\n  was: ${(al[i] ?? "(end)").slice(0, 400)}\n  now: ${(bl[i] ?? "(end)").slice(0, 400)}`,
	);
	console.log(`  whole recordings: ${ref} (gzip) and ${file}`);
}
if (differs.length) {
	console.log(
		`\nthe live view draws differently in: ${differs.join(", ")}. A tidy-up must not change this: find the cause. A change meant to show: --save, and say so in the commit.`,
	);
	process.exit(1);
}
console.log(`outcome: same pictures in all ${TESTS.length} live-view tests (${total(now)} frames)`);
