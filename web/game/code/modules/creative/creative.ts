// tg_js: creative mode's game code (the map itself: src/vm/creative-map.ts). Not from tg.
// You start as a ghost (new_player.ts), and the ghost's button row gets shortcuts to the admin tools (hud/ghost.ts):
// Become human (the Re-enter corpse button), Spawn, Spawn Rings, Drop DynEx Bomb and the mob fight mode.
// No CentCom announcements (priority_announce.ts, game_mode.ts's intercept report) and no random events (creative-map.ts's config).
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T, P, g, fmt } = rt;

/** True in Creative: the flat floor or a station map started as Creative (?map=creative-box, creative-mode-2.md step 11). */
rt.def("/proc/is_creative", function is_creative(f: Frame) {
	const c: Value = GLOB.SSmapping.config;
	return c.map_name == "Creative" || c.creative ? 1 : 0;
});
/** True on Creative's flat floor only (not a station map). */
rt.def("/proc/is_creative_floor", function is_creative_floor(f: Frame) {
	return GLOB.SSmapping.config.map_name == "Creative" ? 1 : 0;
});

// A ghost becomes a human where it floats: its old body is brought over if it still has a living one,
// else a new Assistant with the player's own look (character setup) is made, unhurtable like every creative player (job.ts).
rt.def("/mob/dead/observer/proc/become_human", function* become_human(f: Frame) {
	let here: Value = null;
	if (!this.client || !(here = rt.getStep(f, this, 0))) return 0;
	const mind: Value = this.mind;
	const body: Value = mind ? mind.current : null;
	if (rt.istype(body, T("/mob/living")) && !body.gc_destroyed) {
		yield* body.forceMove(here);
		this.can_reenter_corpse = 1;
		return yield* this.reenter_corpse();
	}
	const key: Value = this.key;
	const H: Value = yield* new_(T("/mob/living/carbon/human"), here);
	yield* this.client.prefs.copy_to(H);
	yield* H.dna.update_dna_identity();
	H.name = H.real_name;
	if (mind) yield* mind.transfer_to(H);
	else yield* H.mind_initialize();
	H.key = key;
	yield* GLOB.SSjob.EquipRank(H, "Assistant", 1);
	return H;
}, true);

// Creative mode's ghost buttons (hud/ghost.ts): Re-enter corpse renamed, then the four shortcuts left of the row.
// [type, screen_loc]; a button with a look() proc sets its own sprite and name.
const BOTTOM_ROW = [
	["/obj/screen/ghost/creative_spawn", "SOUTH:6,CENTER-6:24"],
	["/obj/screen/ghost/creative_rings", "SOUTH:6,CENTER-5:24"],
	["/obj/screen/ghost/creative_bomb", "SOUTH:6,CENTER-4:24"],
	["/obj/screen/ghost/creative_fight", "SOUTH:6,CENTER-3:24"],
];
// The column down the right side of the screen (creative-mode-2.md steps 6-8), added after the rest of the ghost HUD.
const SIDE_COLUMN = [
	["/obj/screen/ghost/creative_spawnmenu", "EAST:-6,NORTH:-6"], // menus.ts
	["/obj/screen/ghost/creative_pause", "EAST:-6,NORTH-2:-6"],
	["/obj/screen/ghost/creative_move", "EAST:-6,NORTH-3:-6"], // mover.ts
	["/obj/screen/ghost/creative_clear", "EAST:-6,NORTH-1:-6"], // last, so the buttons before it keep their places in static_inventory
];
rt.def("/datum/hud/ghost/proc/add_creative_buttons", function* add_creative_buttons(f: Frame, reenter: Value) {
	reenter.name = "Become human";
	yield* this.add_creative_row(0);
	return f.dot;
}, true);
rt.def("/datum/hud/ghost/proc/add_creative_side_buttons", function* add_creative_side_buttons(f: Frame) {
	yield* this.add_creative_row(1);
	return f.dot;
}, true);
rt.def("/datum/hud/ghost/proc/add_creative_row", function* add_creative_row(f: Frame, side: Value) {
	let using: Value = null;
	for (const [path, loc] of side ? SIDE_COLUMN : BOTTOM_ROW) {
		(using = (yield* new_(T(path)))).screen_loc = loc;
		if (hascall(using, "look")) using.look();
		this.static_inventory += using;
	}
	return f.dot;
}, true);

