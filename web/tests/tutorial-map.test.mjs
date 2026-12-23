// tutorial-map.test.mjs - the controls tutorial's room (src/vm/tutorial-map.ts): a closed room, walls thick enough that space
// is never in sight, one start tile with the Assistant's start landmark, and the things the goal card names.
// Usage (from web/, after tsc): node tests/tutorial-map.test.mjs
import { tutorialMap, ROOM_W, ROOM_H } from "../build/dist/src/vm/tutorial-map.js";

const { dmm, json } = tutorialMap();
let bad = 0;
const check = (ok, what) => {
	if (!ok) {
		console.log("FAIL: " + what);
		bad++;
	}
};
const keys = new Map([...dmm.matchAll(/^"(\w)" = \((.*)\)$/gm)].map((m) => [m[1], m[2]]));
const rows = /\{"\n([\s\S]*?)\n"\}/.exec(dmm)[1].split("\n");
const W = rows[0].length;
check(
	rows.every((r) => r.length === W),
	"every row is as wide",
);
check(
	[...rows.join("")].every((k) => keys.has(k)),
	"every tile key is defined",
);
const open = []; // tiles that are not wall
rows.forEach((r, y) =>
	[...r].forEach((k, x) => {
		if (!keys.get(k).startsWith("/turf/closed/indestructible")) open.push([x, y]);
	}),
);
check(open.length === ROOM_W * ROOM_H, `the room has ${ROOM_W * ROOM_H} floor tiles (has ${open.length})`);
const xs = open.map((p) => p[0]),
	ys = open.map((p) => p[1]);
const rim = Math.min(Math.min(...xs), Math.min(...ys), W - 1 - Math.max(...xs), rows.length - 1 - Math.max(...ys));
check(rim >= 8, `walls at least 8 thick, more than half the 15-tile view (${rim})`);
const starts = [...rows.join("")].filter((k) => keys.get(k).includes("/obj/effect/landmark/start/assistant"));
check(starts.length === 1 && keys.get(starts[0]).includes("/obj/effect/landmark/latejoin"), "one start tile, with the late-join landmark");
for (const thing of [
	"/obj/item/weapon/bikehorn",
	"/obj/item/weapon/storage/toolbox/mechanical",
	"/obj/structure/closet",
	"/obj/structure/chair",
	"/obj/structure/table",
])
	check(
		[...rows.join("")].some((k) => keys.get(k).includes(thing)),
		"the room holds " + thing,
	);
check(JSON.parse(json).map_name === "Tutorial", "the map is named Tutorial (is_tutorial())");
if (bad) process.exit(1);
console.log("tutorial-map: ok");
