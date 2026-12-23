// The VM: objects, lists, field access, the GC, natives, and the thread driver that steps translated generator procs
// (src/translate/runtime.ts). the bytecode interpreter that started this file is gone; every proc is translated
// TypeScript (game/), a native, or has no body. A sleeping thread is its frames left in place on a Thread.
// Split out by job: frame.ts (Frame, enumerators), operators.ts (arithmetic), format-string.ts (text macros),
// runtime-errors.ts (the /exception and runtime log).

import type { IconImage, IconRecipe } from "../dmi/icon-ops.js";
import type { DmiState } from "../dmi/dmi.js";
import { stress } from "./stress-log.js";
import { installSavefile } from "./savefile.js";
import { orderedVarNames } from "./varnames.js";
import { LOOK_VARS, normColor, normLookVar } from "./look.js";
import { Clients } from "./clients.js";
import { Appearances, DMAppearance, OverlayList } from "./appearances.js";
import { DMProc, DMType, ListLiteral, NOT_PLAIN, ObjectTree } from "./objtree.js";
import type { JsonValue } from "./json.js";
import { ArgsType } from "./args-type.js";
import { DMList, DMObject, VarsList, live, ScreenList, releaseRefs, ROOT_SHAPE, taggedDatums, FieldIC } from "./objects.js";
import { decRef, GCFlag, GCNode, heap, incRef, pin } from "./gc.js";
import { Collector } from "./collector.js";
import { initAtomNow, loadCompiledMaps } from "./map-load.js";
import { animate, type AnimEvent } from "./animate.js";
import { installNatives } from "./natives.js";
import { installWorldNatives } from "./natives-world.js";
import { installIoNatives, WorldLogOut } from "./natives-io.js";
import { installTextNatives } from "./natives-text.js";
import { installMiscNatives } from "./natives-misc.js";
import { Random } from "./random.js";
import { forgetRef, fromRef } from "./refs.js";
import { Vfs } from "../vfs/vfs.js";
import {
	EndProc,
	Frame,
	GenRequest,
	ListEnumerator,
	MOVE_HOOKS,
	genFramePool,
	srcDeleted,
	type NativeProc,
	type PromptReq,
	type RuntimeErrorRecord,
} from "./frame.js";
import { RuntimeErrors } from "./runtime-errors.js";
import { ProcAttr } from "./json.js";
import { Scheduler, Thread, realTime, timeOfDay } from "./scheduler.js";
import { diffHook } from "./clockhook.js";
import { DMAtom, GameMap, Kind, isAtom } from "./world.js";
import { asDMError, DMRuntimeError, NotImplementedError, describe, stringify, type Value } from "./value.js";

/** `verbs += x` puts a verb at the front and ignores one already there (measured: tests/dm/verbs.dm). */
export class VerbList extends DMList {
	override add(v: Value): void {
		for (const x of v instanceof DMList ? v.items.slice() : [v]) {
			const p = live(x);
			if (p instanceof DMProc && !this.items.includes(p)) this.insert(0, [p]);
		}
	}
}

/** The name BYOND gives an atom type with none of its own: the last path part, "_" as spaces. */
function implicitName(t: DMType): string {
	return t.path.slice(t.path.lastIndexOf("/") + 1).replace(/_/g, " ");
}

const SPECIAL_LISTS = new Set(["overlays", "underlays", "verbs", "screen", "images"]);
/** var names getField/setField always handle in full (atom built-ins, appearance and list vars; see
 * getFieldFull/setFieldFull). Any other declared var of a type with no `special` hooks is a plain read/write. */
const NOT_PLAIN_READ: ReadonlySet<string> = new Set([
	...SPECIAL_LISTS,
	"loc",
	"contents",
	"x",
	"y",
	"z",
	"type",
	"parent_type",
	"appearance",
	"vars",
	"transform",
]);
const NOT_PLAIN_WRITE: ReadonlySet<string> = new Set([...NOT_PLAIN_READ, ...LOOK_VARS, "dir", "key", "ckey"]);

export class VM {
	readonly globals: Value[];
	/** The shared VarShape tree's root, here only so a world snapshot loads its shapes into the same tree. */
	readonly rootShape = ROOT_SHAPE;
	readonly natives = new Map<string, NativeProc>();
	readonly runtimeErrors: RuntimeErrorRecord[] = [];
	/** Called for each runtime error as it happens (default: print like BYOND's log). */
	onRuntimeError: (e: RuntimeErrorRecord) => void = (e) => {
		console.error(`runtime error: ${e.message}\nproc name: ${e.proc} (${e.source})`);
	};

	readonly datumType: DMType;
	readonly listType: DMType;
	readonly atomType: DMType | null;
	readonly sched = new Scheduler();
	/** The `world` object (null if the program has no /world type). */
	readonly world: DMObject | null;
	/** turn(matrix, angle), set by natives-misc: undefined when the value isn't a matrix. */
	matrixTurn: (m: Value, angle: number) => DMObject | undefined = () => undefined;
	/** Set by the sleep native: the thread running it must suspend for this many deciseconds. */
	yieldDelay: number | null = null;
	/** set with yieldDelay = Infinity by an input()/alert() that waits for the page: the thread parks instead of sleeping. */
	yieldPrompt: PromptReq | null = null;
	readonly map: GameMap;
	/** `appearance` snapshots and overlay entries (vm/appearances.ts). */
	readonly appearances: Appearances;
	/** Connected players and everything sent to them (vm/clients.ts). */
	readonly clients: Clients;
	/** Active walk()/walk_to() walkers, in the order they were started. */
	readonly walkers = new Map<DMAtom, { next: number; period: number; step: (ref: DMAtom) => void }>();
	private readonly kinds = new Map<DMType, Kind | 0>();
	private readonly kindRoots: [DMType | undefined, Kind][];
	/** Set while /world/Error runs: an error inside it is logged normally instead of recursing. */
	private inWorldError = false;
	/** The uncaught error /world/Error was called for; the built-in world/Error (`..()`) logs it. */
	pendingErrorLog: (() => void) | null = null;
	/** Files the world reads and writes (file2text, text2file, `file << x`...). Empty until the host mounts one. */
	vfs = new Vfs({ generatedAt: "", files: {}, dirs: [""] });
	/** Writes every savefile with unwritten changes to the VFS (installSavefile replaces this). The
	 * worker calls it before exporting the VFS overlay. */
	flushSavefiles: () => void = () => {};
	/** Where `world.log << x` goes while world.log is null (BYOND: DreamDaemon's output). One call per line. */
	worldLog: (text: string) => void = (text) => console.log(text);
	/** Where the VM's own warnings go ([vm-gc] use after free, [vm-dump]); a host can send them elsewhere. */
	warnLog: (text: string) => void = (text) => console.error(text);
	/** What reading `world.log` gives while it is null, so `world.log << x` reaches worldLog. */
	readonly worldLogOut = new WorldLogOut();
	/** The seedable generator behind rand/prob/pick (see random.ts). */
	readonly rng = new Random();
	/**
	 * Boot/discovery mode: a NotImplementedError aborts only the current proc (logged like a runtime
	 * error with a "not implemented:" message and recorded in notImplemented) instead of stopping the VM.
	 */
	lenient = false;
	readonly notImplemented: RuntimeErrorRecord[] = [];
	/** Reads and writes of a deleted object's vars (each the runtime error null gives): since detranslate step 6b only a proc's
	 * own locals, args, `.` and usr can still hold one. Never seen in testing; boot logs and the end summary show any, `type.var`. */
	deletedUses = 0;
	readonly deletedUseNames = new Set<string>();
	private deletedUse(o: DMObject, what: string): void {
		this.deletedUses++;
		this.deletedUseNames.add(`${o.type.path}.${what}`);
	}

	constructor(readonly tree: ObjectTree) {
		heap.zct = []; // one VM at a time: a previous VM's objects are its own business
		this.globals = tree.globalInitial.map((v) => (v instanceof ListLiteral ? this.materialize(v) : v));
		for (const v of this.globals) incRef(v);
		this.datumType = tree.getType("/datum")!;
		this.listType = tree.getType("/list")!;
		this.atomType = tree.getType("/atom") ?? null;
		this.kindRoots = [
			[tree.getType("/area"), Kind.Area],
			[tree.getType("/turf"), Kind.Turf],
			[tree.getType("/obj"), Kind.Obj],
			[tree.getType("/mob"), Kind.Mob],
			[tree.getType("/atom/movable"), Kind.Movable],
			[tree.getType("/atom"), Kind.Atom],
		];
		this.map = new GameMap({
			allocAtom: (t) => this.allocObject(t) as DMAtom,
			initAtom: (a, args) => this.initAtomNow(a, args),
			delAtom: (a) => {
				const del = a.type.procs.get("Del");
				if (del && !del.isNative) this.call(del, [], a);
			},
			worldTurfType: () => this.worldTypeVar("turf"),
			worldAreaType: () => this.worldTypeVar("area"),
		});
		const worldType = tree.getType("/world");
		this.world = worldType ? this.allocObject(worldType) : null;
		// Measured: a movable type declared with `dir = 0` reads (and initial()s) as SOUTH (2).
		const movable = tree.getType("/atom/movable");
		if (movable)
			tree.addVarFixup((t) => {
				if (t.vars.get("dir") === 0 && t.isSubtypeOf(movable)) t.vars.set("dir", 2);
			});
		// 511 has these on every atom/movable (DMStandard lacks them, or puts step_x/step_y on /atom with a null default).
		const atom = tree.getType("/atom");
		if (atom) {
			tree.addVarFixup((t) => {
				if (!t.isSubtypeOf(atom)) return;
				if (!t.vars.has("visibility")) t.vars.set("visibility", 1);
				if (!t.vars.has("override")) t.vars.set("override", 0);
				if (movable && t.isSubtypeOf(movable)) {
					if (!t.vars.has("pixel_step_size")) t.vars.set("pixel_step_size", 0);
					if (t.vars.get("step_x") === null) t.vars.set("step_x", 0);
					if (t.vars.get("step_y") === null) t.vars.set("step_y", 0);
				}
			});
		}
		this.appearances = new Appearances(this);
		if (this.world) {
			// Measured (511): world.view is compile-time only. A square, odd "WxW" text size reads back as
			// the number (W-1)/2 ("15x15" is 7, "1x1" is 0); any other "WxH" stays text.
			const v = this.world.getVar("view");
			const m = typeof v === "string" ? /^(\d+)x(\d+)$/.exec(v) : null;
			if (m && m[1] === m[2] && Number(m[1]) % 2 === 1) this.world.setVar("view", (Number(m[1]) - 1) / 2);
		}
		installNatives(this);
		installWorldNatives(this);
		installIoNatives(this);
		installTextNatives(this);
		installMiscNatives(this);
		installSavefile(this);
		this.clients = new Clients(this);
	}