// The ghost's admin shortcut buttons (sprites: icons/mob/screen_ghost.dmi creative_spawn, creative_rings, creative_bomb).
// Each asks what it needs and runs the admin tool, so they work only for an admin (solo: always).
function* adminOf(f: Frame) {
	const holder = rt.fv(f, "holder", rt.fv(f, "client", f.usr));
	if (!holder) yield* g.call(f, P("/proc/to_chat"), null, [f.usr, "<span class='warning'>Only admins can use this.</span>"]);
	return holder;
}
function* askWhat(f: Frame, title: string) {
	return yield* g.op(f, "Prompt", [3], [null, null, title, "What? Part of a name or a type path (toolbox, /obj/item/weapon/bikehorn)", null]);
}

rt.type("/obj/screen/ghost/creative_spawn", "/obj/screen/ghost", { name: "Spawn", icon_state: "creative_spawn" });
rt.def("/obj/screen/ghost/creative_spawn/proc/Click", function* Click(f: Frame) {
	const holder = yield* adminOf(f);
	if (!holder) return f.dot;
	const what = yield* askWhat(f, "Spawn");
	if (what) yield* holder.spawn_atom(what);
	return f.dot;
}, true);

rt.type("/obj/screen/ghost/creative_rings", "/obj/screen/ghost", { name: "Spawn Rings", icon_state: "creative_rings" });
rt.def("/obj/screen/ghost/creative_rings/proc/Click", function* Click(f: Frame) {
	const holder = yield* adminOf(f);
	if (!holder) return f.dot;
	const what = yield* askWhat(f, "Spawn Rings");
	if (what) yield* holder.spawn_grid(what);
	return f.dot;
}, true);

rt.type("/obj/screen/ghost/creative_bomb", "/obj/screen/ghost", { name: "Drop DynEx Bomb", icon_state: "creative_bomb" });
rt.def("/obj/screen/ghost/creative_bomb/proc/Click", function* Click(f: Frame) {
	if (!(yield* adminOf(f))) return f.dot;
	yield* f.usr.client.drop_dynex_bomb();
	return f.dot;
}, true);

// Only the floor (creative-mode-2.md step 3): CentCom (z1) stays loaded, because tg's code counts z-levels and keeps the backup
// shuttle, admin rooms and antag spawns there, but Creative's lists leave it out. True when A isn't on the creative floor (z2).
// On a station map only CentCom is left out: the station, mining and the space levels all count.
rt.def("/proc/creative_off_floor", function creative_off_floor(f: Frame, A: Value) {
	const t: Value = rt.getStep(f, A, 0);
	if (!t) return 1;
	return (is_creative_floor() ? t.z != 2 : t.z == 1) ? 1 : 0;
});

// At round start: CentCom's own mobs (the wizard den's pets, Cayenne, the ERT closet's Medibots) are deleted,
// so no mob list (the ghost's Jump to Mob and Orbit, the admin's Jump to Mob) can take you there.
rt.def("/proc/creative_clear_off_floor", function* creative_clear_off_floor(f: Frame) {
	let M: Value = null;
	for (M of each(GLOB.mob_list, T("/mob/living"))) {
		if (!M.ckey && creative_off_floor(M)) yield* qdel(M);
	}
	return f.dot;
}, true);

// The ghost's Teleport on Creative: straight back to the middle of the floor, no area list (the way back from anywhere).
// On a station map tg's own area list stays (0 here), so the station's rooms can be reached.
rt.def("/mob/dead/observer/proc/creative_teleport", function* creative_teleport(f: Frame) {
	if (!is_creative_floor()) return 0;
	const spots: Value = GLOB.SSjob.latejoin_trackers;
	const t: Value = spots && rt.len(f, spots) ? rt.index(spots, 1) : null;
	if (!t) return 0;
	rt.setSv(f, "loc", t);
	yield* this.update_parallax_contents();
	return 1;
}, true);

// Mob fight mode (creative-mode-2.md step 4). The ghost's fight button cycles the mode; hostile mobs spawned after that (hostile.ts Initialize
// calls creative_fight_setup) get a faction and attack_same that make them fight as set. Mobs already spawned keep theirs.
// creative_fight_mode: 1 = attack everything (own kind too), 2 = attack all but own kind (the start, nearest to tg), 3 = never attack. Unset counts as 2.
const FIGHT_MODES = ["attack everything", "attack all but own kind", "never attack"];
const FIGHT_ICONS = ["creative_fight_own", "creative_fight_all", "creative_fight_off"];
function fightMode() {
	const m = rt.gl("creative_fight_mode");
	return typeof m === "number" && m >= 1 && m <= 3 ? m : 2;
}

