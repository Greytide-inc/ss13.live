// snapshot-same - Boots the same map to the lobby twice and saves the world each time; passes when both saves match
// (object count, raw bytes, world.time). Guards the saved-world drift bug (2026-12-09: two saves of the same code differed).
// Usage (from web/, after npx tsc -p . and translate-tg): node tools/snapshot-same.mjs [MAP]   (~4 min, ~4 GB; one boot at a time)
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), ".."),
	map = process.argv[2] ?? "";
const one = (n) => {
	const raw = join(web, `build/snap-same-${n}.snap`),
		log = join(web, `build/snap-same-${n}.log`);
	const r = spawnSync(
		process.execPath,
		[
			"--max-old-space-size=4096",
			"build/dist/src/tools/boot.js",
			...(map ? ["--map", map] : []),
			"--ticks",
			"100000",
			"--seconds",
			"600",
			"--snapshot-save",
			raw,
			"--snapshot-exit",
			"--log",
			log,
			"--data-out",
			join(web, `build/snap-same-data-${n}`),
		],
		{ cwd: web, stdio: ["ignore", "ignore", "inherit"] },
	);
	rmSync(raw, { force: true });
	const line = readFileSync(log, "utf8").match(/^\[vm-boot\] snapshot saved.*$/m)?.[0];
	if (r.status !== 0 || !line) throw new Error(`boot ${n} failed (exit ${r.status}); see ${log}`);
	const m = /(\d+) objects, ([\d.]+) MB raw.*world\.time (\d+)/.exec(line);
	return { objects: +m[1], rawMB: +m[2], time: +m[3] };
};
const a = one(1),
	b = one(2);
const same = JSON.stringify(a) === JSON.stringify(b);
console.log(`first  ${JSON.stringify(a)}\nsecond ${JSON.stringify(b)}\n${same ? "ok: the two saves match" : "FAIL: the two saves differ"}`);
process.exit(same ? 0 : 1);