	/** Makes a proc DMStandard gives a DM body run the TS native registered for its path instead. */
	overrideWithNative(path: string): void {
		const m = /^\/proc\/(.+)$/.exec(path);
		const p = m ? this.tree.globalProcs.get(m[1]) : undefined;
		if (p && this.natives.has(path)) p.isNative = true;
	}

	private readonly ownGlobals = new Map<DMType, string[]>();
	/** A type's global/static var names, minus the root-level globals every type inherits. */
	ownGlobalNames(t: DMType): string[] {
		let l = this.ownGlobals.get(t);
		if (!l) {
			const root = this.tree.root.globalVars;
			l = [...t.globalVars.keys()].filter((k) => t === this.tree.root || !root.has(k));
			this.ownGlobals.set(t, l);
		}
		return l;
	}

	/** The names `vars` lists for a type: BYOND's order and set for the atom/image/matrix types, else all vars then the type's statics/globals. */
	/** A fresh identity /matrix (a null `transform` reads as one, a new one each time). */
	identityMatrix(): Value {
		const m = this.tree.getType("/matrix");
		return m ? this.allocObject(m) : null;
	}

	private varNames(t: DMType): string[] | null {
		const own = this.ownGlobalNames(t);
		return orderedVarNames(t, own) ?? (own.length ? [...t.vars.keys(), ...own] : null);
	}

	private specialListTypes = new Map<DMType, boolean>();
	/** Atoms, images and clients always have overlays/underlays/verbs (and client screen/images) lists. */
	private hasSpecialLists(t: DMType): boolean {
		let b = this.specialListTypes.get(t);
		if (b === undefined) {
			b =
				this.atomKind(t) !== 0 ||
				["/image", "/client"].some((p) => {
					const pt = this.tree.getType(p);
					return pt !== undefined && t.isSubtypeOf(pt);
				});
			this.specialListTypes.set(t, b);
		}
		return b;
	}

	/**
	 * BYOND never lets these be null: reading one gives a list (verbs starts with the type's verbs).
	 * Unverified: what `overlays = null` does (here the next read makes a fresh empty list).
	 */
	/**
	 * A type's initial `verbs`: parents' verbs then its own (DMCompiler's Verbs holds proc names), then
	 * reversed: BYOND keeps the newest at the front (measured: tests/dm/verbs.dm). Each verb is the
	 * definition on the type that declared it, so a parent's and an override's both show.
	 * Runs once per verbs-list first read (a few dozen times per boot), not per tick.
	 */
	private typeVerbs(t: DMType): DMProc[] {
		const out: DMProc[] = [];
		for (let c: DMType | null = t; c; c = c.parent) {
			const own: DMProc[] = [];
			for (const name of (c.json.Verbs ?? []) as unknown as string[]) {
				for (const ids of c.json.Procs ?? []) {
					const p = this.tree.procs[ids[0]];
					if (p.name === name) own.push(p);
				}
			}
			own.sort((a, b) => (a.attributes & ProcAttr.IsOverride) - (b.attributes & ProcAttr.IsOverride)); // overrides go last
			out.push(...own.reverse());
		}
		return out;
	}

	private makeSpecialList(o: DMObject, name: string): DMList {
		const l =
			name === "verbs"
				? new VerbList()
				: name === "screen" && o.type.path.startsWith("/client")
					? new ScreenList()
					: (name === "overlays" || name === "underlays") && this.appearances.ownsOverlayLists(o)
						? new OverlayList(o)
						: new DMList();
		if (name === "verbs") for (const v of this.typeVerbs(o.type)) l.push(v);
		o.setVar(name, l);
		return l;
	}

	/** Which kind of atom a type makes (0 for non-atoms). */
	atomKind(type: DMType): Kind | 0 {
		let k = this.kinds.get(type);
		if (k === undefined) {
			k = 0;
			for (const [root, kind] of this.kindRoots) {
				if (root && type.isSubtypeOf(root)) {
					k = kind;
					break;
				}
			}
			this.kinds.set(type, k);
		}
		return k;
	}

	private worldTypeVar(name: string): DMType | null {
		if (!this.world) return null;
		const v = this.world.getVar(name);
		return v instanceof DMType ? v : null;
	}

	/** Compile-time maps read from another file instead, by path (creative mode: creative-map.ts); null = as listed. */
	compiledMapSwaps: Record<string, string> | null = null;

	/** How long compiledMaps() took to read the .dmm files (for the boot log); -1 when they came from the JSON. */
	mapReadMs = -1;

	/** Builds the compile-time maps before world/New() (map-load.ts). */
	loadCompiledMaps(): void {
		loadCompiledMaps(this);
	}

	/** Runs an atom's (init) proc and New(args) to completion (map-load.ts). */
	initAtomNow(a: DMAtom, args: Value[], overrides?: Record<string, unknown>): void {
		initAtomNow(this, a, args, overrides);
	}

	/** Runs the compiler-generated global initialiser (var/global x = expr). */
	runGlobalInit(): void {
		const p = this.tree.globalInitProc;
		if (!p) return;
		this.tree.globalInitSetup?.(this, p); // TS (game/_globals.ts), not bytecode
		this.call(p, []);
	}

	/**
	 * Boots the world as BYOND does: the global initialiser, then the compile-time maps, then
	 * `world/New()` (src = world). Returns world/New's thread (it may sleep; drive the clock with
	 * runTick/runRealtime), or null if the program has no world/New of its own.
	 */
	boot(): Thread | null {
		this.runGlobalInit();
		this.loadCompiledMaps();
		const wn = this.world?.type.procs.get("New");
		if (!wn || wn.isNative) return null;
		return this.start(wn, [], this.world);
	}

	callGlobal(name: string, args: Value[] = []): Value {
		const p = this.tree.globalProcs.get(name);
		if (!p) throw new Error(`no global proc named ${name}`);
		return this.call(p, args);
	}

	/**
	 * Runs a proc on a fresh thread until it finishes or sleeps, and returns its result. If it sleeps,
	 * the caller gets the proc's current `.` (like a `set waitfor = 0` call) and the thread carries on
	 * in later ticks.
	 */
	call(proc: DMProc, args: Value[], src: Value = null, usr: Value = null): Value {
		const thread = this.start(proc, args, src, usr);
		return thread.done ? thread.result : thread.frames[0].dot;
	}

	/** Starts `proc` on a new thread and runs it until it finishes or first sleeps. */
	start(proc: DMProc, args: Value[], src: Value = null, usr: Value = null): Thread {
		const thread = new Thread();
		const r = this.enter(thread, proc, args, src, usr);
		this.yieldPrompt = null;
		this.yieldDelay = null; // a native sleep() called straight from the host doesn't sleep anything
		if (r !== undefined) {
			thread.result = r;
			thread.done = true;
			return thread;
		}
		this.run(thread);
		return thread;
	}

	/**
	 * Runs a global proc and keeps ticking (fast, skipping idle time) until its thread finishes.
	 * Other threads due meanwhile run too, as they would in BYOND. Used by the tests.
	 */
	callAndWait(name: string, args: Value[] = [], maxTicks = 100000): Value {
		const p = this.tree.globalProcs.get(name);
		if (!p) throw new Error(`no global proc named ${name}`);
		const thread = this.start(p, args);
		const limit = this.sched.tick + maxTicks;
		while (!thread.done) {
			this.finishTick();
			if (thread.done) break;
			const due = this.nextDue();
			if (due === null) throw new Error(`${name}() is asleep and nothing will wake it`);
			if (due > limit) throw new Error(`${name}() did not finish within ${maxTicks} ticks`);
			this.sched.skipTicks(due - this.sched.tick - 1);
			this.runTick();
		}
		return thread.result;
	}

	// ---- the tick loop ------------------------------------------------------------------------
	//
	// The host drives time. Code the host calls between ticks (world/New, and later client input)
	// runs in the current tick. runTick() first finishes the current tick (threads that host code
	// queued with sleep(0)/spawn(0)), then advances world.time by tick_lag and runs every thread due
	// in the new tick, including ones that sleep(0) or spawn(0) during it. So after runTick(),
	// world.time is the time of the tick that just ran.
	//
	// Headless fast mode (callAndWait) skips ticks where nothing is due. Real-time mode
	// (runRealtime) calls runTick() every tick_lag * 100 ms. There's no sleep_offline: time always
	// advances, with or without clients.

	// ---- walk() and friends ------------------------------------------------------------------------
	//
	// Measured (test_w_walk*): the first step comes one Lag after the call, then one every Lag (a Lag
	// of 0 is every tick). Walkers step at the start of a tick, before sleeping procs wake, in the
	// order the walks were started (a walker started earlier steps first even when a sleeper was
	// queued before it). A new walk on the same Ref replaces the old one.

	/** Starts (or replaces) the walker for `ref`; `step` makes one step. */
	startWalker(ref: DMAtom, lag: number, step: (ref: DMAtom) => void): void {
		const period = this.sched.ticksFor(Math.max(lag, this.sched.tickLag));
		this.walkers.delete(ref);
		this.walkers.set(ref, { next: this.sched.tick + period, period, step });
	}

	stopWalker(ref: DMAtom): void {
		this.walkers.delete(ref);
	}

