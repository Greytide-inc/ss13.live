// retry.mjs - try something until it works; when it never does, the error says what failed and why the last try did.
// Usage: list = await retry("Chromium's debug port", async () => (await fetch(url)).json());
//        ws = await retry("Firefox's BiDi socket", () => openSocket(url), { tries: 100, waitMs: 300 });
// Each try waits waitMs first (a browser or server just started needs the time).
export async function retry(what, fn, { tries = 50, waitMs = 200 } = {}) {
	let last;
	for (let i = 0; i < tries; i++) {
		await new Promise((r) => setTimeout(r, waitMs));
		try {
			return await fn();
		} catch (e) {
			last = e;
		}
	}
	throw new Error(`${what}: gave up after ${tries} tries (${((tries * waitMs) / 1000).toFixed(0)} s); last error: ${last?.message ?? last}`);
}

/** A WebSocket once it is open; rejects when it fails to connect. */
export const openSocket = (url) =>
	new Promise((ok, no) => {
		const s = new WebSocket(url);
		s.onopen = () => ok(s);
		s.onerror = (e) => no(new Error(`WebSocket ${url}: ${e?.message ?? "connection failed"}`));
	});
