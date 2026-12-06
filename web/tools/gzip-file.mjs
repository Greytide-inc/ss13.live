// gzip-file - gzipFile(src, dst): gzips a file with the system `gzip -6` command. Used for the saved worlds (build-static.mjs,
// make-snapshot.mjs): Node's own zlib (1.3.2.1-motley on Node 24) packs them ~20% worse (creative 21.6 vs 16.8 MB, 2026-12-06),
// and gzip -9 is both bigger and 5x slower than -6 on them. The page unpacks either the same way (DecompressionStream "gzip").
import { closeSync, openSync } from "node:fs";
import { spawnSync } from "node:child_process";

export function gzipFile(src, dst) {
	const fd = openSync(dst, "w");
	try {
		const r = spawnSync("gzip", ["-6", "-n", "-c", src], { stdio: ["ignore", fd, "inherit"] });
		if (r.error || r.status !== 0) throw new Error(`gzip -6 ${src} failed (${r.error?.message ?? `exit ${r.status}`})`);
	} finally {
		closeSync(fd);
	}
}