	/** Creative's pause (game/code/modules/creative/creative.ts): walkers hold their steps while true. */
	get walkersPaused(): boolean {
		return this.walkersHeld;
	}
	set walkersPaused(on: boolean) {
		this.walkersHeld = on;
		if (!on) for (const w of this.walkers.values()) w.next = Math.max(w.next, this.sched.tick + 1); // steps missed while paused are dropped
	}
	private walkersHeld = false;

	private runWalkers(): void {
		if (this.walkersPaused) return;
		const tick = this.sched.tick;
		for (const [ref, w] of [...this.walkers]) {
			if (this.walkers.get(ref) !== w) continue;
			if (ref.deleted) {
				this.walkers.delete(ref);
				continue;
			}
			if (w.next > tick) continue;
			w.next = tick + w.period;
			w.step(ref);
		}
	}

	/** The next tick anything (a sleeping thread or a walker) is due in, or null. */
	nextDue(): number | null {
		let due = this.sched.nextDue();
		if (this.walkersPaused) return due; // held walkers would read as due in the past: the tick loop then ran the world fast, then froze it
		for (const w of this.walkers.values()) if (due === null || w.next < due) due = w.next;
		return due;
	}

	/** Runs every thread due in the current tick (or earlier), in order, without advancing the clock. */
	finishTick(): void {
		const sched = this.sched;
		for (let t = sched.takeDue(); t !== null; t = sched.takeDue()) this.run(t);
	}

	/** Finishes the current tick, advances the clock one tick, and runs the threads due in it. */
	runTick(): void {
		this.finishTick();
		if (diffHook.gcTickOnly) {
			diffHook.atTick = true;
			this.gcSafePoint();
			diffHook.atTick = false;
		} // diff mode
		else this.gcSafePoint();
		this.sched.advance();
		if (this.walkers.size) this.runWalkers();
		this.finishTick();
	}

	/**
	 * Real-time mode: runs one tick every tick_lag * 100 ms of wall-clock time until the returned
	 * stop() is called. Late ticks run back to back to catch up (up to 10 at once).
	 */
	runRealtime(): () => void {
		let stopped = false;
		let next = Date.now() + this.sched.tickLag * 100;
		const loop = () => {
			if (stopped) return;
			let n = 0;
			while (Date.now() >= next && n++ < 10) {
				this.runTick();
				next += this.sched.tickLag * 100;
			}
			if (n >= 10) next = Date.now();
			setTimeout(loop, Math.max(0, next - Date.now()));
		};
		loop();
		return () => {
			stopped = true;
		};
	}

	/** input()/alert() waiting for the page: the caller gets a null placeholder result and parks until `answerPrompt`. */
	park(req: PromptReq): void {
		this.yieldPrompt = req;
		this.yieldDelay = Infinity;
	}

	/** The page answered: the parked thread resumes with `value` as the result of its input()/alert(). */
	answerPrompt(req: PromptReq, value: Value): void {
		const t = req.thread;
		if (!t || !this.sched.parked.delete(t)) return;
		t.frames[t.frames.length - 1].resume = value;
		this.sched.schedule(t, 0);
	}

	/** `sleep(delay)`: called by the native. The thread suspends once the native returns. */
	requestSleep(delay: number): void {
		// Measured: sleep(-1) doesn't yield while the tick has time left. (BYOND backgrounds a
		// sleep(-1) when the tick is overrun; unverified, so here it never yields.)
		if (delay < 0) return;
		this.yieldDelay = delay;
	}

	/**
	 * Allocates the object for `new type(args)` and puts an atom in place; no procs run yet.
	 * Measured: a movable is already in its loc (args[1]) when New() runs, and no Enter/Entered are
	 * called. A turf needs a turf as its loc ("bad loc" otherwise) and re-types that turf in place.
	 */
	private makeObject(type: DMType, args: Value[]): DMObject {
		const kind = this.atomKind(type);
		if (kind === Kind.Turf) {
			const where = args.length > 0 ? args[0] : null;
			if (!(where instanceof DMAtom) || where.kind !== Kind.Turf || where.deleted) throw new DMRuntimeError("bad loc");
			const t = this.map.prepareTurf(type, where.x, where.y, where.z)!;
			this.resetVars(t);
			return t;
		}
		const obj = this.allocObject(type);
		if (kind && kind !== Kind.Area && args.length > 0 && isAtom(args[0])) this.map.setLoc(obj as DMAtom, args[0]);
		return obj;
	}

	private overrideCache = new Map<string, [string, JsonValue][]>();
	/** `new T{var = value}`: the compiler's JSON text ({"var": constant, ...}) set as the object's starting values, before New() and the (init) proc. */
	private applyVarOverrides(obj: DMObject, text: string): void {
		let list = this.overrideCache.get(text);
		if (list === undefined) {
			list = Object.entries(JSON.parse(text) as Record<string, JsonValue>);
			this.overrideCache.set(text, list);
		}
		for (const [k, jv] of list) {
			let v = this.tree.convertValue(jv);
			if (v instanceof ListLiteral) v = this.materialize(v);
			this.setField(obj, k, v);
		}
	}

	/** `new type(args...)` from TS: runs the (init) proc and New() to completion. */
	newObject(type: DMType, args: Value[] = [], usr: Value = null): DMObject {
		if (!type.isSubtypeOf(this.datumType) && !type.special) throw new NotImplementedError(`new ${type.path}`);
		const obj = this.makeObject(type, args);
		const thread = new Thread();
		const newProc = type.procs.get("New");
		if (newProc && !(newProc.isNative && newProc.path === "/datum/proc/New")) this.enter(thread, newProc, args, obj, usr);
		if (type.initProc) this.enter(thread, type.initProc, [], obj, usr);
		if (thread.frames.length) this.run(thread);
		return obj;
	}

	// ---- what the translated runtime calls for call(), new, initial(), locate() and throw ----

	/**
	 * Op.CallStatement's proc: `call(source, id)(args)` (source an object or list, `id` a proc name or a proc) or
	 * `call(source)(args)` (source a proc, id undefined). Its src is `source`, or the caller's src for a proc.
	 */
	callTarget(source: Value, id: Value | undefined): DMProc {
		if (source instanceof DMObject || source instanceof DMList) {
			if (typeof id === "string") return this.findMethod(source, id);
			if (id instanceof DMProc) {
				// BYOND looks the proc up by name on the object's own type, so overrides win
				// (and a proc path from an unrelated type, or a global proc, finds the object's
				// same-named proc or fails). Measured: test_call_path_* in tests/dm/objects.dm.
				const t = this.typeOf(source);
				const own = t === null ? undefined : t.procs.get(id.name);
				if (own === undefined) throw new DMRuntimeError(`undefined proc or verb ${t!.path}/${id.name.replace(/_/g, " ")}().`);
				return own;
			}
			throw new DMRuntimeError(`Invalid proc (${describe(id ?? null)} on ${describe(source)})`); // unverified
		}
		if (source instanceof DMProc) return source;
		if (source === null) throw new DMRuntimeError("Cannot execute null.()"); // unverified
		throw new NotImplementedError(`call() with source ${describe(source)}`);
	}

	/** `new` with `tv` a type or a type path: its type (BYOND's error for anything else). Op.CreateObject. */
	newType(tv: Value): DMType {
		let type: DMType | undefined;
		if (tv instanceof DMType) type = tv;
		else if (typeof tv === "string") type = this.tree.getType(tv);
		if (!type) throw new DMRuntimeError(`Cannot create objects of type ${describe(tv)}.`); // unverified wording
		return type;
	}
	/** `new T{...}(args)` for a type that isn't a list: the object, before its (init) proc and New() run. */
	newBare(type: DMType, args: Value[], overrides: Value): DMObject {
		if (overrides !== null && typeof overrides !== "string") throw new NotImplementedError("new T{var = value}");
		if (!type.isSubtypeOf(this.datumType) && !type.special) throw new NotImplementedError(`new ${type.path}`);
		const obj = this.makeObject(type, args);
		if (overrides !== null) this.applyVarOverrides(obj, overrides as string);
		return obj;
	}
	/** Whether objects of type t run a Del() of their own when freed (VM.delProcOf). */
	hasUserDel(t: DMType): boolean {
		return this.gc.delProcOf(t) !== null;
	}

	initialOf(ownerV: Value, key: Value): Value {
		const owner = live(ownerV);
		if (typeof key === "number") return this.getIndex(owner, key);
		if (typeof key !== "string") throw new DMRuntimeError(`Invalid var for initial() call: ${describe(key)}`);
		let t: DMType | null = null;
		if (owner instanceof VarsList) t = owner.obj.type;
		else if (owner instanceof DMObject) t = owner.type;
		else if (owner instanceof DMType) t = owner;
		if (t === null) return null;
		if (key === "type") return t;
		if (key === "parent_type") return t.parent;
		// Measured: initial() of a static/global var is its current value; of an atom type with no
		// name of its own, the name made from the type path; of transform, a fresh identity matrix.
		if (!t.vars.has(key)) {
			const g = t.globalVars.get(key);
			if (g !== undefined) return live(this.globals[g]);
		}
		const v = t.vars.get(key);
		if (v === null || v === undefined) {
			if (key === "name" && v === null && this.atomKind(t) !== 0) return implicitName(t);
			if (key === "transform" && v === null && t.vars.has(key)) return this.identityMatrix();
		}
		// Measured: initial() of animate_movement and override reads null, even where the type sets them.
		if ((key === "override" || key === "animate_movement") && t.vars.has(key) && t.isSubtypeOf(this.tree.getType("/atom")!)) return null;
		return v === undefined ? null : v instanceof ListLiteral ? this.materialize(v) : v;
	}

