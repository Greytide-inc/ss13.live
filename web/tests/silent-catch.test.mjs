// silent-catch.test.mjs - no empty catch block that hides an error without saying why: every one in src/, tools/ and tests/
// holds a comment (why ignoring is right); a retry loop uses tools/retry.mjs, which reports the last error when it gives up.
// Usage (from web/): node tests/silent-catch.test.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const walk = (d) =>
	readdirSync(d, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? (e.name === "node_modules" ? [] : walk(join(d, e.name))) : /\.(m?js|ts)$/.test(e.name) ? [join(d, e.name)] : [],
	);
const bad = [];
for (const f of ["src", "tools", "tests"].flatMap(walk)) {
	const text = readFileSync(f, "utf8");
	for (const m of text.matchAll(/catch\s*(\([^)]*\))?\s*\{\s*\}/g)) bad.push(`${f}:${text.slice(0, m.index).split("\n").length}`);
}
for (const b of bad) console.log(`FAIL silent catch (add a comment saying why, or use tools/retry.mjs): ${b}`);
console.log(bad.length ? `FAILED ${bad.length}` : "ok silent-catch: every empty catch says why");
process.exit(bad.length ? 1 : 0);
