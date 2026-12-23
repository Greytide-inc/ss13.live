// boundaries.test.mjs - which engine folder may import which, so a new wrong-way import fails npm test (2026-12-05 audit).
// The engine is layered, low to high: vfs, dmi -> vm -> translate, appearance -> render -> worker -> tools. A folder imports
// only folders below it (ALLOWED). render may import worker for types only (worker/client-view.ts describes what it draws).
// Nothing in src/ imports web/tools, web/worker or web/game; every web/game file imports only "#runtime".
// Folders above vm reach it only through its front door, src/vm/index.ts; render (the page's main thread, which must not load
// the whole vm) keeps its direct import of vm/view-los.ts.
// A legal new edge: add it to ALLOWED with a reason. Run from web/: node tests/boundaries.test.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ALLOWED = {
	vfs: [],
	dmi: [],
	vm: ["vfs", "dmi"],
	translate: ["vm", "vfs", "dmi"],
	appearance: ["vm", "vfs", "dmi"],
	render: ["appearance", "vm", "vfs", "dmi"],
	worker: ["render", "appearance", "translate", "vm", "vfs", "dmi"],
	tools: ["worker", "render", "appearance", "translate", "vm", "vfs", "dmi"],
};
const TYPE_ONLY = { render: ["worker"] };
const VM_DIRECT = { render: ["src/vm/view-los.js"] };

const files = (dir) =>
	readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((e) => e.isFile() && /\.(ts|mts|mjs|js)$/.test(e.name))
		.map((e) => join(e.parentPath, e.name));
// static import/export ... from "x" (with "type" noted) and import("x")
const IMPORT_RE = /(?:^|[\n;])\s*(?:import|export)\s+(type\s+)?(?:[^'"`;]*?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

const bad = [];
const web = resolve(".");
for (const f of files("src")) {
	const from = relative("src", f).split("/")[0];
	if (!(from in ALLOWED)) {
		bad.push(`${f}: folder src/${from} has no rule in boundaries.test.mjs`);
		continue;
	}
	for (const m of readFileSync(f, "utf8").matchAll(IMPORT_RE)) {
		const spec = m[2] ?? m[3];
		if (!spec.startsWith(".")) continue;
		const to = relative(web, resolve(dirname(f), spec));
		if (!to.startsWith("src/")) {
			bad.push(`${f}: imports ${spec} (outside src/)`);
			continue;
		}
		const mod = to.split("/")[1];
		if (mod === "vm" && from !== "vm" && to !== "src/vm/index.js" && !VM_DIRECT[from]?.includes(to)) {
			bad.push(`${f}: imports ${spec}: outside vm, use its front door ../vm/index.js`);
			continue;
		}
		if (mod === from || ALLOWED[from].includes(mod)) continue;
		if (m[1] && TYPE_ONLY[from]?.includes(mod)) continue;
		bad.push(`${f}: src/${from} may not import src/${mod} (${spec})${TYPE_ONLY[from]?.includes(mod) ? " except with import type" : ""}`);
	}
}
for (const f of files("game")) {
	for (const m of readFileSync(f, "utf8").matchAll(IMPORT_RE)) {
		const spec = m[2] ?? m[3];
		if (spec !== "#runtime") bad.push(`${f}: game code imports only "#runtime", not ${spec}`);
	}
}

for (const b of bad) console.log(`FAIL ${b}`);
console.log(bad.length ? `boundaries: ${bad.length} wrong import(s)` : "boundaries ok");
process.exit(bad.length ? 1 : 0);
