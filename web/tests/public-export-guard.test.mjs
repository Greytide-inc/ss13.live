// public-export-guard (code review 2026-10-27): tools/public-export.sh empties its target folder before copying the game in. Given a
// folder that isn't an export (a typo: the home folder, the desktop), it must stop before deleting anything. Usage (from web/): node tests/public-export-guard.test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let bad = 0; const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) bad++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "export-guard-"));
const run = (d, ...more) => spawnSync("bash", ["tools/public-export.sh", d, ...more], { encoding: "utf8" });
// a folder of someone's own files
fs.mkdirSync(path.join(dir, "renders")); fs.writeFileSync(path.join(dir, "renders/final.blend"), "precious");
let r = run(dir);
check(r.status !== 0 && fs.existsSync(path.join(dir, "renders/final.blend")), `a folder of other files: refused, nothing deleted (exit ${r.status}: ${r.stderr.trim().slice(0, 120)})`);
// a git repo that isn't the export (its own history)
spawnSync("git", ["-C", dir, "init", "-q"]); spawnSync("git", ["-C", dir, "-c", "user.name=x", "-c", "user.email=x@x", "commit", "-q", "--allow-empty", "-m", "my project"]);
r = run(dir);
check(r.status !== 0 && fs.existsSync(path.join(dir, "renders/final.blend")), `another git repo: refused, nothing deleted (exit ${r.status})`);
fs.rmSync(dir, { recursive: true, force: true });
// an earlier export with the "Source: <commit>" message: taken, and the new commit has a real title, the change list and its own Source line
const exp = fs.mkdtempSync(path.join(os.tmpdir(), "export-msg-"));
const git = (...a) => spawnSync("git", a, { encoding: "utf8" }).stdout.trim();
const prev = git("rev-parse", "--short=8", "HEAD~3"), head = git("rev-parse", "--short=8", "HEAD");
spawnSync("git", ["-C", exp, "init", "-q"]); fs.writeFileSync(path.join(exp, "old.txt"), "old");
spawnSync("git", ["-C", exp, "add", "-A"]); spawnSync("git", ["-C", exp, "-c", "user.name=x", "-c", "user.email=x@x", "commit", "-q", "-m", `Old export\n\nSource: ${prev}`]);
r = run(exp, "Test title");
const msg = git("-C", exp, "log", "-1", "--format=%B");
check(r.status === 0 && msg.startsWith("Test title\n") && msg.endsWith(`Source: ${head}`) && !fs.existsSync(path.join(exp, "old.txt")),
	`an earlier export: taken, message has the title and Source: ${head} (exit ${r.status}: ${r.stderr.trim().slice(0, 200)})`);
fs.rmSync(exp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