	/** `locate(what) in container` (Op.Locate): a type, a \ref or tag text, or a value. */
	locateIn(what: Value, containerV: Value): Value {
		const container = live(containerV);
		if (typeof what === "string") {
			// locate("[0x...]") (a \ref) or locate("tag"). Unverified: whether the container
			// limits a ref lookup; tags are searched among atoms only.
			let found: Value = /^\[0x[0-9a-f]+\]$/.test(what) ? fromRef(what) : null;
			if (found !== null && heap.zct.length > 0) {
				// It may have lost its last reference since the last safe point.
				this.gcSafePoint(container);
				if (found.gcFlags & GCFlag.Collected) found = null;
			}
			if (found === null) found = this.locateTag(what);
			return found;
		}
		let items: Iterable<Value>;
		if (container instanceof DMList) items = container.items;
		else if (container !== null && container === this.world) {
			const kind = what instanceof DMType ? this.atomKind(what) : 0;
			if (kind !== Kind.Turf && kind !== Kind.Area) this.gcSafePoint();
			items = this.map.atomsOfKind(kind);
		} else if (container instanceof DMAtom && !container.deleted) items = this.map.contentsItems(container);
		else return null;
		if (what instanceof DMType) {
			for (const x of items) {
				const item = live(x);
				const t = item instanceof DMType ? item : this.typeOf(item);
				if (t !== null && t.isSubtypeOf(what)) return item;
			}
			return null;
		}
		if (container instanceof DMList) return container.contains(what) ? what : null;
		for (const x of items) if (x === what) return what;
		return null;
	}

	throwValue(vv: Value): never {
		const v = live(vv);
		let msg = "";
		if (v instanceof DMObject && v.hasVar("name")) {
			const name = v.getVar("name");
			if (typeof name === "string") msg = name;
		}
		throw DMRuntimeError.throwing(v, msg);
	}

	/**
	 * Pushes a frame for `proc` (a translated proc: a generator proc, or a plain one wrapped as one, runtime.ts entryPlain),
	 * or runs it at once and returns its value (a native; a proc with no body returns null).
	 * Arguments are padded with nulls to the declared count (so `args.len` is max(passed, declared)).
	 * Only the first frame of a thread gets a value back: a frame entered above another (VM.newObject's (init) above New())
	 * returns into nothing (VM.deliver).
	 */
	enter(thread: Thread, proc: DMProc, args: Value[], src: Value, usr: Value): Value | undefined {
		if (proc.isNative) {
			// Natives see exactly what was passed (not padded): Add() with no args must add nothing.
			const fn = this.natives.get(proc.path);
			if (!fn) throw new NotImplementedError(`native proc ${proc.path}()`);
			return fn(this, args, src, usr);
		}
		while (args.length < proc.argNames.length) args.push(null);
		const tr = proc.translated;
		if (tr === null) return null; // no body (every proc with one is translated): it returns its `.`
		const f = genFramePool.length !== 0 ? genFramePool.pop()!.reuse(proc, args, src, usr) : new Frame(proc, args, src, usr);
		f.gen = tr(f);
		// Measured (zhooksleep.dm, a DM test of the old project): the engine doesn't wait for the hooks it calls inside Move() to finish
		// sleeping (tg's doors sleep in Bump). Move() here is DM (DMStandard patch), so those calls detach like waitfor = 0.
		const caller = thread.frames[thread.frames.length - 1];
		if (caller && !caller.proc.superProc && caller.proc.name === "Move" && MOVE_HOOKS.has(proc.name)) f.waitfor = false;
		thread.frames.push(f);
		return undefined;
	}

	// ---- objects ------------------------------------------------------------------------------

	/** The type of an object or list, or null for anything else. */
	typeOf(v: Value): DMType | null {
		if (v instanceof DMObject) return v.type;
		if (v instanceof DMList) return this.listType;
		return null;
	}

	/** A fresh list from a list literal found in a var's initial value. */
	materialize(lit: ListLiteral): DMList {
		const out = new DMList();
		const json = lit.json as { values?: unknown[] };
		for (const e of json.values ?? []) {
			if (e !== null && typeof e === "object" && "key" in e && !("type" in e)) {
				const kv = e as { key: never; value: never };
				out.set(this.convertInitial(this.tree.convertValue(kv.key)), this.convertInitial(this.tree.convertValue(kv.value)));
			} else {
				out.push(this.convertInitial(this.tree.convertValue(e as never)));
			}
		}
		return out;
	}

	private convertInitial(v: Value): Value {
		return v instanceof ListLiteral ? this.materialize(v) : v;
	}

	/** Allocates an object with its default vars (list literals get their own copies). No procs run. */
	allocObject(type: DMType, pinned = false): DMObject {
		const kind = this.atomKind(type);
		const o = kind ? new DMAtom(type, kind) : new DMObject(type);
		// `pinned` is a connected client: never freed, and its Del() is never run by a free, so it must not turn on delWatch
		// (that makes every proc return scan its locals for Del candidates, ~2% of a game tick once anyone has joined)
		if (pinned || kind === Kind.Turf || kind === Kind.Area || type.path === "/world")
			pin(o); // never freed
		else if (!this.delWatch && this.gc.delProcOf(type) !== null) this.delWatch = true;
		this.resetVars(o);
		if (kind) this.map.addAtom(o as DMAtom);
		return o;
	}

	/**
	 * Gives an object its type's defaults: own copies of list vars and, for atoms with no name set, the
	 * name BYOND derives from the type path (measured: /obj/wt_thing is "wt thing").
	 */
	resetVars(o: DMObject): void {
		const look = o instanceof DMAtom || o.type.lookVars;
		for (const k of o.type.listLiteralVars) {
			const l = this.materialize(o.type.vars.get(k) as ListLiteral);
			o.setVar(k, look && k === "color" ? normColor(l) : l);
		}
		if (look) for (const [k, v] of this.lookDefaults(o.type)) o.setVar(k, v);
		if (o instanceof DMAtom && o.type.vars.get("name") === null) o.setVar("name", implicitName(o.type));
	}

	/** A type's look-var defaults that BYOND stores normalised in each instance (vm/look.ts). */
	private lookDefaults(t: DMType): [string, Value][] {
		if (t.lookFix === null) {
			t.lookFix = [];
			for (const k of LOOK_VARS) {
				const v = t.vars.get(k);
				// A null default is left alone: DMStandard's step_x/step_y are null on /atom. BYOND has them
				// only on /atom/movable, as 0; the constructor's var fixup sets that for movables.
				if (v === undefined || v === null || v instanceof ListLiteral) continue;
				const nv = normLookVar(k, v)!;
				if (nv !== v) t.lookFix.push([k, nv]);
			}
		}
		return t.lookFix;
	}

	/** `new /list(a, b, ...)`: no args is empty, one number is that many nulls, more nest (a lists of b). */
	newList(sizes: Value[]): DMList {
		const make = (d: number): DMList => {
			const n = d < sizes.length && typeof sizes[d] === "number" ? Math.max(0, Math.trunc(sizes[d] as number)) : 0;
			const l = new DMList(new Array(n).fill(null));
			if (d + 1 < sizes.length) for (let i = 0; i < n; i++) l.setItem(i, make(d + 1));
			return l;
		};
		return sizes.length === 0 ? new DMList() : make(0);
	}

	/** Whether some type has a non-null compile-time `tag` default (such objects aren't in taggedDatums). */
	private defaultTags: boolean | null = null;

	/**
	 * `locate("tag")`: the first atom (in world order) with that tag, else a datum with it. Every object
	 * whose tag was set at runtime is in taggedDatums, so that's searched instead of every atom (a
	 * failed `locate(ref)` for a freed object, as SSgarbage does all the time, would otherwise walk the
	 * whole world). Falls back to the full walk when several atoms match (to keep world order) or
	 * when some type has a default tag.
	 */
	private locateTag(what: string): DMObject | null {
		if (this.defaultTags === null) {
			this.defaultTags = false;
			for (const t of this.tree.types.values()) {
				const v = t.vars.get("tag");
				if (v !== undefined && v !== null) {
					this.defaultTags = true;
					break;
				}
			}
		}
		let atom: DMAtom | null = null,
			datum: DMObject | null = null,
			several = this.defaultTags;
		if (!several) {
			for (const d of taggedDatums) {
				if (d.deleted || d.getVar("tag") !== what) continue;
				if (d instanceof DMAtom) {
					if (atom !== null) {
						several = true;
						break;
					}
					atom = d;
				} else datum ??= d;
			}
		}
		if (several) {
			for (const a of this.map.atoms) if (!a.deleted && a.getVar("tag") === what) return a;
			for (const d of taggedDatums) if (!d.deleted && !(d instanceof DMAtom) && d.getVar("tag") === what) return d;
			return null;
		}
		return atom ?? datum;
	}

	/** VM_GC_CHECK=1: reports (once per type and var) a var access on an object the collector freed. */
	private readonly gcChecked = new Set<string>();
	private gcUseAfterFree(o: GCNode, what: string): void {
		const k = `${o instanceof DMObject ? o.type.path : "/list"} ${what}`;
		if (this.gcChecked.has(k)) return;
		this.gcChecked.add(k);
		const top = this.running[this.running.length - 1]?.frames;
		const where = top?.length ? top[top.length - 1].proc.path : "(host)";
		this.warnLog(`[vm-gc] use after free: ${k} in ${where}`);
	}

	/** Reads `owner.name`. a datum var with no special handling (most reads) takes a short path through
	 * the type's readCache; everything else goes to getFieldFull. */
	getField(owner: Value, name: string): Value {
		if (owner instanceof DMObject && owner.deleted === false && owner !== this.world && !heap.check) {
			const t = owner.type;
			if (t.special === null) {
				const d = this.plainDefault(t, name);
				if (d !== NOT_PLAIN) {
					const i = owner.shape.index.get(name);
					return live(i === undefined ? d : owner.vals![i]);
				}
				// The two most read built-ins (istype() and typecaches read `type`; movement reads `loc`).
				if (name === "type" && t.vars.has("type") && !(owner instanceof DMAppearance)) return t;
				if (name === "loc" && owner instanceof DMAtom) return owner.loc;
			}
		} else if (owner instanceof DMList && !heap.check) {
			return name === "len" ? owner.len : name === "type" ? this.listType : null;
		}
		return this.getFieldFull(owner, name);
	}

	/**
	 * the default of `name` if an instance of `t` (not the world, not deleted, `t.special` null) reads it
	 * as a plain var: what getFieldFull would return when the instance hasn't written it. NOT_PLAIN otherwise.
	 */
	plainDefault(t: DMType, name: string): Value | typeof NOT_PLAIN {
		const c = t.readCache ?? (t.readCache = new Map());
		let d = c.get(name);
		if (d === undefined) {
			d = t.vars.has(name) && !NOT_PLAIN_READ.has(name) ? (t.vars.get(name) ?? null) : NOT_PLAIN;
			c.set(name, d);
		}
		return d;
	}

