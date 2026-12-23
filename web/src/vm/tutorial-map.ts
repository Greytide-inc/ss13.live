// The controls tutorial's map (site.md step 5): one small quiet room, made when the world starts, as Creative's floor is
// (creative-map.ts). ?map=tutorial (boot.ts: --map tutorial) writes it where tg's map loader looks plus data/next_map.json naming it
// ("Tutorial": is_tutorial() in game/code/modules/tutorial/tutorial.ts), so SSmapping loads it as the station (z2).
// The room is ROOM_W x ROOM_H tiles of plain floor, ringed by RIM tiles of indestructible wall (wider than half the 15-tile view,
// so space beyond is never in sight). The area is tg's away-mission beach renamed: gravity, powered without an APC, fully lit.
// In the room: a table with a bike horn and a toolbox, a closet and a chair: things to pick up, use, drop, open and sit on.
// The player round-start joins as an Assistant on the start tile (left of the middle). The game mode is extended: no antagonists.
import { trimWorld } from "./creative-map.js";

const RIM = 8;
export const ROOM_W = 11,
	ROOM_H = 7;

/** What stands on each room tile, by [x, y] from the room's top left corner (the start tile is separate). */
export const ROOM_THINGS: [number, number, string][] = [
	[5, 1, "/obj/structure/table,/obj/item/weapon/bikehorn"],
	[6, 1, "/obj/structure/table,/obj/item/weapon/storage/toolbox/mechanical"],
	[9, 3, "/obj/structure/closet"],
	[5, 5, "/obj/structure/chair"],
];
export const START: [number, number] = [2, 3];

/** The _maps json and the .dmm text of the tutorial room. */
export function tutorialMap(): { json: string; dmm: string } {
	const area = '/area/awaymission/beach{name = "Tutorial"}',
		floor = "/turf/open/floor/plasteel";
	const keys = [
		`"w" = (/turf/closed/indestructible,${area})`,
		`"f" = (${floor},${area})`,
		`"s" = (/obj/effect/landmark/start/assistant,/obj/effect/landmark/latejoin,/obj/effect/landmark/observer_start,${floor},${area})`,
	];
	const at = new Map<string, string>();
	ROOM_THINGS.forEach(([x, y, objs], i) => {
		const k = String.fromCharCode(97 + i); // "a", "b"...: none is w, f or s
		keys.push(`"${k}" = (${objs},${floor},${area})`);
		at.set(`${x},${y}`, k);
	});
	at.set(`${START[0]},${START[1]}`, "s");
	const rows: string[] = [];
	for (let y = 0; y < ROOM_H + 2 * RIM; y++) {
		let row = "";
		for (let x = 0; x < ROOM_W + 2 * RIM; x++) {
			const rx = x - RIM,
				ry = y - RIM;
			const inside = rx >= 0 && rx < ROOM_W && ry >= 0 && ry < ROOM_H;
			row += !inside ? "w" : (at.get(`${rx},${ry}`) ?? "f");
		}
		rows.push(row);
	}
	const dmm = `${keys.join("\n")}\n\n(1,1,1) = {"\n${rows.join("\n")}\n"}\n`;
	const json = JSON.stringify({
		map_name: "Tutorial",
		map_path: "map_files/tutorial",
		map_file: "tutorial.dmm",
		minetype: "none",
		transition_config: "default",
	});
	return { json, dmm };
}

/** Sets a VM up for the tutorial: the room in its VFS, the same trimmed world as Creative's floor, and extended as the game mode. */
export function setUpTutorial(vm: Parameters<typeof trimWorld>[0]): void {
	const m = tutorialMap();
	vm.vfs.writeText("_maps/map_files/tutorial/tutorial.dmm", m.dmm);
	vm.vfs.writeText("data/next_map.json", m.json);
	vm.vfs.writeText("data/mode.txt", "extended");
	trimWorld(vm);
}
