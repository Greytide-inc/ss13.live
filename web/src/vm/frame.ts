// The running proc's frame and the loop enumerators it holds, plus the small types the thread driver (interpreter.ts)
// and translated code (src/translate/runtime.ts) pass around: GenRequest, EndProc, NativeProc. Split out of interpreter.ts.

import type { VM } from "./interpreter.js";
import type { Thread } from "./scheduler.js";
import type { DMAtom } from "./world.js";
import { ArgsList, DMList, DMObject, live } from "./objects.js";
import { GCFlag, GCNode, PERMANENT_RC } from "./gc.js";
import { DMProc, DMType } from "./objtree.js";
import { ProcAttr } from "./json.js";
import { DMRuntimeError, describe, type Value } from "./value.js";

/** A BYOND built-in implemented in TS. `src` is the object for methods like /list/proc/Add. */
export type NativeProc = (vm: VM, args: Value[], src: Value, usr: Value) => Value;

/** An input()/alert() waiting for the page. `thread` is the parked thread once run() has parked it. */
export interface PromptReq {
	thread?: Thread;
}

export class RangeEnumerator {
	current: number;
	constructor(
		start: number,
		readonly end: number,
		readonly step: number,
	) {
		this.current = start - step;
	}
	next(): number | undefined {
		this.current += this.step;
		const ok = this.step > 0 ? this.current <= this.end : this.current >= this.end;
		return ok ? this.current : undefined;
	}
}

/** `for(x in L)`: walks a snapshot of the list's items (changes during the loop aren't seen, as in BYOND). */
export class ListEnumerator {
	private i = 0;
	constructor(
		readonly items: Value[],
		readonly list: DMList | null,
		/** `for(var/T/x in L)` only yields objects of type T. */
		readonly filter: DMType | null,
		readonly vm: VM,
		/** An `in world` loop: its snapshot doesn't keep atoms alive, and atoms freed meanwhile are skipped. */
		readonly world = false,
	) {}
	private heapItems: GCNode[] | null = null;
	/** The snapshot's items the collector must see (not turfs or areas; found once, the snapshot never changes). */
	collectable(): GCNode[] {
		if (this.heapItems === null) {
			this.heapItems = [];
			if (!this.world) for (const v of this.items) if (v instanceof GCNode && v.rc < PERMANENT_RC) this.heapItems.push(v);
		}
		return this.heapItems;
	}
	/** makes this (finished) enumerator walk a new snapshot (a copy of `from`; runtime.ts pools enumerators). */
	refill(from: Value[] | null, list: DMList | null, filter: DMType | null): void {
		const w = this as unknown as { items: Value[]; list: DMList | null; filter: DMType | null };
		w.items = from === null ? [] : from.slice(); // a copy (slice is a memcpy; refilling one array element by element was slower)
		w.list = list;
		w.filter = filter;
		this.i = 0;
		this.heapItems = null;
	}
	/** done with (runtime.ts's pool): drops what it refers to. */
	release(): void {
		const w = this as unknown as { items: Value[]; list: DMList | null };
		w.list = null;
		w.items = NONE;
		this.heapItems = null;
	}
	next(): Value | undefined {
		while (this.i < this.items.length) {
			const v = live(this.items[this.i++]);
			if (this.world && (v as DMAtom).gcFlags & GCFlag.Collected) continue;
			if (this.filter === null) return v;
			const t = this.vm.typeOf(v);
			if (t !== null && t.isSubtypeOf(this.filter)) return v;
		}
		return undefined;
	}
}

type Enumerator = RangeEnumerator | ListEnumerator;

export function srcDeleted(f: Frame): boolean {
	const s = f.src;
	return s !== null && typeof s === "object" && s instanceof DMObject && s.deleted;
}

/**
 * the one thing a translated generator proc yields to the thread driver: "suspend this thread here". A native it
 * called (sleep(), input()...) has set VM.yieldDelay (and yieldPrompt); `value` is what that call returns once the proc
 * resumes (an input() answer replaces it: answerPrompt). Calls, `new`, `del` and `waitfor = 0` callees never come here:
 * the runtime makes them itself (translate/runtime.ts), and a `waitfor = 0` callee that suspends moves to a thread of its
 * own there (VM.detach).
 */
export class GenRequest {
	constructor(readonly value: Value) {}
}

/** Hooks the built-in Move() calls: a sleep inside one doesn't hold Move() up. */

export const MOVE_HOOKS = new Set(["Bump", "Enter", "Exit", "Exited", "Entered", "Crossed", "Uncrossed", "Cross", "Uncross"]);

/** Thrown into (or by) a translated proc when its src was deleted under it: the proc ends, returning `.` (as VM.deliver does for bytecode). */
export class EndProc {
	constructor(readonly frame: Frame) {}
}

/** the shared empty array of frames that have no locals or enumerators yet (frozen: a write would be a bug). */
export const NONE: Value[] = Object.freeze([]) as unknown as Value[];
/** finished generator-proc frames nothing refers to any more, reused by enter() and runtime.ts callGen (filled by runtime.ts). */
export const genFramePool: Frame[] = [];

/**
 * A running proc: a translated plain proc's (runtime.ts callPlain: not on any thread), a translated generator proc's (on a
 * thread, `gen` set), or a stand-in for a plain caller at the bottom of a temporary thread (runtime.ts tempThread: `rethrow`).
 */
