// game-rules: fast tests of real game procs, no boot. Each loads the game once, makes bare objects (vars at their
// defaults, no New/Initialize: set what a rule reads by hand), calls one proc and checks what it returned or changed.
// Started 2026-12-05 (the audit's missing layer) with the most-changed game files: airlock, ticker, observer, vending, PDA.
// A new rule: one rule() line with the case's name; for a proc that needs world state, use a scenario instead.
// Needs build/game-types.js + translated-tg.js (npm test makes them when missing; after a game edit run tools/translate-tg.mjs).
import { loadGame } from "../src/tools/game-tree.js";
import { VM } from "../src/vm/interpreter.js";
import { DMList, DMObject } from "../src/vm/objects.js";
import type { DMAtom } from "../src/vm/world.js";
import type { Value } from "../src/vm/value.js";
import { override, P } from "../src/translate/runtime.js";

const { tree, install } = await loadGame();
const vm = new VM(tree);
install(vm);
const errors: string[] = [];
vm.onRuntimeError = (e) => errors.push(`${e.message} in ${e.proc}`);

const typeOf = (path: string) => {
	const t = tree.getType(path);
	if (!t) throw new Error(`no type ${path}`);
	return t;
};
/** A bare object of `path` with `vars` set: no New(), no Initialize(). */
const bare = (path: string, vars: Record<string, Value> = {}): DMObject => {
	const o = vm.newBare(typeOf(path), [], null);
	for (const [k, v] of Object.entries(vars)) o.setVar(k, v);
	return o;
};
/** Calls `obj`'s proc `name` (its own or inherited) and returns what it returned. */
const call = (obj: DMObject, name: string, ...args: Value[]): Value => {
	const p = obj.type.procs.get(name);
	if (!p) throw new Error(`${obj.type.path} has no proc ${name}`);
	return vm.call(p, args, obj);
};
const setGlobal = (name: string, v: Value) => vm.setGlobal(tree.globalNames.indexOf(name), v);
const plain = (v: unknown): unknown => (v instanceof DMList ? v.items.map(plain) : v instanceof DMObject ? v.type.path : v);

