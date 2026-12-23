// runtime-icons - icons built at run time (fcopy_rsc'd /icons, e.g. tg's blood and damage overlays) -> blob: URLs of real
// .dmi files for the page. Split out of load-world.ts so a test can drive it.

import { encodeDmi } from "../dmi/png.js";
import { type IconImage, type IconRecipe, evalRecipe, recipePaths } from "../dmi/icon-ops.js";

export interface RuntimeIconsCtx {
	runtimeIcons: Map<string, IconRecipe>;
	/** decoded icon files (null: fetched, but no pixels); vm.loadIcon reads them */
	pixels: Map<string, IconImage | null>;
	fetchPixels: (path: string) => Promise<IconImage | null>;
	normPath: (path: string) => string;
	loadIcon: (path: string) => IconImage | null;
	post: (m: unknown) => void;
	log: (line: string) => void;
	/** this world's start time, so a later world's icon isn't the page's cached one */
	tag: string;
}

// The worker sends the bytes under a made-up blob: name (rtIcon) and the page makes the real URL. URL.createObjectURL in a
// Firefox worker waits on the main thread with the worker's queue empty, which starts its 5 s idle GC: a ~1 s freeze 5 s
// after a spawn that drew one. The name ends in ")" so no name is the start of another (the page's server path swaps them
// by text).
// An icon whose files aren't decoded yet isn't built: built then, it would miss them for good (a bloody item drawn as a solid
// white copy: the blood pattern file was missing, so its multiply step was skipped). It has no URL until they arrive;
// then takeReady() says once that the views are to be resent, which builds it.
export function makeRuntimeIcons(ctx: RuntimeIconsCtx) {
	const { runtimeIcons, pixels, fetchPixels, normPath, loadIcon, post, log, tag } = ctx;
	const urls = new Map<string, string>(),
		loading = new Set<string>();
	let ready = false;
	const runtimeUrl = (path: string): string | null => {
		const recipe = runtimeIcons.get(path);
		if (!recipe) return null;
		let url = urls.get(path);
		if (!url) {
			const need = recipePaths(recipe)
				.map(normPath)
				.filter((p) => !pixels.has(p));
			if (need.length) {
				for (const p of need) {
					if (loading.has(p)) continue;
					loading.add(p);
					log(`[vm-boot] runtime icon ${path} waits for ${p}`);
					void fetchPixels(p)
						.catch(() => null)
						.then((i) => {
							pixels.set(p, i);
							loading.delete(p);
							ready = true;
						});
				}
				return null;
			}
			const dmi = encodeDmi(evalRecipe(recipe, loadIcon));
			urls.set(path, (url = `blob:rticon(${tag}:${path})`));
			post({ type: "rtIcon", url, path, dmi }); // before the view that uses the URL
			log(`[vm-boot] runtime icon ${path} sent to the page as a ${dmi.length}-byte .dmi (${url})`);
		}
		return url;
	};
	const takeReady = (): boolean => {
		const r = ready;
		ready = false;
		return r;
	};
	return { runtimeUrl, takeReady };
}