	/** `o.name` through a site's inline cache (FieldIC); the same value as getField(o, ic.name). Kept small
	 * so V8 inlines it: hits only, the rest is readICMiss. */
	readIC(o: Value, ic: FieldIC): Value {
		if (o instanceof DMObject && ic.kind === 0 && o.deleted === false) {
			const s = o.shape,
				t = o.type;
			let v: Value;
			if (s === ic.s0 && t === ic.t0) v = ic.i0 < 0 ? ic.d0 : o.vals![ic.i0];
			else if (s === ic.s1 && t === ic.t1) v = ic.i1 < 0 ? ic.d1 : o.vals![ic.i1];
			else if (s === ic.s2 && t === ic.t2) v = ic.i2 < 0 ? ic.d2 : o.vals![ic.i2];
			else if (s === ic.s3 && t === ic.t3) v = ic.i3 < 0 ? ic.d3 : o.vals![ic.i3];
			else return this.readICMiss(o, ic);
			return v !== null && typeof v === "object" && (v as DMObject).deleted === true ? null : v; // live(v)
		}
		return this.readICMiss(o, ic);
	}

	private readICMiss(o: Value, ic: FieldIC): Value {
		if (o instanceof DMObject && o.deleted === false) {
			const s = o.shape,
				t = o.type;
			// Only what getField's own short path handles: the cache then holds what it would return.
			if (t.special === null && o !== this.world && !heap.check) {
				if (ic.kind === 1) {
					if (!(o instanceof DMAppearance)) return t;
				} else if (ic.kind === 2) {
					if (o instanceof DMAtom) return o.loc;
				} else if (ic.kind !== 0) {
					// an atom's x/y/z/contents, as getFieldFull reads them (these never take the plain path: NOT_PLAIN_READ)
					if (o instanceof DMAtom) {
						switch (ic.kind) {
							case 3:
								return o.kind === Kind.Turf ? o.x : this.map.coords(o)[0];
							case 4:
								return o.kind === Kind.Turf ? o.y : this.map.coords(o)[1];
							case 5:
								return o.kind === Kind.Turf ? o.z : this.map.coords(o)[2];
							default:
								return this.map.contentsList(o);
						}
					}
				} else {
					const d = this.plainDefault(t, ic.name);
					if (d !== NOT_PLAIN) {
						const i = s.index.get(ic.name) ?? -1;
						switch (ic.n) {
							case 0:
								ic.t0 = t;
								ic.s0 = s;
								ic.i0 = i;
								ic.d0 = d;
								ic.n = 1;
								break;
							case 1:
								ic.t1 = t;
								ic.s1 = s;
								ic.i1 = i;
								ic.d1 = d;
								ic.n = 2;
								break;
							case 2:
								ic.t2 = t;
								ic.s2 = s;
								ic.i2 = i;
								ic.d2 = d;
								ic.n = 3;
								break;
							default:
								ic.t3 = t;
								ic.s3 = s;
								ic.i3 = i;
								ic.d3 = d;
								ic.n = 0;
								break;
						}
						return live(i < 0 ? d : o.vals![i]);
					}
				}
			}
		}
		return this.getField(o, ic.name);
	}

	/** `o.name = v` through a site's inline cache; the same as setField(o, ic.name, v). */
	writeIC(o: Value, ic: FieldIC, v: Value): void {
		if (o instanceof DMObject && o.deleted === false) {
			const t = o.type;
			if (t === ic.w) return o.setVar(ic.name, v);
			if (t.special === null && o !== this.world && !heap.check && this.plainWrite(t, ic.name)) {
				ic.w = t;
				return o.setVar(ic.name, v);
			}
		}
		this.setField(o, ic.name, v);
	}

	/** whether an instance of `t` (not the world, not deleted, `t.special` null) writes `name` with setVar. */
	plainWrite(t: DMType, name: string): boolean {
		const c = t.writeCache ?? (t.writeCache = new Map());
		let plain = c.get(name);
		if (plain === undefined) {
			plain = t.vars.has(name) && !NOT_PLAIN_WRITE.has(name) && t !== this.appearances.type;
			c.set(name, plain);
		}
		return plain;
	}

	private getFieldFull(owner: Value, name: string): Value {
		if (heap.check && owner instanceof GCNode && owner.gcFlags & GCFlag.Collected) this.gcUseAfterFree(owner, `read .${name}`);
		if (owner === this.world && owner !== null) {
			const sched = this.sched;
			switch (name) {
				case "time":
					return sched.time;
				case "tick_lag":
					return sched.tickLag;
				case "fps":
					return sched.fps;
				case "tick_usage":
					return sched.tickUsage();
				case "cpu":
					return sched.lastTickUsage;
				case "timeofday":
					return timeOfDay();
				case "realtime":
					return realTime();
				case "maxx":
					return this.map.maxx;
				case "maxy":
					return this.map.maxy;
				case "maxz":
					return this.map.maxz;
				// Every atom in the world, a new list each read (tg reads it once: the MC stat tab's "Instances:" count).
				case "contents":
					return new DMList([...this.map.atoms]);
				case "log":
					return owner.getVar("log") ?? this.worldLogOut;
				case "params": {
					// Measured (tg's server tools bridge): a list, empty without command-line params.
					let p = owner.getVar("params");
					if (!(p instanceof DMList)) owner.setVar("params", (p = new DMList()));
					return p;
				}
			}
		}
		if (owner instanceof DMAtom && !owner.deleted) {
			switch (name) {
				case "loc":
					return owner.loc;
				case "contents":
					return this.map.contentsList(owner);
				case "x":
					return owner.kind === Kind.Turf ? owner.x : this.map.coords(owner)[0];
				case "y":
					return owner.kind === Kind.Turf ? owner.y : this.map.coords(owner)[1];
				case "z":
					return owner.kind === Kind.Turf ? owner.z : this.map.coords(owner)[2];
			}
		}
		if (owner instanceof DMObject) {
			if (owner.deleted) {
				this.deletedUse(owner, name);
				throw new DMRuntimeError(`Cannot read null.${name}`);
			}
			if (owner.type.special) {
				const r = owner.type.special.get(owner, name);
				if (r !== undefined) return r;
			}
			// An instance var wins over a global of the same name: tg's global `config` (declared at the
			// root, so every type inherits it) must not hide SSmapping's own `config` var.
			const g = owner.hasVar(name) ? undefined : owner.type.globalVars.get(name);
			if (g !== undefined) return live(this.globals[g]);
			if (owner.hasVar(name)) {
				switch (name) {
					case "type":
						return owner instanceof DMAppearance ? this.appearances.imageTypeOr(owner.type) : owner.type;
					case "parent_type":
						return owner.type.parent;
					case "appearance":
						return this.appearances.read(owner);
					case "overlays":
					case "underlays":
						// Measured: a snapshot has no readable overlays/underlays.
						if (owner instanceof DMAppearance) throw new DMRuntimeError(`undefined variable /var/${name}`);
						break;
					case "vars":
						return owner.varsViewWith(
							this.globals,
							this.varNames(owner.type),
							(n, v) => this.setField(owner, n, v),
							owner instanceof DMAtom || owner.type.lookVars ? () => this.identityMatrix() : null,
						);
				}
				const v = owner.getVar(name);
				if (v === null) {
					if (SPECIAL_LISTS.has(name) && this.hasSpecialLists(owner.type)) return this.makeSpecialList(owner, name);
					// Measured: a null transform reads as a new identity matrix (mutating it changes nothing).
					if (name === "transform" && (owner instanceof DMAtom || owner.type.lookVars) && !(owner instanceof DMAppearance))
						return this.identityMatrix();
				}
				return live(v);
			}
			throw new DMRuntimeError(`undefined variable ${owner.type.path}/var/${name}`);
		}
		if (owner instanceof DMList) {
			if (name === "len") return owner.len;
			if (name === "type") return this.listType;
			return null; // measured: any other var name on a list reads as null, without an error
		}
		if (owner === null) throw new DMRuntimeError(`Cannot read null.${name}`);
		if (owner instanceof DMType) {
			// `/type.var` (and initial()) reads the type's default. Unverified in 511.
			const v = owner.vars.get(name);
			return v === undefined ? null : v instanceof ListLiteral ? this.materialize(v) : v;
		}
		throw new DMRuntimeError(`Cannot read ${describe(owner)}.${name}`); // unverified wording
	}

	/** Writes `owner.name = v`. a datum var with no special handling takes a short path through the type's
	 * writeCache; everything else goes to setFieldFull. */
	setField(owner: Value, name: string, v: Value): void {
		if (
			owner instanceof DMObject &&
			owner.deleted === false &&
			owner !== this.world &&
			!heap.check &&
			owner.type.special === null &&
			this.plainWrite(owner.type, name)
		) {
			owner.setVar(name, v);
			return;
		}
		this.setFieldFull(owner, name, v);
	}