let failures = 0;
const rule = (name: string, run: () => unknown, want: unknown) => {
	let got: unknown;
	try {
		got = plain(run());
	} catch (e) {
		got = `!crash: ${(e as Error).message}`;
	}
	const ok = JSON.stringify(got) === JSON.stringify(want) && errors.length === 0;
	if (!ok) {
		failures++;
		console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}${errors.length ? ` (runtime: ${errors.join("; ")})` : ""}`);
	}
	errors.length = 0;
};

// ---- airlock (game/code/game/machinery/doors/airlock.ts) ----
const door = (vars: Record<string, Value> = {}, cut: string[] = []) => {
	const d = bare("/obj/machinery/door/airlock", vars);
	d.setVar("wires", bare("/datum/wires/airlock", { holder: d, cut_wires: new DMList(cut) }));
	return d;
};
rule(
	"airlock: why it won't open",
	() =>
		[
			door(),
			door({ locked: 1 }),
			door({ welded: 1 }),
			door({ locked: 1, welded: 1 }),
			door({ secondsMainPowerLost: 5, secondsBackupPowerLost: 5 }),
			door({}, ["Open"]),
			door({ operating: 1, locked: 1 }),
		].map((d) => call(d, "open_failure_reason")),
	[null, "it's bolted!", "it's welded!", "it's bolted!", "no power!", "no power!", null],
);
rule(
	"airlock: power from main or backup, none when NOPOWER",
	() => [
		call(door(), "hasPower"),
		call(door({ secondsMainPowerLost: 5 }), "hasPower"),
		call(door({ secondsBackupPowerLost: 5 }), "hasPower"),
		call(door({ secondsMainPowerLost: 5, secondsBackupPowerLost: 5 }), "hasPower"),
		call(door({ stat: 2 }), "hasPower"),
	],
	[1, 1, 1, 0, 0],
);
rule(
	"airlock: AI control needs the AI wire setting and some power wire",
	() => [
		call(door(), "canAIControl"),
		call(door({ aiControlDisabled: 1 }), "canAIControl"),
		call(door({}, ["Main Power 1"]), "canAIControl"),
		call(door({}, ["Main Power 2", "Auxiliary Power 1"]), "canAIControl"),
	],
	[1, 0, 1, 0],
);
rule(
	"airlock: ID scan wire or AI setting turns off ID checks",
	() => [call(door(), "requiresID"), call(door({}, ["ID Scan"]), "requiresID"), call(door({ aiDisabledIdScanner: 1 }), "requiresID")],
	[1, 0, 0],
);
rule(
	"airlock: electrified while secondsElectrified is set",
	() => [call(door(), "isElectrified"), call(door({ secondsElectrified: 30 }), "isElectrified"), call(door({ secondsElectrified: -1 }), "isElectrified")],
	[0, 1, 1],
);

// ---- ticker (game/code/controllers/subsystem/ticker.ts) ----
rule(
	"ticker: round started from PLAYING on, in progress only while PLAYING",
	() => {
		const t = bare("/datum/controller/subsystem/ticker");
		return [0, 1, 2, 3, 4].map((s) => (t.setVar("current_state", s), [call(t, "HasRoundStarted"), call(t, "IsRoundInProgress")]));
	},
	[
		[0, 0],
		[0, 0],
		[0, 0],
		[1, 1],
		[1, 0],
	],
);
rule(
	"ticker: lobby countdown set, read, and delayed",
	() => {
		const t = bare("/datum/controller/subsystem/ticker", { timeLeft: null, start_at: 0 });
		setGlobal("SSticker", t);
		const now = vm.sched.time;
		call(t, "SetTimeLeft", 300);
		const a = [t.getVar("start_at") === now + 300, call(t, "GetTimeLeft")];
		t.setVar("timeLeft", 50);
		call(t, "SetTimeLeft", -1); // an admin's delay: timeLeft -1 holds the countdown
		return [...a, t.getVar("timeLeft"), call(t, "GetTimeLeft")];
	},
	[true, 300, -1, -1],
);

// ---- observer (game/code/modules/mob/dead/observer/observer.ts) ----
rule(
	"ghost: starts with no darkness; Toggle Darkness cycles 255, 192, 128, 0",
	() => {
		const g = bare("/mob/dead/observer", { ghostvision: 1 });
		const seen = [g.getVar("lighting_alpha")];
		for (let i = 0; i < 4; i++) {
			call(g, "toggle_darkness");
			seen.push(g.getVar("lighting_alpha"));
		}
		return [seen, g.getVar("see_invisible")];
	},
	[[0, 255, 192, 128, 0], 60],
);
rule(
	"ghost: brighten_color moves each channel 40% toward white",
	() => {
		const g = bare("/mob/dead/observer");
		return [call(g, "brighten_color", "000000"), call(g, "brighten_color", "f00"), call(g, "brighten_color", "ffffff"), call(g, "brighten_color", "abcd")];
	},
	["666666", "f66666", "ffffff", 0],
);
// The orbit radius tg works out: half the icon's width+height, less a quarter (32x32 icon: 32 - 8 = 24). The real orbit is
// swapped for one that notes the radius. Bug 2026-12-05: `r -= (r = A) / ...` read r as null first, so the radius was -8.
const radii: Value[] = [];
override(
	P("/atom/movable/proc/orbit"),
	function* (_f: unknown, _A: Value, radius: Value, _c: Value, _s: Value, _seg: Value, _pre: Value, _lock: Value) {
		radii.push(radius);
		return null;
	},
	true,
);
rule(
	"ghost: Orbit circles a 32x32 thing at radius 24",
	() => {
		radii.length = 0;
		call(bare("/mob/dead/observer"), "ManualFollow", bare("/obj/item/weapon/wrench"));
		return radii;
	},
	[24],
);
rule(
	"ghost: an orbiting ghost glides at the speed of what it orbits",
	() => {
		const g = bare("/mob/dead/observer", { glide_size: 32 }),
			h = bare("/mob/living/carbon/human", { glide_size: 10 });
		const o = bare("/datum/orbit", { orbiter: g, orbiting: h, lock: 1 });
		g.setVar("orbiting", o);
		call(o, "Check", bare("/obj/structure/table"));
		return g.getVar("glide_size");
	},
	10,
);

// ---- vending (game/code/game/machinery/vending.ts) ----
const stock = (pairs: [number, number][]) => new DMList(pairs.map(([amount, max_amount]) => bare("/datum/data/vending_product", { amount, max_amount })));
const refill = (charges: number) => bare("/obj/item/weapon/vending_refill", { charges: new DMList([charges, 0, 0]) });
const amounts = (l: DMList) => l.items.map((r) => (r as DMObject).getVar("amount"));
rule(
	"vending: a big enough refill fills every slot to max",
	() => {
		const v = bare("/obj/machinery/vending"),
			s = stock([
				[0, 5],
				[3, 5],
				[5, 5],
			]),
			r = refill(30);
		return [call(v, "refill_inventory", r, s), amounts(s), (r.getVar("charges") as DMList).items[0]];
	},
	[7, [5, 5, 5], 23],
);
rule(
	"vending: a small refill gives each empty slot one, then shares the rest",
	() => {
		const v = bare("/obj/machinery/vending"),
			s = stock([
				[0, 10],
				[0, 10],
				[8, 10],
			]),
			r = refill(6);
		return [call(v, "refill_inventory", r, s), amounts(s), (r.getVar("charges") as DMList).items[0]];
	},
	[6, [3, 3, 8], 0],
);
rule(
	"vending: empty slots come first, so one big slot can't take a small refill",
	() => {
		const v = bare("/obj/machinery/vending"),
			s = stock([
				[0, 20],
				[0, 2],
				[0, 2],
			]),
			r = refill(3);
		return [call(v, "refill_inventory", r, s), amounts(s)];
	},
	[3, [1, 1, 1]],
);

// ---- PDA (game/code/game/objects/items/devices/PDA/PDA.ts) ----
rule(
	"PDA: label from owner and job",
	() => {
		const p = bare("/obj/item/device/pda", { owner: "Ann Smith", ownjob: "Botanist" });
		call(p, "update_label");
		return p.getVar("name");
	},
	"PDA-Ann Smith (Botanist)",
);

// ---- Creative's pause (game/code/modules/creative/creative.ts): a walk()ing mob held by the pause must not make the
// worker's tick loop see a tick due in the past (it then ran the world fast, then froze it ~30 s: F9 2026-12-07T12-30-08).
rule(
	"Creative pause: a held walker is never due in the past, paused or just after play",
	() => {
		const m = bare("/mob/living/simple_animal/hostile/carp") as DMAtom;
		vm.startWalker(m, 1, () => {});
		for (let i = 0; i < 3; i++) vm.runTick();
		vm.walkersPaused = true;
		for (let i = 0; i < 20; i++) vm.runTick();
		const paused = vm.nextDue();
		vm.walkersPaused = false;
		const played = vm.nextDue();
		vm.stopWalker(m);
		const t = vm.sched.tick;
		return [paused === null || paused > t, played !== null && played > t];
	},
	[true, true],
);

// ---- throwing (game/code/controllers/subsystem/throwing.ts) ----
// tg's own bug: a thing deleted mid-flight (a dying cockroach) has no turf, so finalize hit "the ground" with
// throw_impact(null): "Cannot execute null.hitby()" (boot n24full24, 2026-11-11). It ends the throw quietly now.
rule(
	"throw: a thrown thing deleted mid-flight lands quietly",
	() => {
		setGlobal("SSthrowing", bare("/datum/controller/subsystem/throwing", { processing: new DMList([]) }));
		const thing = bare("/mob/living/simple_animal/cockroach", { throwing: 1 });
		call(bare("/datum/thrownthing", { thrownthing: thing, init_dir: 1 }), "finalize");
		return thing.getVar("throwing");
	},
	null,
);

// ---- cargo (game/code/modules/cargo/order.ts) ----
// tg's own: the request console's "Reason:" went into the requisition paper unescaped, and a paper shows as a popup
// page that runs scripts, so a typed <script> could press the reader's own links (judge round's player-HTML suspect).
rule(
	"cargo: a typed order reason is shown as text on the requisition paper",
	() => {
		setGlobal("SSatoms", bare("/datum/controller/subsystem/atoms"));
		setGlobal("station_name", "Test Station");
		const order = bare("/datum/supply_order", {
			id: 1,
			orderer: "Bob",
			orderer_rank: "Assistant",
			reason: "<script>x()</script>",
			pack: bare("/datum/supply_pack", { name: "Crate", access: 0 }),
		});
		const paper = call(order, "generateRequisition", null) as DMObject;
		return /Comment: &lt;script&gt;x\(\)&lt;\/script&gt;<br\/>/.test(String(paper.getVar("info")));
	},
	true,
);

// ---- tg's own, small (judge round) ----
// A mech's radio sent the mech's own (empty) text var, not what its pilot said.
// Stands in for a proc whose real work a rule doesn't need: `fn` gets the proc's args (without the frame) and its return is the proc's.
const stub = (path: string, fn: (a: Value[]) => Value) => {
	const proc = P(path);
	const sized = <F extends object>(g: F, n: number) => Object.defineProperty(g, "length", { value: n + 1 });
	for (const n of [proc.argNames.length, 0])
		for (const gen of [true, false]) {
			const g = gen
				? function* (_f: unknown, ...a: Value[]) {
						return fn(a);
					}
				: function (_f: unknown, ...a: Value[]) {
						return fn(a);
					};
			try {
				override(proc, sized(g, n) as never, gen);
				return;
			} catch {
				/* another shape */
			}
		}
	throw new Error(`stub: can't override ${path}`);
};
const radioSaid: Value[] = [];
stub("/obj/item/device/radio/proc/talk_into", (a) => (radioSaid.push(a[1]), null));
rule(
	"mech: the radio sends what the pilot said",
	() => {
		const pilot = bare("/mob/living/carbon/human");
		const mech = bare("/obj/mecha/working/ripley", { occupant: pilot, radio: bare("/obj/item/device/radio", { broadcasting: 1 }) });
		call(mech, "Hear", 'Pilot says, "hello"', pilot, null, "hello", null, new DMList([]), null);
		return radioSaid;
	},
	["hello"],
);
// Flight pack crashes: the victim's density (not the pack's) softens the knockback, and the wearer bounces off the way it flew.
const fpCalls: Value[] = [];
for (const p of [
	"/obj/item/device/flightpack/proc/crash_damage",
	"/obj/item/device/flightpack/proc/losecontrol",
	"/atom/proc/visible_message",
	"/obj/proc/take_damage",
])
	stub(p, () => null);
