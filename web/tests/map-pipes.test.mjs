// map-pipes.test.mjs - no station map (the _maps/*.json list) has two pipes on one tile that reach out the same side: each one
// grabs the same neighbour, so one pipe network ends up with a null gas mixture or a machine's setPipenet index runs out of
// bounds (tg's own map bugs: Omega had 105 runtimes in a boot, Cere's gas pump at 136,125 a broken network). Usage (from web/): node tests/map-pipes.test.mjs
// Knows simple pipes, manifolds, 4-way manifolds, one-pipe machines (vents, connectors) and two-pipe machines (pumps, valves);
// in 2017 tg pipe colour doesn't matter (no pipe layers), so a supply and a scrubber pipe side by side clash too.
import { readFileSync, readdirSync } from "node:fs";

const N = 1,
	S = 2,
	E = 4,
	W = 8;

function parseDmm(t) {
	// tgm: "key" = (atoms), then (x,1,1) = {" one key per line, top row first "}
	const keys = {},
		cols = {};
	for (const m of t.matchAll(/^"(\w+)" = \(([\s\S]*?)\)\n(?="|\n)/gm)) keys[m[1]] = m[2];
	for (const m of t.matchAll(/^\((\d+),1,1\) = \{"\n([\s\S]*?)\n"\}/gm)) cols[+m[1]] = m[2].split("\n");
	return { keys, cols };
}

function atoms(def) {
	// split a key's atom list at top-level commas
	const out = [];
	let depth = 0,
		cur = "";
	for (const ch of def) {
		if (ch === "{") depth++;
		if (ch === "}") depth--;
		if (ch === "," && depth === 0) {
			out.push(cur.trim());
			cur = "";
		} else cur += ch;
	}
	if (cur.trim()) out.push(cur.trim());
	return out;
}

function sides(atom) {
	// the sides an atmos object connects on, or null for kinds this test doesn't know
	const path = atom.split("{")[0].trim(),
		m = atom.match(/\bdir = (\d+)/),
		dir = m ? +m[1] : S;
	if (!path.startsWith("/obj/machinery/atmospherics/")) return null;
	if (/\/pipe\/simple\//.test(path)) return dir === N || dir === S ? [N, S] : dir === E || dir === W ? [E, W] : [N, S, E, W].filter((b) => dir & b);
	if (/\/pipe\/manifold4w\//.test(path)) return [N, S, E, W];
	if (/\/pipe\/manifold\//.test(path)) return [N, S, E, W].filter((b) => b !== dir);
	if (/\/components\/unary\//.test(path)) return [dir];
	if (/\/components\/binary\//.test(path)) return [dir, { 1: S, 2: N, 4: W, 8: E }[dir]];
	return null;
}

export function clashes(dmmText) {
	// ["x,y: atom", ...] for each tile where a pipe reaches a side another already reaches
	const { keys, cols } = parseDmm(dmmText),
		badKeys = new Map();
	for (const [k, def] of Object.entries(keys)) {
		let used = 0;
		for (const a of atoms(def)) {
			const s = sides(a);
			if (!s) continue;
			if (s.some((b) => used & b)) badKeys.set(k, a.replace(/\s+/g, " "));
			for (const b of s) used |= b;
		}
	}
	const out = [];
	for (const [x, col] of Object.entries(cols))
		col.forEach((k, i) => {
			if (badKeys.has(k)) out.push(`${x},${col.length - i}: ${badKeys.get(k)}`);
		});
	return out;
}

let bad = 0;
const fail = (t) => {
	bad++;
	console.log(`FAIL map-pipes: ${t}`);
};

// planted: a tile with two stacked east-west pipes clashes; a vent under a crossing pipe (different sides) doesn't
const planted = `"a" = (\n/obj/machinery/atmospherics/pipe/simple/supply/hidden{\n\tdir = 4\n\t},\n/obj/machinery/atmospherics/pipe/simple/scrubbers/hidden{\n\tdir = 8\n\t},\n/turf/open/floor/plasteel,\n/area/space)
"b" = (\n/obj/machinery/atmospherics/pipe/simple/supply/hidden{\n\tdir = 4\n\t},\n/obj/machinery/atmospherics/components/unary/vent_pump/on,\n/turf/open/floor/plasteel,\n/area/space)

(1,1,1) = {"
a
b
"}
`;
const p = clashes(planted);
if (p.length !== 1 || !p[0].startsWith("1,2:")) fail(`planted map: want one clash at 1,2, got ${JSON.stringify(p)}`);

const maps = readdirSync("../_maps").filter((f) => f.endsWith(".json"));
for (const j of maps) {
	const { map_path, map_file } = JSON.parse(readFileSync(`../_maps/${j}`, "utf8"));
	for (const c of clashes(readFileSync(`../_maps/${map_path}/${map_file}`, "utf8"))) fail(`${map_file} ${c}`);
}
if (bad) process.exit(1);
console.log(`PASS map-pipes: ${maps.length} station maps, no two pipes on one tile reach the same side`);
