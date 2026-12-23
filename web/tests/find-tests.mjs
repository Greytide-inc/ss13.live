// find-tests.mjs - the test list for npm test (tests/all.mjs): every *.test.mjs / *.test.ts file under tests/ and src/, found on disk, so a new test can't be forgotten.
// A .ts test runs as its compiled copy in build/dist. KEPT_OUT lists the ones npm test doesn't run, each with its own npm script; EXTRA lists runs that aren't *.test files.
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";

export const KEPT_OUT = {
	"tests/dmi/dmi-all.test.ts": "slow: every icon in the game (npm run test:dmi-all)",
	"tests/static/sw.test.mjs": "browser (npm run test:sw)",
	"tests/static/restart.test.mjs": "browser (npm run test:restart)",
	"tests/static/known-bug-sw-popup.test.mjs": "known bug, fails on purpose until it's fixed (debug/README.md, npm run test:known-bug-sw-popup)",
};
export const EXTRA = [
	["build/dist/tests/run.js"],
	[
		"tools/tgui-quick.mjs",
		"stack-3sheets",
		"communications_console-purchase",
		"mecha_fabricator-parts",
		"autolathe-category",
		"pda-main",
		"pda-messenger",
		"pda-bots",
		"pda-chat",
		"pda-messages",
	],
];
const SKIP_DIRS = new Set(["node_modules", "fixtures", "tgui-fixtures"]);

function walk(root, dir, out) {
	if (!existsSync(path.join(root, dir))) return;
	for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
		const rel = dir + "/" + e.name;
		if (e.isDirectory()) {
			if (!SKIP_DIRS.has(e.name)) walk(root, rel, out);
		} else if (/\.test\.(mjs|ts)$/.test(e.name)) out.push(rel);
	}
}

// Returns { tests: [[script, ...args]], unknownKeptOut: [names in KEPT_OUT with no file] }, sorted by path, from web/ (root).
export function findTests(root = ".", keptOut = KEPT_OUT, extra = EXTRA) {
	const files = [];
	for (const d of ["tests", "src"]) walk(root, d, files);
	files.sort();
	const tests = files.filter((f) => !(f in keptOut)).map((f) => [f.endsWith(".ts") ? "build/dist/" + f.replace(/\.ts$/, ".js") : f]);
	return { tests: [...tests, ...extra], unknownKeptOut: Object.keys(keptOut).filter((f) => !files.includes(f)) };
}