	private setFieldFull(owner: Value, name: string, v: Value): void {
		if (heap.check && owner instanceof GCNode && owner.gcFlags & GCFlag.Collected) this.gcUseAfterFree(owner, `write .${name}`);
		if (owner === this.world && owner !== null && this.setWorldVar(owner, name, v)) return;
		if (owner instanceof DMAtom && !owner.deleted && this.setAtomVar(owner, name, v)) return;
		if (owner instanceof DMObject && !owner.deleted) {
			if (owner.type === this.appearances.type) throw Appearances.readOnly(name);
			if (owner.type.special?.set(owner, name, v)) return;
			const g = owner.hasVar(name) ? undefined : owner.type.globalVars.get(name);
			if (g !== undefined) {
				this.setGlobal(g, v);
				return;
			}
			if (!owner.hasVar(name)) throw new DMRuntimeError(`undefined variable ${owner.type.path}/var/${name}`);
			if (name === "type" || name === "parent_type" || name === "vars") throw new DMRuntimeError(`Cannot modify ${owner.type.path}.${name}.`); // unverified
			switch (name) {
				case "appearance":
					this.appearances.write(owner, v);
					return;
				case "overlays":
				case "underlays":
					if (this.appearances.ownsOverlayLists(owner)) {
						owner.setVar(name, v === null ? null : this.appearances.newOverlayList(owner, v));
						return;
					}
					break;
				case "dir":
					this.appearances.noteDirWrite(owner, false);
					break;
				case "transform":
					// Measured: the atom keeps a copy of the matrix (later changes to the original don't show).
					if ((owner instanceof DMAtom || owner.type.lookVars) && v instanceof DMObject && v.type.path === "/matrix") {
						const m = this.allocObject(v.type);
						for (const k of ["a", "b", "c", "d", "e", "f"]) m.setVar(k, v.getVar(k));
						v = m;
					}
					break;
			}
			// step_x/step_y: only movables have them in BYOND (DMStandard puts them on /atom; a turf's are left plain).
			if ((owner instanceof DMAtom ? owner.isMovable || name[0] !== "s" : owner.type.lookVars) && LOOK_VARS.has(name)) v = normLookVar(name, v)!;
			owner.setVar(name, v);
			return;
		}
		if (owner instanceof DMList) {
			if (name === "len") {
				owner.setLen(typeof v === "number" ? v : 0);
				return;
			}
			throw new DMRuntimeError(`Cannot write to list.${name}.`); // measured
		}
		if (owner instanceof DMObject && owner.deleted) this.deletedUse(owner, `${name} =`);
		if (owner === null || owner instanceof DMObject) throw new DMRuntimeError(`Cannot modify null.${name}.`);
		throw new DMRuntimeError(`Cannot modify ${describe(owner)}.${name}.`); // unverified wording
	}

	/** setFieldFull for a var of the world object with its own effect (the clock, the log, the map size); false = an ordinary var. */
	private setWorldVar(owner: DMObject, name: string, v: Value): boolean {
		// Measured: world.fps = 20 makes tick_lag 0.5, and tick_lag = 1 makes fps 10.
		// Unverified: values <= 0, and writes to the read-only clock vars.
		switch (name) {
			case "tick_lag":
				if (typeof v === "number" && v > 0) this.sched.tickLag = v;
				return true;
			case "fps":
				if (typeof v === "number" && v > 0) this.sched.tickLag = 10 / v;
				return true;
			case "time":
			case "tick_usage":
			case "cpu":
			case "timeofday":
			case "realtime":
				return true;
			case "log":
				owner.setVar("log", v === this.worldLogOut ? null : v);
				return true;
			// Measured: growing adds world.turf cells in world.area; shrinking drops cells.
			case "maxx":
				this.map.resize(typeof v === "number" ? v : 0, this.map.maxy, this.map.maxz);
				return true;
			case "maxy":
				this.map.resize(this.map.maxx, typeof v === "number" ? v : 0, this.map.maxz);
				return true;
			case "maxz":
				this.map.resize(this.map.maxx, this.map.maxy, typeof v === "number" ? v : 0);
				return true;
		}
		return false;
	}

	/** setFieldFull for an atom var with its own effect (moving it, its key, dir, contents); false = go on as for any object. */
	private setAtomVar(owner: DMAtom, name: string, v: Value): boolean {
		switch (name) {
			case "loc":
				// Measured: a direct loc write calls no Enter/Exit/Entered/Exited. Turfs and areas
				// can't be moved this way (unverified: ignored).
				if (owner.isMovable) this.map.setLoc(owner, isAtom(v) ? v : null);
				return true;
			case "x":
			case "y":
			case "z": {
				// Measured: on a movable, moves it to the turf at the new coordinates (a 0 coordinate
				// counts as 1: an off-map obj with x set to 4 lands on (4,1,1)). Turfs: ignored.
				// Measured (q6-area): on an area it's a runtime error.
				if (owner.kind === Kind.Area) throw new DMRuntimeError(`Cannot write to atom.${name}.`);
				if (!owner.isMovable || typeof v !== "number") return true;
				const [cx, cy, cz] = this.map.coords(owner);
				const nx = name === "x" ? v : cx,
					ny = name === "y" ? v : cy,
					nz = name === "z" ? v : cz;
				const t = this.map.turfAt(nx || 1, ny || 1, nz || 1);
				if (t) this.map.setLoc(owner, t);
				return true;
			}
			case "key":
			case "ckey":
				// Setting a mob's key moves the client with that key to it (vm/clients.ts).
				if (owner.kind === Kind.Mob && this.clients.setMobKey(owner, name, v)) return true;
				break;
			case "dir": {
				// Measured: non-numbers are ignored, fractions truncate, above 255 clamps to 255. On objs
				// and mobs 0 and below are ignored; turfs and areas accept 0 (negatives: unverified).
				if (typeof v !== "number") return true;
				const d = Math.min(255, Math.trunc(v));
				if (owner.isMovable ? d <= 0 : d < 0) return true;
				const same = owner.getVar("dir") === d;
				owner.setVar("dir", d);
				this.appearances.noteDirWrite(owner, same && owner.isMovable); // turfs: unverified
				return true;
			}
			case "contents": {
				// Measured: the old contents leave (loc null) and the list's items move in, in order,
				// with no Enter/Exit calls. null just empties it. The first item that isn't a movable
				// atom stops it with "cannot append to list" (items before it have moved in).
				// Areas (measured): turfs dropped this way are left with no area (loc null); turfs in
				// the list move in. Unverified for areas: movables, and the non-atom error.
				if (v !== null && !(v instanceof DMList)) throw new NotImplementedError(`contents = ${describe(v)}`);
				const items = v === null ? [] : v.items.slice();
				const area = owner.kind === Kind.Area;
				if (area) for (const t of [...owner.areaTurfSet!]) this.map.clearArea(t);
				for (const a of owner.contents.slice()) this.map.setLoc(a, null);
				for (const x of items) {
					const a = live(x);
					if (area && a instanceof DMAtom && a.kind === Kind.Turf) this.map.setArea(a, owner);
					else if (a instanceof DMAtom && a.isMovable) this.map.setLoc(a, owner);
					else throw new DMRuntimeError("cannot append to list");
				}
				return true;
			}
		}
		return false;
	}

	getIndex(indexing: Value, index: Value): Value {
		if (indexing instanceof DMList) return indexing.get(index);
		if (indexing === null) throw new DMRuntimeError("cannot read from list");
		if (indexing instanceof DMObject) {
			if (indexing.type.special) return indexing.type.special.index(indexing, index);
			throw new NotImplementedError(`indexing ${indexing.type.path}`);
		}
		throw new DMRuntimeError("cannot read from list"); // unverified for non-null non-lists
	}

	setIndex(indexing: Value, index: Value, v: Value): void {
		if (indexing instanceof DMList) return indexing.set(index, v);
		if (indexing instanceof DMObject) {
			if (indexing.type.special) return indexing.type.special.setIndex(indexing, index, v);
			throw new NotImplementedError(`indexing ${indexing.type.path}`);
		}
		// Measured for a null list; other non-lists unverified.
		throw new DMRuntimeError("cannot write to indexed value in this type of list");
	}

	/** Finds `name` on an object or list for a method call, with BYOND's error wording. */
	findMethod(obj: Value, name: string): DMProc {
		const t = this.typeOf(obj);
		if (t === null) {
			if (obj === null) throw new DMRuntimeError(`Cannot execute null.${name}().`);
			throw new DMRuntimeError(`Cannot execute ${describe(obj)}.${name}().`); // unverified wording
		}
		const p = t.procs.get(name);
		if (!p) throw new DMRuntimeError(`undefined proc or verb ${t.path}/${name}().`);
		return p;
	}

	/**
	 * Runs `thread` until it finishes or sleeps. When a proc sleeps, the frames from the innermost
	 * `set waitfor = 0` frame up move to a new sleeping thread and that frame's caller carries on with
	 * its current `.` (OpenDream's DreamThread.HandleDefer). With no such frame the whole thread sleeps.
	 */
	run(thread: Thread): void {
		this.running.push(thread);
		if (stress.on) stress.runs++;
		try {
			this.runThread(thread);
		} finally {
			this.running.pop();
		}
	}

	/** Stop hook for tools: called about every 4096 generator steps (resumes of a sleeping/yielding frame) from inside any tick, so a long tick can still be stopped. It may throw to abort the run. */
	onStopCheck: (() => void) | null = null;
	private stopCountdown = 4096;

	private runThread(thread: Thread): void {
		const frames = thread.frames;
		while (frames.length > 0) {
			if (--this.stopCountdown <= 0) {
				this.stopCountdown = 4096;
				if (this.onStopCheck) this.onStopCheck();
			}
			const top = frames[frames.length - 1];
			if (srcDeleted(top) && !(top.pendingError instanceof EndProc)) {
				// Woke up (or started) with its src deleted: the proc ends, returning `.` (see deliver).
				if (this.endTop(thread)) continue;
			}
			try {
				if (top.gen !== null) this.stepGen(thread, top);
				else this.finishStandIn(thread, top);
			} catch (e) {
				this.caught(thread, e);
				continue;
			}
			if (this.yieldDelay !== null) {
				const delay = this.yieldDelay;
				this.yieldDelay = null;
				if (!this.suspend(thread, delay)) return;
			}
		}
		thread.done = true;
	}

	/** An error out of a step of `thread`'s top frame: handled (the loop goes on), or thrown on (not a DM error; a stand-in's rethrow). */
	private caught(thread: Thread, e: unknown): void {
		e = asDMError(e); // a JS error from game code is a DM one
		const frames = thread.frames;
		if (e instanceof NotImplementedError && this.lenient && frames.length > 0) {
			this.yieldDelay = null;
			this.reportError(e.message, frames, this.notImplemented, e);
			this.endTop(thread);
			return;
		}
		if (!(e instanceof DMRuntimeError)) throw e;
		this.yieldDelay = null;
		this.handleError(thread, e);
	}

