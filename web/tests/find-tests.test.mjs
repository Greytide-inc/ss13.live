// find-tests.test.mjs - npm test finds test files itself: a new *.test file in a fake tree is run, a kept-out one isn't, and every kept-out name exists for real.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { findTests, KEPT_OUT } from "./find-tests.mjs";

const root = mkdtempSync(path.join(os.tmpdir(), "find-tests-"));
try {
	for (const f of [
		"tests/new-one.test.mjs",
		"tests/deep/two.test.ts",
		"src/vfs/three.test.ts",
		"tests/slow.test.mjs",
		"tests/fixtures/not-me.test.mjs",
		"tests/helper.mjs",
	]) {
		mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
		writeFileSync(path.join(root, f), "");
	}
	const { tests, unknownKeptOut } = findTests(root, { "tests/slow.test.mjs": "slow", "tests/gone.test.mjs": "gone" }, []);
	assert.deepEqual(
		tests.map((t) => t[0]),
		["src/vfs/three.test.js".replace(/^/, "build/dist/"), "build/dist/tests/deep/two.test.js", "tests/new-one.test.mjs"],
	);
	assert.deepEqual(unknownKeptOut, ["tests/gone.test.mjs"]);
} finally {
	rmSync(root, { recursive: true, force: true });
}

const real = findTests(".");
assert.deepEqual(real.unknownKeptOut, [], "KEPT_OUT names a file that doesn't exist");
assert.ok(
	real.tests.some((t) => t[0] === "tests/find-tests.test.mjs"),
	"this test finds itself",
);
for (const f of Object.keys(KEPT_OUT)) assert.ok(!real.tests.some((t) => t[0].includes(f.replace(/\.ts$/, ""))), f + " is kept out");
console.log("find-tests: ok (" + real.tests.length + " runs)");
