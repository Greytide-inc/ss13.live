// snapshot-cache - makes the saved world (build/snapshot-cache) of each map whose copy is missing or from another build. A scenario
// (boot.js --scenario) loads it instead of starting the station (~35 s each); build:static ships it.
// Usage (from web/, after npx tsc -p . and translate-tg): node tools/snapshot-cache.mjs [MAP...] [--fresh-snapshot]   (no map: BoxStation)
// Used by build-static.mjs and tools/scenario-check.sh.
import { snapshotKey, snapNames } from "./snapshot-key.mjs";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { gzipFile } from "./gzip-file.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * The saved world of `map` ("" or a BoxStation name: BoxStation) in web/build/snapshot-cache, made by a boot to the lobby when the
 * cached one doesn't match this build (key: snapshotKey) or `fresh`. Returns a warning line when the boot had runtime errors, else "".
 */
export function ensureSnapshot(web, map, { key = snapshotKey(web), fresh = false } = {}) {
	const nm = snapNames(map),
		snapCache = join(web, "build/snapshot-cache");
	if (nm.slug === "box") map = "";
	const label = map || "BoxStation";
	const cachedKey = (() => {
		try {
			return readFileSync(join(snapCache, nm.key), "utf8");
		} catch {
			return ""; // no cached snapshot yet: make one
		}
	})();
	if (!fresh && cachedKey === key && existsSync(join(snapCache, nm.gz)) && existsSync(join(snapCache, nm.meta))) {
		console.log(`snapshot ${label}: reused (nothing that runs before the lobby changed; --fresh-snapshot to force a new one)`);
		return "";
	}
	// the pre-started world. Booted translated, always (the page can only load a translated snapshot).
	const raw = join(web, `build/world-${nm.slug}.snap`),
		logFile = join(web, `build/snapshot-build-${nm.slug}.log`),
		t0 = Date.now();
	rmSync(raw, { force: true });
	console.log(`booting ${label} to the lobby for the snapshot (~2 min)...`);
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
			logFile,
			"--data-out",
			join(web, `build/snapshot-build-data-${nm.slug}`),
		],
		{ cwd: web, stdio: ["ignore", "ignore", "inherit"] },
	);
	const log = readFileSync(logFile, "utf8");
	if (r.status !== 0 || !log.includes("[vm-boot] snapshot saved")) throw new Error(`snapshot boot of ${label} failed (exit ${r.status}); see ${logFile}`);
	const bootS = (Date.now() - t0) / 1000,
		runtimes = (log.match(/^\[vm-boot\] runtime:/gm) ?? []).length;
	if (runtimes)
		console.log(`WARNING: ${runtimes} runtime errors before the lobby in the ${label} snapshot boot (every load starts with them); see ${logFile}`);
	const t1 = Date.now();
	mkdirSync(snapCache, { recursive: true });
	const gz = join(snapCache, nm.gz);
	gzipFile(raw, gz);
	const rawBytes = statSync(raw).size,
		gzBytes = statSync(gz).size;
	writeFileSync(join(snapCache, nm.meta), JSON.stringify({ raw: rawBytes, gz: gzBytes, made: new Date().toISOString() }) + "\n");
	console.log(
		`snapshot ${label}: ${(rawBytes / 1048576).toFixed(1)} MB raw, ${(gzBytes / 1048576).toFixed(1)} MB gzip; boot+save ${bootS.toFixed(0)} s, gzip ${((Date.now() - t1) / 1000).toFixed(0)} s; ${log
			.match(/^\[vm-boot\] snapshot saved.*$/m)?.[0]
			.replace(/.* at /, "saved at ")
			.slice(0, 60)}`,
	);
	rmSync(raw, { force: true });
	writeFileSync(join(snapCache, nm.key), key);
	return runtimes ? `${runtimes} runtime errors in the ${label} load (${logFile.replace(/.*\/web\//, "web/")})` : "";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const web = resolve(dirname(fileURLToPath(import.meta.url)), ".."),
		args = process.argv.slice(2),
		maps = args.filter((a) => !a.startsWith("--")),
		key = snapshotKey(web),
		done = new Set();
	for (const m of maps.length ? maps : [""]) {
		const slug = snapNames(m).slug;
		if (done.has(slug)) continue;
		done.add(slug);
		ensureSnapshot(web, m, { key, fresh: args.includes("--fresh-snapshot") });
	}
}