	/**
	 * runtime.ts callGenFromPlain: a temporary thread [stand-in, callee...] whose top frame's generator was stepped once
	 * by the runtime itself (not by stepGen) and asked to suspend (`req`), or threw `err` (req null). Carries on exactly as
	 * runThread would have after that step of stepGen: suspends (or handles the error), then runs the thread as usual.
	 */
	resumeTemp(thread: Thread, req: GenRequest | null, err: unknown): void {
		this.running.push(thread);
		try {
			let ok = false;
			try {
				if (req === null) throw err;
				thread.frames[thread.frames.length - 1].resume = req.value;
				ok = true;
			} catch (e) {
				this.caught(thread, e);
			}
			if (ok && this.yieldDelay !== null) {
				const delay = this.yieldDelay;
				this.yieldDelay = null;
				if (!this.suspend(thread, delay)) return;
			}
			this.runThread(thread);
		} finally {
			this.running.pop();
		}
	}

	/**
	 * runtime.ts callGenFromPlain: the callee on top of a temporary thread [stand-in, callee] returned `value` in its first
	 * step: what finishFrame (callee), deliver and the stand-in's Return + finishFrame would have done. The thread is left
	 * empty and done; returns its result (null if the callee's src was deleted: the stand-in shares it, see deliver).
	 */
	tempReturned(thread: Thread, value: Value): Value {
		const frames = thread.frames;
		const f = frames.pop()!;
		const standIn = frames[0];
		thread.done = true;
		if (srcDeleted(standIn)) {
			frames.pop();
			if (this.delWatch && this.gc.holdsDelCandidate(f)) this.gcSafePoint(thread.rootsKnown ? value : undefined);
			return (thread.result = standIn.dot);
		}
		if (this.delWatch && this.gc.holdsDelCandidate(f)) this.gcSafePoint(undefined);
		frames.pop();
		standIn.dot = value;
		if (this.delWatch && this.gc.holdsDelCandidate(standIn)) this.gcSafePoint(thread.rootsKnown ? value : undefined);
		return (thread.result = value);
	}

	/**
	 * runs a translated generator proc until it finishes or suspends (it yields only to suspend, GenRequest).
	 * The value it resumes with waits on its top frame's stack (the frame that asked: an inline callee shares the
	 * generator, runtime.ts callGen); runThread then suspends the thread (VM.yieldDelay).
	 */
	private stepGen(thread: Thread, f: Frame): void {
		let r: IteratorResult<GenRequest, Value>;
		const err = f.pendingError;
		if (err !== null) {
			f.pendingError = null;
			r = f.gen!.throw(err);
		} else {
			const v = f.resume;
			f.resume = undefined;
			r = f.gen!.next(v === undefined ? null : v);
		}
		if (r.done) {
			this.finishFrame(thread, r.value);
			return;
		}
		thread.frames[thread.frames.length - 1].resume = r.value.value;
	}

	/**
	 * a stand-in (runtime.ts tempThread) on top of its temporary thread: its callee has finished (or gone to a thread of
	 * its own) and left what it returned in `resume`. The stand-in returns that: the thread's result.
	 */
	private finishStandIn(thread: Thread, f: Frame): void {
		const v = f.resume === undefined ? null : f.resume;
		f.resume = undefined;
		f.dot = v;
		this.finishFrame(thread, v);
	}

	/**
	 * runtime.ts: a `set waitfor = 0` proc (or a hook the built-in Move() called), frame `f` on `thread`, run in place
	 * by its translated caller, asked to suspend: `f` and the frames above it move to a new thread that suspends as the
	 * whole thread would have (sleep, or parked for input()), resuming with `value`. Its caller carries on with its `.`:
	 * what suspend() does for the innermost frame with waitfor = 0 (OpenDream's DreamThread.HandleDefer).
	 */
	detach(thread: Thread, f: Frame, value: Value): void {
		const frames = thread.frames;
		const k = frames.lastIndexOf(f);
		if (k < 0) throw new Error(`detach: ${f.proc.path} isn't on the running thread`);
		const sleeper = new Thread();
		for (const fr of frames.splice(k)) sleeper.frames.push(fr);
		sleeper.frames[sleeper.frames.length - 1].resume = value;
		const delay = this.yieldDelay ?? 0;
		this.yieldDelay = null;
		this.enqueue(sleeper, delay);
	}

	private enqueue(t: Thread, delay: number): void {
		const p = this.yieldPrompt;
		if (p) {
			this.yieldPrompt = null;
			p.thread = t;
			this.sched.parked.add(t);
		} else this.sched.schedule(t, delay);
	}

	/** Puts (part of) a thread to sleep. Returns true if the thread itself can carry on. */
	private suspend(thread: Thread, delay: number): boolean {
		const frames = thread.frames;
		let k = frames.length - 1;
		while (k >= 0 && frames[k].waitfor) k--;
		if (k < 0) {
			this.enqueue(thread, delay);
			return false;
		}
		const sleeper = new Thread();
		for (const f of frames.splice(k)) sleeper.frames.push(f);
		this.enqueue(sleeper, delay);
		const split = sleeper.frames[0];
		this.deliver(thread, split, split.dot);
		if (frames.length === 0) {
			thread.done = true;
			return false;
		}
		return true;
	}

	/**
	 * A runtime error or `throw`: the innermost open `try` in this thread catches it (the frames
	 * above it are dropped). Otherwise BYOND logs it and aborts only the current proc, which returns
	 * its `.` to the caller. (Measured: an uncaught `throw x` logs x.name if x is an object with a
	 * text name, else an empty message.)
	 */
	/** translate/runtime.ts: the whole call stack when nested threads run translated code (their
	 * callers sit on other threads and on extraFrames); used for error reports. */
	stackOf: (() => Frame[]) | null = null;
	reportFrames(frames: Frame[]): Frame[] {
		return this.stackOf !== null && this.running.length > 1 ? this.stackOf() : frames;
	}

	private handleError(thread: Thread, e: DMRuntimeError): void {
		const frames = thread.frames;
		let i = frames.length - 1;
		while (i >= 0 && frames[i].tries === 0) i--;
		if (i >= 0) {
			const value = e.isThrow ? e.thrown : this.makeException(e.message, (e.frames as Frame[] | undefined) ?? this.reportFrames(frames), e);
			frames.length = i + 1;
			const f = frames[i];
			f.tries--;
			if (f.gen !== null) {
				// the translated proc's own JS catch takes it.
				e.caught = value;
				f.pendingError = e;
				f.resume = undefined;
				return;
			}
			// A stand-in (runtime.ts tempThread): its plain caller's translated try takes it, as a fresh `throw value`
			// out of this run (the stand-in rethrows; that catch then closes its own try: tryCaught, e.caught unset).
			this.throwValue(value);
		}
		const f = frames[frames.length - 1];
		if (f.rethrow) throw e;
		this.logUncaught(e, (e.frames as Frame[] | undefined) ?? this.reportFrames(frames));
		this.endTop(thread);
	}

	/**
	 * ends the top frame, returning its `.`. A translated proc called inline by another (runtime.ts callGen:
	 * same generator as the frame below it) can't just be popped: its caller's JS is waiting on it, so it gets an
	 * EndProc thrown into it at its next step instead. Returns true if the frame is gone already.
	 */
	private endTop(thread: Thread): boolean {
		const frames = thread.frames;
		const f = frames[frames.length - 1];
		if (f.gen !== null && frames.length >= 2 && frames[frames.length - 2].gen === f.gen) {
			this.endInline(f);
			return false;
		}
		this.finishFrame(thread, f.dot);
		return true;
	}

	private endInline(f: Frame): void {
		f.pendingError = new EndProc(f);
		f.resume = undefined;
	}

	/** An error nothing caught: world.Error(E) if the game defines one, else the runtime log. */
	logUncaught(e: DMRuntimeError, frames: Frame[]): void {
		const worldError = this.world ? this.world.type.procs.get("Error") : undefined;
		if (worldError && !worldError.isNative && !this.inWorldError) {
			// Measured: an uncaught error calls world.Error(E) (E is the /exception, or the thrown value
			// itself), then the proc aborts as usual. The built-in world/Error that `..()` reaches logs
			// the error (not when its message is empty); an error inside world/Error is logged the
			// default way and doesn't recurse.
			const value = e.isThrow ? e.thrown : this.makeException(e.message, frames, e);
			const snapshot = frames.slice();
			const message = e.message;
			const prevLog = this.pendingErrorLog;
			this.pendingErrorLog = () => {
				if (message !== "") this.reportError(message, snapshot, undefined, e);
			};
			this.inWorldError = true;
			try {
				this.call(worldError, [value], this.world);
			} finally {
				this.inWorldError = false;
				this.pendingErrorLog = prevLog;
			}
		} else {
			this.reportError(e.message, frames, undefined, e);
		}
	}

	/** The /exception a `catch` gets for a runtime error (runtime-errors.ts). */
	makeException(message: string, frames: Frame[], err?: unknown): Value {
		return this.errors.makeException(message, frames, err);
	}
	/** Logs a runtime error (runtime-errors.ts). */
	reportError(message: string, frames: Frame[], alsoInto?: RuntimeErrorRecord[], err?: unknown): void {
		this.errors.reportError(message, frames, alsoInto, err);
	}
	private readonly errors = new RuntimeErrors(this);

	/** Set when the program was compiled with DEBUG: exceptions get file/line and a full call stack. */
	debugInfo = false;
	/** Host hook: an icon file's frame size (see tools/dmi-size.ts). Unset: every icon is 32x32. */
	iconSize: ((path: string) => [number, number] | null) | null = null;
	/** Host hook: a whole icon file's pixels, for GetPixel on runtime icons (dmi-node.ts iconLoader). */
	loadIcon: ((path: string) => IconImage | null) | null = null;
	/** Host hook: an icon file's states (names, dirs, frames), for icon_states() (dmi-node.ts iconStatesReader). Unset: none. */
	iconStates: ((path: string) => readonly Omit<DmiState, "cells">[] | null) | null = null;
	/** Icons made at run time by fcopy_rsc(/icon): the Resource path it returned -> the icon's recipe.
	 *  Drawing tools turn these into real .dmi files (client-dump.ts). */
	readonly runtimeIcons = new Map<string, IconRecipe>();
	/** natives-misc's /icon recipes and savefile.ts's unwritten handles, reachable for vm/snapshot.ts. */
	iconRecipes: WeakMap<DMObject, IconRecipe> | null = null;
	savefileDirty: Set<unknown> | null = null;
	/** set by the built-in world.Reboot() (tg's `..()` in /world/Reboot). In BYOND the world shuts down there and
	 *  starts again from world/New; here the host sees this after the tick and starts the next world (boot-worker.ts). */
	rebootRequested: { reason: string; time: number } | null = null;