// Own kind = same type. Mode 2 gives each kind its own faction with attack_same 0 (only other factions). Modes 1 and 3 give every mob a
// faction of its own: attack_same 0 (mode 1) makes everyone else a target, attack_same 2 (mode 3, only the same faction) leaves nobody. robust_searching makes CanAttack read attack_same.
rt.def("/proc/creative_fight_setup", function creative_fight_setup(f: Frame, M: Value) {
	const mode = fightMode();
	const id = mode !== 2 ? fmt("＃", [M]) : fmt("＀", [M.type]);
	M.faction = list(fmt("creative ＀", [id]));
	M.robust_searching = 1;
	M.attack_same = mode === 3 ? 2 : 0;
	M.smart_ai = 1;
	return 0;
});

// Smarter mobs (creative-mode-2.md step 12), for Creative's hostile mobs only (smart_ai, set above). Two cheap wins:
// a new target is the nearest one, the most hurt on a tie (tg picked at random; hostile.ts PickTarget), and a
// mob at a quarter health or less keeps away from its target (hostile.ts MoveToTarget): it still bites when cornered, ranged mobs still fire.
// Big mobs (750 health or more: the bosses) never run. Targets are living mobs, mechs and objects, so ismob = living here. Scenario `creative-smartmob`.
rt.def("/proc/creative_pick_target", function creative_pick_target(f: Frame, M: Value, Targets: Value) {
	let A: Value = null;
	let best: Value = null;
	let bestDist = 0;
	let bestLeft = 0;
	for (A of each(Targets)) {
		const dist = get_dist(M.targets_from, A);
		const left = ismob(A) && A.maxHealth > 0 ? A.health / A.maxHealth : 1;
		if (best === null || dist < bestDist || dist === bestDist && left < bestLeft) {
			best = A;
			bestDist = dist;
			bestLeft = left;
		}
	}
	return best;
});
rt.def("/proc/creative_flees", function creative_flees(f: Frame, M: Value) {
	return M.maxHealth > 0 && M.maxHealth < 750 && M.health <= M.maxHealth / 4 ? 1 : 0;
});

rt.type("/obj/screen/ghost/creative_fight", "/obj/screen/ghost", { name: "Mob fight mode", icon_state: "creative_fight_all" });
rt.def("/obj/screen/ghost/creative_fight/proc/look", function look(f: Frame) {
	this.icon_state = FIGHT_ICONS[fightMode() - 1];
	rt.setSv(f, "name", `Mob fight mode: ${FIGHT_MODES[fightMode() - 1]}`);
	return 0;
});
rt.def("/obj/screen/ghost/creative_fight/proc/Click", function* Click(f: Frame) {
	if (!(yield* adminOf(f))) return f.dot;
	rt.setGl("creative_fight_mode", fightMode() % 3 + 1);
	this.look();
	to_chat(f.usr, `<span class='notice'>Mob fight mode: new mobs ${FIGHT_MODES[fightMode() - 1]}.</span>`);
	return f.dot;
}, true);

// Pause / play, the whole world (creative-mode-2.md step 6). While paused the master controller skips the subsystems that make the world
// act (below: mobs' Life and AI, gas and fire, machines, processing objects, throws, drifting, shuttles, weather); the engine's walk() and
// walk_to() walkers hold too. Drawing, garbage, lighting, overlays, windows (tgui) and timers keep running, so spawning and building still work.
// Not frozen: timers (addtimer: a grenade's countdown keeps going), and procs already sleeping in a loop (an explosion in progress finishes).
const FROZEN = ["air", "acid", "disease", "events", "fire_burning", "machines", "mobs", "npcpool", "obj", "processing", "processing/fastprocess",
	"processing/fields", "processing/flightpacks", "spacedrift", "throwing", "shuttle", "sun", "weather", "orbit"];
let frozenTypes: Set<Value> | null = null;
rt.def("/proc/creative_frozen", function creative_frozen(f: Frame, SS: Value) {
	frozenTypes ??= new Set(FROZEN.map((n) => T(`/datum/controller/subsystem/${n}`)));
	return frozenTypes.has(SS.type) ? 1 : 0;
});

