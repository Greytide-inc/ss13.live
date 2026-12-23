// server-prelude - runs inside the server.mjs worker thread. Gives the browser worker script (boot-worker.js) what it expects
// from a Web Worker: `self` with postMessage/onmessage, and a `fetch` that reads file: URLs (the dist folder). Then imports it.
import { parentPort, workerData } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PerformanceObserver, constants } from "node:perf_hooks";
import { getHeapStatistics } from "node:v8";

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
	const u = input instanceof URL ? input : new URL(String(input));
	if (u.protocol !== "file:") return realFetch(input, init);
	try {
		return new Response(await readFile(fileURLToPath(u)), { status: 200 });
	} catch {
		return new Response("not found", { status: 404 });
	}
};
globalThis.self = globalThis;
// --saves FILE (server.mjs): the data/ savefiles (character setups, tg's round-end saves) in one JSON file of base64, instead of in
// memory (no IndexedDB in Node), so they outlive a round and a restart. Written whole to FILE.tmp, then renamed over FILE.
if (workerData.saves) {
	const file = workerData.saves;
	globalThis.tgjsFileStore = {
		// A file that can't be read is moved aside first (code review 2026-10-27): the game starts with no saves after a failed load and
		// writes FILE within seconds, which would lose every setup in a file that could be mended by hand.
		async load() {
			try {
				return Object.fromEntries(
					Object.entries(JSON.parse(readFileSync(file, "utf8"))).map(([k, v]) => [k, new Uint8Array(Buffer.from(v, "base64"))]),
				);
			} catch (e) {
				if (e.code === "ENOENT") return {};
				const aside = `${file}.broken-${new Date().toISOString().replace(/[:.]/g, "-")}`;
				renameSync(file, aside);
				throw new Error(`${e.message}; the file is kept as ${aside}`, { cause: e });
			}
		},
		async save(files) {
			writeFileSync(file + ".tmp", JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v).toString("base64")]))));
			renameSync(file + ".tmp", file);
		},
	};
}
globalThis.tgjsServer = true; // game code reads this: single-player-only features (zoom out) are off on a server
globalThis.postMessage = (m) => parentPort.postMessage(m);
// The worker's "heap N MB" log notes read performance.memory, which only Chrome has: this thread's own heap here.
if (!performance.memory) Object.defineProperty(performance, "memory", { get: () => ({ usedJSHeapSize: getHeapStatistics().used_heap_size }) });
// Lag logs (2026-12-03): the server logged 300-500 ms "woke late" stalls and long ticks with no cause. A JS garbage collection
// of 100 ms or more (TGJS_GC_LOG_MS to change) gets its own round log line, so a stall at the same second is known to be one.
const gcLogMs = Number(process.env.TGJS_GC_LOG_MS) > 0 ? Number(process.env.TGJS_GC_LOG_MS) : 100; // unset, empty or 0: 100
const gcKinds = {
	[constants.NODE_PERFORMANCE_GC_MAJOR]: "full",
	[constants.NODE_PERFORMANCE_GC_MINOR]: "young",
	[constants.NODE_PERFORMANCE_GC_INCREMENTAL]: "incremental",
	[constants.NODE_PERFORMANCE_GC_WEAKCB]: "weak callbacks",
};
new PerformanceObserver((list) => {
	for (const e of list.getEntries())
		if (e.duration >= gcLogMs)
			parentPort.postMessage({
				type: "log",
				line: `[vm-boot] JS garbage collection ${e.duration.toFixed(0)} ms (${gcKinds[e.detail?.kind] ?? "other"}), heap now ${Math.round(getHeapStatistics().used_heap_size / 1048576)} MB`,
			});
}).observe({ entryTypes: ["gc"] });
parentPort.on("message", (data) => {
	if (typeof globalThis.onmessage === "function") globalThis.onmessage({ data });
});
await import(pathToFileURL(workerData.script).href);
parentPort.postMessage({ type: "worker-ready" });