export class Frame {
	/** only a frame that waits to start a named tail ([TAIL_MARK, name, ...values], runtime.ts sleepThen/spawnTail),
	 * or holds an object being made (runtime.ts newHeld); NONE otherwise (translated procs keep their locals in JS). */
	locals: Value[] = NONE;
	/** `.`: the default return value. */
	dot: Value = null;
	/** for-loop enumerators (runtime.ts forList/forRange): NONE until the first loop. */
	enumerators: (Enumerator | null)[] = NONE as unknown as (Enumerator | null)[];
	/** False for `set waitfor = 0` procs: when something above them sleeps, their caller carries on. */
	waitfor: boolean;
	/** How many translated `try` blocks are open in this (generator or stand-in) frame (runtime.ts tryOpen/tryClose). */
	tries = 0;
	/**
	 * a generator frame that suspended: what it resumes with (a native's result, an input() answer). A stand-in: what its
	 * callee returned. undefined: nothing waiting (a generator frame that hasn't started, or waits on a frame above it).
	 */
	resume: Value | undefined = undefined;
	/** for a plain frame, vm.running.length when it was called (runtime.ts fullStack). */
	depth = 0;
	private argsView: ArgsList | null = null;
	/** The object bare var names (`n` for `src.n`) resolve on. Measured: bound at the first such access
	 * in the proc, so after `src = other` they follow `other` only if none was used before. */
	boundSrc: Value | undefined = undefined;
	/**
	 * Measured (gc.dm): a proc keeps a reference to the last object or list it read a var of, wrote a
	 * var of or called a proc on through `x.y` / `x:y`, until its next such access or until it returns
	 * (sleeping doesn't drop it). So `a.v = 1; a = null` doesn't free a yet.
	 */
	lastDeref: Value = null;
	/** a translated generator proc running in this frame, stepped by VM.stepGen. */
	gen: Generator<GenRequest, Value, Value> | null = null;
	/** the translated proc's JS locals, for the GC. */
	vars: (() => Value[]) | null = null;
	/** A stand-in frame of a temporary thread (runtime.ts tempThread): not shown in call stacks; an error a try of its caught
	 * is thrown on to the plain caller's JS (VM.handleError). */
	rethrow = false;
	/** an error caught by a translated `try` in this (gen) frame, thrown into the generator at its next step. */
	pendingError: DMRuntimeError | EndProc | null = null;
	fieldSrc(): Value {
		return this.boundSrc === undefined ? (this.boundSrc = this.src) : this.boundSrc;
	}

	constructor(
		readonly proc: DMProc,
		readonly args: Value[],
		/** Writable: `src = x` and `usr = x` just rebind them for the rest of the proc (measured). */
		public src: Value,
		public usr: Value,
	) {
		this.waitfor = (proc.attributes & ProcAttr.DisableWaitfor) === 0;
	}

	/** this finished frame, made as new for another call: same as `new Frame(proc, args, src, usr)` (runtime.ts keeps
	 * pools of them: callPlain's frames, generator frames, the stand-ins). */
	/** reuse() for a pooled callPlain frame: those never have a generator, tries, resume value, rethrow or pending error. */
	reusePlain(proc: DMProc, args: Value[], src: Value, usr: Value): this {
		const w = this as unknown as { proc: DMProc; args: Value[] };
		w.proc = proc;
		w.args = args;
		this.src = src;
		this.usr = usr;
		this.locals = NONE;
		this.dot = null;
		this.enumerators = NONE as unknown as (Enumerator | null)[];
		this.waitfor = (proc.attributes & ProcAttr.DisableWaitfor) === 0;
		this.argsView = null;
		this.boundSrc = undefined;
		this.lastDeref = null;
		this.vars = null;
		return this;
	}
	reuse(proc: DMProc, args: Value[], src: Value, usr: Value): this {
		const w = this as unknown as { proc: DMProc; args: Value[] };
		w.proc = proc;
		w.args = args;
		this.src = src;
		this.usr = usr;
		this.locals = NONE;
		this.dot = null;
		this.enumerators = NONE as unknown as (Enumerator | null)[];
		this.waitfor = (proc.attributes & ProcAttr.DisableWaitfor) === 0;
		this.tries = 0;
		this.resume = undefined;
		this.argsView = null;
		this.boundSrc = undefined;
		this.lastDeref = null;
		this.gen = null;
		this.vars = null;
		this.rethrow = false;
		this.pendingError = null;
		return this;
	}

	/**
	 * `spawn`: a copy of this frame for the new thread. Measured: args, locals and `.` are copied at the
	 * spawn (later changes on either side aren't seen by the other; lists are still shared), and open
	 * try blocks are copied too (a throw in the spawned code is caught by the enclosing try's catch).
	 */
	cloneForSpawn(): Frame {
		const c = new Frame(this.proc, this.args.slice(), this.src, this.usr);
		if (this.locals !== NONE) c.locals = this.locals.slice();
		c.dot = this.dot;
		c.waitfor = this.waitfor;
		c.enumerators = this.enumerators.slice();
		c.tries = this.tries;
		return c;
	}

	/** `args`: a list sharing this frame's argument array. */
	get argsList(): ArgsList {
		return (this.argsView ??= new ArgsList(this.args));
	}
}

export interface RuntimeErrorRecord {
	message: string;
	proc: string;
	/** "game/code/.../x.ts:12": where it happened (translated code: off the JS stack), else its proc's first line. */
	source: string;
	/** Innermost first, as BYOND prints it. */
	callStack: string[];
}

/** for(x in start to end step s) (Op.CreateRangeEnumerator; also called by translated code). */
export function rangeEnumerator(start: Value, end: Value, step: Value): RangeEnumerator {
	if (typeof step !== "number") throw new DMRuntimeError(`Invalid step ${describe(step)}, must be a number`);
	if (typeof end !== "number") throw new DMRuntimeError(`Invalid end ${describe(end)}, must be a number`);
	if (typeof start !== "number") throw new DMRuntimeError(`Invalid start ${describe(start)}, must be a number`);
	return new RangeEnumerator(start, end, step);
}