rt.def("/proc/creative_set_paused", function* creative_set_paused(f: Frame, on: Value) {
	let C: Value = null;
	on = on ? 1 : 0;
	if (on == (GLOB.creative_paused ? 1 : 0)) return 0;
	GLOB.creative_paused = on;
	rt.pauseWalkers(!!on);
	let label: Value = GLOB.creative_paused_label;
	if (!label) GLOB.creative_paused_label = label = yield* new_(T("/obj/screen/creative_paused"));
	for (C of each(GLOB.clients)) {
		if (on) C.screen += label;
		else C.screen -= label;
	}
	return 1;
}, true);

rt.type("/obj/screen/creative_paused", "/obj/screen", {
	name: "PAUSED",
	screen_loc: "NORTH-1:8,CENTER-2", // under the page's hover name at the very top
	maptext: "<div align='center'><span style='color:#ffffff; font-size:16px; text-shadow:0 0 2px #000'><b>PAUSED</b></span></div>",
	maptext_width: 160,
	maptext_height: 32,
	mouse_opacity: 0,
	layer: 30,
});

rt.type("/obj/screen/ghost/creative_pause", "/obj/screen/ghost", { name: "Pause", icon_state: "creative_pause" });
rt.def("/obj/screen/ghost/creative_pause/proc/look", function look(f: Frame) {
	this.icon_state = GLOB.creative_paused ? "creative_play" : "creative_pause";
	rt.setSv(f, "name", GLOB.creative_paused ? "Play (the world is paused)" : "Pause the whole world");
	return 0;
});
rt.def("/obj/screen/ghost/creative_pause/proc/Click", function* Click(f: Frame) {
	if (!(yield* adminOf(f))) return f.dot;
	yield* creative_set_paused(!GLOB.creative_paused);
	this.look();
	return f.dot;
}, true);

// Clear the world (creative-menu.md step 3): the right column's second button, after a confirm box. On the floor (z2) every object
// (not the landmarks: the observer start lives there) and every mob without a player goes, and every turf but the floor and its
// indestructible rim becomes the floor again. Anything a player's mob is inside, and anything the mob carries, stays.
// On a station map only the mobs without a player go, off CentCom (the station's own things stay). Scenario `creative-clear`.
const FLOOR = "/turf/open/indestructible/creative", RIM = "/turf/closed/indestructible", TURF = "/turf", OBJ = "/obj", LANDMARK = "/obj/effect/landmark", LIVING = "/mob/living";
rt.def("/proc/creative_clear_world", function* creative_clear_world(f: Frame) {
	let M: Value = null;
	let A: Value = null;
	let t: Value = null;
	for (M of each(GLOB.creative_movers)) {
		yield* M.let_go();
	}
	if (!is_creative_floor()) {
		for (M of each(GLOB.mob_list, T(LIVING))) {
			if (!M.ckey && !creative_off_floor(M)) yield* qdel(M);
		}
		return 1;
	}
	const keep: Set<Value> = new Set();
	for (M of each(GLOB.mob_list)) {
		if (!M.ckey) continue;
		for (A = M.loc; A && !isturf(A); A = A.loc) keep.add(A);
	}
	// The floor's one area (creative-map.ts) holds every turf of z2, the rim's too.
	for (t of each(get_area(rt.locate(1, 1, 2)).contents, T(TURF))) {
		if (t.type != T(FLOOR) && t.type != T(RIM)) t = yield* t.ChangeTurf(T(FLOOR));
		for (A of each(t.contents, T(LANDMARK))) {
			keep.add(A);
		}
		for (A of each(t.contents, T(OBJ))) {
			if (!keep.has(A) && !A.gc_destroyed) yield* qdel(A);
		}
		for (A of each(t.contents, T(LIVING))) {
			if (!keep.has(A) && !A.ckey && !A.gc_destroyed) yield* qdel(A);
		}
	}
	return 1;
}, true);

rt.type("/obj/screen/ghost/creative_clear", "/obj/screen/ghost", { name: "Clear the world", icon_state: "creative_clear" });
rt.def("/obj/screen/ghost/creative_clear/proc/Click", function* Click(f: Frame) {
	if (!(yield* adminOf(f))) return f.dot;
	const what = is_creative_floor() ? "Clear the floor? Every mob, object and wall on it goes." : "Clear the mobs? Every mob without a player goes (the station stays).";
	if ((yield* alert(what, "Clear the world", "Clear", "Cancel")) != "Clear") return f.dot;
	yield* creative_clear_world();
	to_chat(f.usr, "<span class='notice'>The world is cleared.</span>");
	return f.dot;
}, true);