stub("/obj/item/device/flightpack/proc/airlock_hit", () => 1);
stub("/obj/item/device/flightpack/proc/userknockback", (a) => (fpCalls.push(a[3]), null));
stub("/atom/movable/proc/throw_at", (a) => (fpCalls.push(a[1]), null));
const pack = (vars: Record<string, Value> = {}) =>
	bare("/obj/item/device/flightpack", {
		flight: 1,
		processing_mode: 1,
		momentum_speed: 3,
		momentum_speed_y: 3,
		part_manip: bare("/obj/item/weapon/stock_parts/manipulator", { rating: 1 }),
		part_bin: bare("/obj/item/weapon/stock_parts/matter_bin", { rating: 1 }),
		...vars,
	});
rule(
	"flight pack: crashing north through an airlock knocks the wearer back from the north, not the pack's own facing",
	() => {
		fpCalls.length = 0;
		call(pack({ wearer: bare("/mob/living/carbon/human") }), "flight_impact", bare("/obj/machinery/door/airlock"), 1);
		return fpCalls;
	},
	[1],
);
rule(
	"flight pack: a dense crate flies 8 tiles at full speed (power 3, parts 1), not 16",
	() => {
		fpCalls.length = 0;
		call(pack(), "victimknockback", bare("/obj/structure/closet/crate", { density: 1, anchored: 0 }), 3, 1);
		return fpCalls;
	},
	[8],
);
// A broken vending machine dumps its stock 5 at a time; a count that isn't a multiple of 5 went below zero (seen after a repair).
rule(
	"vending: breaking dumps stock down to 0, not below",
	() => {
		setGlobal("SSatoms", bare("/datum/controller/subsystem/atoms"));
		const rec = bare("/datum/data/vending_product", { amount: 7, product_path: typeOf("/obj/item/weapon/reagent_containers/food/drinks/soda_cans/cola") });
		call(bare("/obj/machinery/vending/cola", { product_records: new DMList([rec]) }), "obj_break");
		return rec.getVar("amount");
	},
	0,
);

// Vending products are named from their paths now (tg made each item just to read its name): same names, no items made.
rule(
	"vending: a cola machine's products keep their item names",
	() => {
		const t = typeOf("/obj/machinery/vending/cola");
		const v = vm.newBare(t, [], null);
		if (t.initProc) vm.call(t.initProc, [], v);
		v.setVar("product_records", new DMList([]));
		call(v, "build_inventory", v.getVar("products"));
		return (v.getVar("product_records") as DMList).items.slice(0, 3).map((r) => (r as DMObject).getVar("product_name"));
	},
	["Space Cola", "Space Mountain Wind", "Dr. Gibb"],
);

console.log(failures ? `game rules: ${failures} FAILED` : "game rules ok");
process.exitCode = failures ? 1 : 0;
