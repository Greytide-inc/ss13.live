// asset-leave.test.mjs - send_asset / send_asset_list (asset_cache.ts) wait for the page to confirm a file arrived; a player who
// leaves during that wait has their client deleted, and the wait read the deleted client's vars: "Cannot read
// null.completed_asset_jobs" (bugs list, mp-check 2026-11-13, leak-server 2026-12-09). In DM the deleted client reads as
// null and the wait just ends. No boot. Usage (from web/, after `npx tsc -p .` and `node tools/translate-tg.mjs`):
// node tests/asset-leave.test.mjs
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const web = resolve(import.meta.dirname, "..");
const imp = (p) => import(pathToFileURL(resolve(web, p)).href);
const { loadGame } = await imp("build/dist/src/tools/game-tree.js");
const { VM } = await imp("build/dist/src/vm/interpreter.js");
const rt = await imp("build/dist/src/translate/runtime.js");
const { tree, install } = await loadGame();
const vm = new VM(tree);
const errors = [];
vm.onRuntimeError = (e) => errors.push(e.message);
install(vm);
vm.runGlobalInit();
vm.natives.set("/proc/winexists", () => 1); // the page has its asset_cache_browser window: the send waits for the page's answer

let failures = 0;
for (const [proc, what] of [
	["/proc/send_asset", "a file"],
	["/proc/send_asset_list", "a list of files"],
]) {
	errors.length = 0;
	const c = vm.newBare(tree.getType("/client"), [], null);
	for (const v of ["cache", "sending", "completed_asset_jobs"]) c.setVar(v, rt.list());
	c.setVar("last_asset_job", 0);
	vm.call(rt.P(proc), [c, proc === "/proc/send_asset" ? "x.png" : rt.list("x.png", "y.png"), 1]); // sleeps in its wait
	vm.runTick();
	const waiting = c.getVar("sending").items.length > 0; // still in its wait, else the test proves nothing
	vm.markDeleted(c); // the player left
	for (let i = 0; i < 60; i++) vm.runTick();
	const ok = waiting && errors.length === 0;
	if (!ok) failures++;
	console.log(
		`${ok ? "ok  " : "FAIL"} a player leaves while ${what} is being sent: ${ok ? "no runtimes" : !waiting ? "the send never waited" : errors.slice(0, 3).join(" | ")}`,
	);
}
process.exit(failures ? 1 : 0);
