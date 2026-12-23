// public-export-guard (code review 2026-10-27): tools/public-export.sh empties its target folder before copying the game in. Given a
// folder that isn't an export (a typo: the home folder, the desktop), it must stop before deleting anything. Usage (from web/): node tests/public-export-guard.test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let bad = 0;
const check = (ok, msg) => {
	console.log((ok ? "ok   " : "FAIL ") + msg);
	if (!ok) bad++;
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "export-guard-"));
const run = (d, ...more) => spawnSync("bash", ["tools/public-export.sh", d, ...more], { encoding: "utf8" });
// a folder of someone's own files
fs.mkdirSync(path.join(dir, "renders"));
fs.writeFileSync(path.join(dir, "renders/final.blend"), "precious");
let r = run(dir);
check(
	r.status !== 0 && fs.existsSync(path.join(dir, "renders/final.blend")),
	`a folder of other files: refused, nothing deleted (exit ${r.status}: ${r.stderr.trim().slice(0, 120)})`,
);
// a git repo that isn't the export (its own history)
spawnSync("git", ["-C", dir, "init", "-q"]);
spawnSync("git", ["-C", dir, "-c", "user.name=x", "-c", "user.email=x@x", "commit", "-q", "--allow-empty", "-m", "my project"]);
r = run(dir);
check(r.status !== 0 && fs.existsSync(path.join(dir, "renders/final.blend")), `another git repo: refused, nothing deleted (exit ${r.status})`);
fs.rmSync(dir, { recursive: true, force: true });
// an earlier export with the "Source: <commit>" message: taken, and the new commit has a real title, the change list and its own Source line
const exp = fs.mkdtempSync(path.join(os.tmpdir(), "export-msg-"));
const git = (...a) => spawnSync("git", a, { encoding: "utf8" }).stdout.trim();
const prev = git("rev-parse", "--short=8", "HEAD~3"),
	head = git("rev-parse", "--short=8", "HEAD");
spawnSync("git", ["-C", exp, "init", "-q"]);
fs.writeFileSync(path.join(exp, "old.txt"), "old");
spawnSync("git", ["-C", exp, "add", "-A"]);
spawnSync("git", ["-C", exp, "-c", "user.name=x", "-c", "user.email=x@x", "commit", "-q", "-m", `Old export\n\nSource: ${prev}`]);
r = run(exp, "Test title");
const msg = git("-C", exp, "log", "-1", "--format=%B");
check(
	r.status === 0 && msg.startsWith("Test title\n") && msg.endsWith(`Source: ${head}`) && !fs.existsSync(path.join(exp, "old.txt")),
	`an earlier export: taken, message has the title and Source: ${head} (exit ${r.status}: ${r.stderr.trim().slice(0, 200)})`,
);
fs.rmSync(exp, { recursive: true, force: true });
// commit titles in the public message carry no plan names or step numbers (asked for 2026-12-09): stripped, or the title is left out (empty line)
const cases = [
	["Live view: live-items untangled (live view simplify, step 5)", "Live view: live-items untangled"],
	["Creative: clear-world button (creative-menu.md step 3; plan done and archived)", "Creative: clear-world button"],
	["Deleting goes JS's way (clean-code step 2 alone): no reference counts, faster", "Deleting goes JS's way: no reference counts, faster"],
	["Plain tile saves, step 1: space tiles saved as a template plus x, y, z", "Plain tile saves: space tiles saved as a template plus x, y, z"],
	["Creative mode step 1: a flat floor map made at start (?map=creative&size=N)", "Creative mode: a flat floor map made at start (?map=creative&size=N)"],
	[
		"Saved worlds packed with the gzip command, not Node's zlib; plain tile saves step 2 dropped",
		"Saved worlds packed with the gzip command, not Node's zlib",
	],
	["Live view simplify done: plan archived, client-scene.ts header lists the parts", ""],
	["Docs: CREDITS.md lists each part's licence; doc claims reworded", "Docs: CREDITS.md lists each part's licence; doc claims reworded"],
	["Throwing: a thing deleted mid-flight lands quietly (tg bug)", "Throwing: a thing deleted mid-flight lands quietly (tg bug)"],
];
r = spawnSync("bash", ["tools/public-export.sh", "--clean-titles"], { encoding: "utf8", input: cases.map((c) => c[0]).join("\n") + "\n" });
const got = r.stdout.split("\n");
cases.forEach(([from, want], i) => check(got[i] === want, `title cleaned: ${JSON.stringify(from)} -> ${JSON.stringify(got[i])}`));
process.exit(bad ? 1 : 0);
