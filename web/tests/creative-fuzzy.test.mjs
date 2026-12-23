// creative-fuzzy.test.mjs - the Creative menu's fuzzy search (FUZZY in game/code/modules/creative/menus.ts, run inside the menu's
// window): half-remembered names find the right sprite first. Usage (from web/): node tests/creative-fuzzy.test.mjs
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../game/code/modules/creative/menus.ts", import.meta.url), "utf8");
const m = /const FUZZY = `([\s\S]*?)`;/.exec(src);
if (!m) {
	console.log("FAIL: no FUZZY string in menus.ts");
	process.exit(1);
}
const cmScore = new Function(m[1] + ";return cmScore")();

// [name, type path tail] like the menu's catalogue
const CAT = [
	["space carp", "hostile/carp"],
	["Ian", "corgi/Ian"],
	["corgi", "dog/corgi"],
	["fire extinguisher", "weapon/extinguisher"],
	["extended capacity fire extinguisher", "extinguisher/advanced"],
	["wall", "closed/wall"],
	["reinforced wall", "wall/r_wall"],
	["window", "structure/window"],
	["reinforced window", "window/reinforced"],
	["stun baton", "melee/baton"],
	["crowbar", "weapon/crowbar"],
	["red crowbar", "crowbar/red"],
	["welding tool", "weapon/weldingtool"],
	["airlock", "door/airlock"],
	["medkit", "storage/firstaid"],
	["wooden table", "table/wood"],
	["table", "structure/table"],
	["space cleaner", "spray/cleaner"],
	["Poly", "parrot/Poly"],
];
const find = (q) =>
	CAT.map(([n, t]) => [cmScore(q, n, t), n])
		.filter((x) => x[0] !== null)
		.sort((a, b) => b[0] - a[0])
		.map((x) => x[1]);
const cases = [
	// [query, first result, or "none" when nothing may match]
	["carp", "space carp"],
	["spc crp", "space carp"],
	["corgi", "corgi"],
	["ian", "Ian"],
	["fire ext", "fire extinguisher"],
	["extngshr", "fire extinguisher"],
	["rwall", "reinforced wall"],
	["r wall", "reinforced wall"],
	["wall", "wall"],
	["baton", "stun baton"],
	["weld", "welding tool"],
	["crow", "crowbar"],
	["tabel", "none"],
	["table", "table"],
	["wood tab", "wooden table"],
	["zzz", "none"],
	["reinf win", "reinforced window"],
	["parrot", "Poly"],
];
let bad = 0;
for (const [q, want] of cases) {
	const got = find(q);
	const ok = want === "none" ? got.length === 0 : got[0] === want;
	if (!ok) {
		bad++;
		console.log(`FAIL "${q}": wanted ${want}, got ${JSON.stringify(got.slice(0, 4))}`);
	}
}
// "corgi" must also find Ian (by its type path), after the corgi itself
const c = find("corgi");
if (!c.includes("Ian") || c.indexOf("Ian") < c.indexOf("corgi")) {
	bad++;
	console.log(`FAIL "corgi" should list corgi then Ian: ${JSON.stringify(c)}`);
}
if (bad) process.exit(1);
console.log(`ok creative-fuzzy: ${cases.length + 1} searches`);