	/**
	 * hook from src/translate/runtime.ts: where error `err` happened in translated proc frame `f` (game/ file:line from
	 * the JS stack), or null if the stack doesn't show it.
	 */
	translatedSource: ((f: Frame, err: unknown) => string | null) | null = null;

	/** `del`: marks the object deleted. An atom also leaves the map, and its contents are deleted (measured). */
	markDeleted(o: DMObject): void {
		if (this.clients.list.includes(o)) this.clients.disconnect(o); // del(client) is tg's kick: the server closes that connection
		if (o instanceof DMAtom) this.map.destroy(o);
		o.deleted = true;
		o.type.special?.free?.(o);
		// Measured: what it referred to is freed now if nothing else refers to it.
		releaseRefs(o);
		forgetRef(o);
	}

	setGlobal(i: number, v: Value): void {
		const old = this.globals[i];
		this.globals[i] = v;
		incRef(v);
		decRef(old);
	}

	// ---- garbage collection (see gc.ts) -------------------------------------------------------

	/** Threads currently executing (a native can start a nested one: newObject, call). */
	readonly running: Thread[] = [];
	readonly gc: Collector = new Collector(this);
	/** Collector stats for the boot log. */
	readonly gcStats = this.gc.stats;
	/** Set once an object with a user-defined Del() exists (see Collector.holdsDelCandidate). */
	delWatch = false;
	/** Frames of translated plain procs, GC roots (Collector.extraFrames). */
	readonly extraFrames: Frame[] = this.gc.extraFrames;

	/** A safe point (Collector.safePoint): frees what nothing refers to any more. */
	gcSafePoint(extra?: Value): void {
		this.gc.safePoint(extra);
	}

	gcVerify(): string[] {
		return this.gc.verify();
	}

	/** Pops the top frame and hands `value` to whoever called it (VM.deliver). */
	private finishFrame(thread: Thread, value: Value): void {
		const f = thread.frames.pop()!;
		this.deliver(thread, f, value);
		// A translated proc's temporary thread (runtime.ts) hands its result to JS: keep that alive.
		if (this.delWatch && this.gc.holdsDelCandidate(f)) this.gcSafePoint(thread.rootsKnown && thread.frames.length === 0 ? value : undefined);
	}

	/** finishFrame's release check for a frame that wasn't on a thread (a translated plain proc); `value` is its return value. */
	frameReturned(f: Frame, value: Value): void {
		if (this.delWatch && this.gc.holdsDelCandidate(f)) this.gcSafePoint(value);
	}

	/** Hands a finished (already removed) frame's `value` to whoever called it. */
	private deliver(thread: Thread, f: Frame, value: Value): void {
		const caller = thread.frames[thread.frames.length - 1];
		if (caller && srcDeleted(caller)) {
			if (caller.gen !== null && thread.frames.length >= 2 && thread.frames[thread.frames.length - 2].gen === caller.gen) {
				this.endInline(caller); // see endTop
				return;
			}
			// Measured: deleting an object ends every proc whose src it is (a sleeping one, or one
			// waiting on a callee); each returns its `.` to its caller when control comes back to it.
			// Procs above it (other srcs) carry on normally. `src = null` beforehand escapes this.
			thread.frames.pop();
			this.deliver(thread, caller, caller.dot);
			return;
		}
		// only a stand-in takes a callee's value (a generator caller's own callees run inside its generator; the one other
		// frame below another is New() under an (init) proc, VM.newObject, whose value is thrown away).
		if (caller) {
			if (caller.gen === null) caller.resume = value;
		} else thread.result = value;
	}

	/** for(x in src): Op.CreateListEnumerator / CreateFilteredListEnumerator (also called directly by translated code). */
	listEnumerator(src: Value, filter: DMType | null): ListEnumerator {
		let list: DMList | null = null;
		let items: Value[] = [];
		if (src instanceof DMList) {
			list = src;
			items = src.items.slice();
		} else if (src !== null && src === this.world) {
			const kind = filter ? this.atomKind(filter) : 0;
			// Movables nothing refers to any more must not show up (turfs and areas are never freed).
			if (kind !== Kind.Turf && kind !== Kind.Area) this.gcSafePoint();
			return new ListEnumerator([...this.map.atomsOfKind(kind)], null, filter, this, true);
		} else if (src instanceof DMAtom && !src.deleted) {
			// Measured: a snapshot, like lists (things moved in or out during the loop don't change it).
			items = this.map.contentsItems(src).slice();
		}
		// Measured: null, numbers, text and plain datums just don't run the loop.
		return new ListEnumerator(items, list, filter, this);
	}

	/** listEnumerator(src, filter) made by refilling `en`, a finished enumerator that isn't a world loop (runtime.ts forList). */
	listEnumeratorReuse(en: ListEnumerator, src: Value, filter: DMType | null): ListEnumerator {
		if (src instanceof DMList) en.refill(src.items, src, filter);
		else if (src !== null && src === this.world) return this.listEnumerator(src, filter);
		else en.refill(src instanceof DMAtom && !src.deleted ? this.map.contentsItems(src) : null, null, filter);
		return en;
	}

	/** for(var/T/x) with no `in`: every atom of type T in the world (creation order; BYOND's order follows its object ids,
	 * unverified). Datum types would need every datum tracked. */
	typeEnumerator(t: Value): ListEnumerator {
		if (!(t instanceof DMType)) throw new DMRuntimeError(`Cannot create a type enumerator with type ${describe(t)}`);
		const kind = this.atomKind(t);
		if (!kind) throw new NotImplementedError(`for(var${t.path}/x) over non-atoms`);
		if (kind !== Kind.Turf && kind !== Kind.Area) this.gcSafePoint();
		return new ListEnumerator([...this.map.atomsOfKind(kind)], null, t, this, true);
	}

	isInList(v: Value, l: Value): boolean {
		l = live(l);
		if (l !== null && l === this.world) return v instanceof DMAtom && this.map.atoms.has(v);
		if (l instanceof DMAtom) return v instanceof DMAtom && this.map.contentsItems(l).includes(v);
		return l instanceof DMList && l.contains(v);
	}

	isType(v: Value, t: Value): boolean {
		const want = t instanceof DMType ? t : this.typeOf(t);
		if (want === null) return false;
		const have = this.typeOf(v);
		return have !== null && have.isSubtypeOf(want);
	}

	/** client-side animation events (animate steps, flick) since the view differ last drained them. null = nobody is watching, nothing is recorded. */
	animLog: AnimEvent[] | null = null;

	/** The object the last animate() call named: a call with no object adds a step to it. */
	lastAnimated: Value = null;

	/** animate(Object, var = value, ..., time, loop, easing, flags) (animate.ts). */
	animate(f: Frame, type: ArgsType, vals: Value[]): void {
		animate(this, f, type, vals);
	}

	/**
	 * The arguments `proc` gets from a call written as `type` (ArgsType), given the values the call evaluated (`vals`: the
	 * positional values, the [name or null, value] pairs, or [the arglist() list]) and the caller's own `callerArgs`.
	 */
	popArgs(vals: Value[], callerArgs: Value[], proc: DMProc | null, type: ArgsType): Value[] {
		const argNames = proc ? proc.argNames : [];
		switch (type) {
			case ArgsType.None:
				return [];
			case ArgsType.FromStack:
				return vals.slice();
			case ArgsType.FromProcArguments:
				return callerArgs.slice();
			case ArgsType.FromStackKeyed: {
				const count = vals.length / 2;
				const out: Value[] = new Array(Math.max(count, argNames.length)).fill(null);
				for (let i = 0; i < count; i++) {
					const key = vals[i * 2];
					const value = vals[i * 2 + 1];
					if (key === null) {
						out[i] = value;
					} else {
						const idx = argNames.indexOf(key as string);
						if (idx < 0) throw new DMRuntimeError(`bad arg name '${stringify(key)}'`);
						out[idx] = value;
					}
				}
				return out;
			}
			case ArgsType.FromArgumentList: {
				// arglist(L): plain items are positional; a text item with an associated value is named.
				const l = live(vals[vals.length - 1]);
				if (!(l instanceof DMList)) return l === null ? [] : [l];
				const out: Value[] = [];
				let pos = 0;
				for (const x of l.items) {
					const a = l.assocOf(x);
					if (typeof x === "string" && a !== undefined) {
						const idx = argNames.indexOf(x);
						if (idx < 0) throw new DMRuntimeError(`bad arg name '${x}'`);
						while (out.length <= idx) out.push(null);
						out[idx] = a;
					} else {
						while (out.length <= pos) out.push(null);
						out[pos++] = live(x);
					}
				}
				return out;
			}
		}
		throw new Error(`bad argument type ${type}`);
	}
}

/** `list(k = v, ...)` from [k, v, k, v...] (Op.CreateAssociativeList; also the translated runtime's rt.alist). */
export function assocList(kv: Value[]): DMList {
	// Measured: a repeated key keeps its first position and takes the last value.
	const l = new DMList();
	for (let i = 0; i < kv.length; i += 2) {
		const k = kv[i];
		if (k === null) l.push(kv[i + 1]);
		else if (typeof k === "number") {
			// list(1 = x) (tg's GLOB.huds). Measured: sets that index, or appends when it is
			// one past the end; anything further is "list index out of bounds".
			const idx = Math.trunc(k);
			if (idx < 1 || idx > l.len + 1) throw new DMRuntimeError("list index out of bounds");
			if (idx === l.len + 1) l.push(kv[i + 1]);
			else l.setItem(idx - 1, kv[i + 1]);
		} else l.set(k, kv[i + 1]);
	}
	return l;
}
