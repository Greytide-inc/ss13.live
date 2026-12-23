// The headless Chromium that Playwright installed, whichever version is there now (its folder name changes with each update).
import { existsSync, readdirSync } from "node:fs";

const cache = process.env.HOME + "/.cache/ms-playwright";

export function chromePath() {
	const found = (existsSync(cache) ? readdirSync(cache) : [])
		.filter((d) => /^chromium_headless_shell-\d+$/.test(d))
		.sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
		.map((d) => `${cache}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
		.find((p) => existsSync(p));
	if (!found) throw new Error(`no chromium_headless_shell-* in ${cache}: npx playwright install chromium-headless-shell`);
	return found;
}
