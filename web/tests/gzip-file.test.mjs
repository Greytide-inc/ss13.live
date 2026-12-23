// gzip-file.test - the saved-world packer (tools/gzip-file.mjs) round-trips a file exactly. Its size gain shows only on real
// saved worlds (on made-up text Node's zlib packs as well or better), so it is measured there, not here.
import { gunzipSync } from "node:zlib";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipFile } from "../tools/gzip-file.mjs";

const dir = mkdtempSync(join(tmpdir(), "gzip-file-")),
	src = join(dir, "a.snap"),
	dst = join(dir, "a.snap.gz");
try {
	const parts = [];
	for (let i = 0; i < 200000; i++)
		parts.push(
			`{"t":"/turf/open/floor/plasteel${i % 7 ? "" : "/dark"}","x":${i % 255},"y":${(i / 255) | 0},"z":${2 + (i % 3)},"air":[${(i * 2654435761) % 997},21.8,82.1],"c":[]}`,
		);
	const data = Buffer.from(parts.join("\n"));
	writeFileSync(src, data);
	gzipFile(src, dst);
	const gz = readFileSync(dst);
	if (!gunzipSync(gz).equals(data)) throw new Error("gzipFile output does not unpack to the original bytes");
	if (gz[0] !== 0x1f || gz[1] !== 0x8b) throw new Error("gzipFile output is not a gzip file");
	console.log(`ok gzip-file: round trip exact (${data.length} -> ${gz.length} bytes)`);
} finally {
	rmSync(dir, { recursive: true, force: true });
}
