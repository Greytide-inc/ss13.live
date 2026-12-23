// Runtime errors as BYOND reports them: the /exception object a `catch` gets (makeException) and the runtime log entry
// (reportError), with the DEBUG-build call-stack dump. Split out of interpreter.ts; the VM's methods of the same names
// call these.

import type { VM } from "./interpreter.js";
import type { Frame, RuntimeErrorRecord } from "./frame.js";
import { DMList, DMObject, live } from "./objects.js";
import { DMAtom, Kind } from "./world.js";
import { stringify, type Value } from "./value.js";
import { DMProc } from "./objtree.js";

/**
 * Proc display name as BYOND prints it in "proc name: ..." (underscores become spaces).
 * Unverified for verbs with `set name`.
 */
function procDisplayName(p: DMProc): string {
	return p.name.replace(/_/g, " ");
}

/** BYOND's proc path in runtime dumps: "/datum/browser/New" (no "/proc/"); global procs "/proc/name" (unverified). */
function byondProcPath(p: DMProc): string {
	return p.owner && p.owner.path !== "/" ? `${p.owner.path}/${p.name}` : `/proc/${p.name}`;
}

export class RuntimeErrors {
	constructor(private readonly vm: VM) {}

	/**
	 * The /exception a `catch` gets for a runtime error. Measured: name is the message, desc is
	 * "proc name: <name with spaces> (<path>)\n", file and line are null (no debug info).
	 */
	makeException(message: string, frames: Frame[], err?: unknown): Value {
		const f = frames[frames.length - 1];
		const t = this.vm.tree.getType("/exception");
		if (!t) return message;
		const e = this.vm.allocObject(t);
		e.setVar("name", message);
		if (!this.vm.debugInfo) {
			e.setVar("desc", `proc name: ${procDisplayName(f.proc)} (${f.proc.path})\n`);
			return e;
		}
		// With DEBUG (tg defines it): the shape of the boot log real BYOND 511 wrote (recorded 2026-09).
		const src = this.sourceOf(f, err);
		const colon = src.lastIndexOf(":");
		const file = src.slice(0, colon);
		const line = parseInt(src.slice(colon + 1), 10) || 0;
		e.setVar("file", file.slice(file.lastIndexOf("/") + 1));
		e.setVar("line", line);
		const lines = [
			`proc name: ${procDisplayName(f.proc)} (${byondProcPath(f.proc)})`,
			`  source file: ${file.slice(file.lastIndexOf("/") + 1)},${line}`,
			`  usr: ${this.debugDescribe(f.usr)}`,
			`  src: ${this.debugDescribe(f.src)}`,
			`  call stack:`,
		];
		for (let i = frames.length - 1; i >= 0; i--) {
			const fr = frames[i];
			const args = fr.args
				.slice(0, Math.max(fr.proc.argNames.length, 0))
				.map((a) => this.debugDescribe(a, true))
				.join(", ");
			if (fr.proc === this.vm.tree.globalInitProc) lines.push(`world: ()`);
			else if (fr.src === null)
				lines.push(`${procDisplayName(fr.proc)}(${args})`); // unverified for global procs
			else lines.push(`${this.debugDescribe(fr.src)}: ${procDisplayName(fr.proc)}(${args})`);
		}
		e.setVar("desc", lines.join("\n"));
		return e;
	}

	/** How BYOND's DEBUG runtime dump shows a value: "name (type)", atoms on the map with "(x,y,z)". */
	private debugDescribe(v: Value, asArg = false): string {
		v = live(v);
		if (v === null) return "null";
		if (v === this.vm.world) return "world";
		if (typeof v === "string") return asArg ? `"${v}"` : v;
		if (v instanceof DMAtom) {
			const [x, y, z] = v.kind === Kind.Turf ? [v.x, v.y, v.z] : this.vm.map.coords(v);
			return `${stringify(v)}${x ? ` (${x},${y},${z})` : ""} (${v.type.path})`;
		}
		if (v instanceof DMObject) return `${stringify(v)} (${v.type.path})`;
		if (v instanceof DMList) return "/list (/list)";
		return stringify(v);
	}

	/** Where frame f is: (translated) where `err` was thrown, else its proc's first line. */
	private sourceOf(f: Frame, err: unknown): string {
		// the /exception (makeException) and the log line (reportError) ask for the same error: found once
		const key = err !== null && typeof err === "object" ? err : null;
		const known = key !== null ? this.errorSources.get(key) : undefined;
		if (known !== undefined && known.frame === f) return known.where;
		const where = this.vm.translatedSource?.(f, err ?? new Error()) ?? f.proc.sourceStart();
		if (key !== null) this.errorSources.set(key, { frame: f, where });
		return where;
	}

	private readonly errorSources = new WeakMap<object, { frame: Frame; where: string }>();

	reportError(message: string, frames: Frame[], alsoInto?: RuntimeErrorRecord[], err?: unknown): void {
		const f = frames[frames.length - 1];
		const where = this.sourceOf(f, err);
		const rec: RuntimeErrorRecord = {
			message,
			proc: f.proc.path,
			source: where,
			callStack: frames.map((fr) => fr.proc.path).reverse(),
		};
		this.vm.runtimeErrors.push(rec);
		alsoInto?.push(rec);
		if (this.dumpSrcOn && rec.proc.includes(this.dumpSrcOn)) this.dumpSrc(f.src);
		this.vm.onRuntimeError(rec);
	}

	/** Debug aid: VM_DUMP_SRC=<text> prints src's written vars (and each atom var's position, pixel
	 * offsets, transform and icon) to stderr on any runtime in a proc whose path contains <text>. */
	private readonly dumpSrcOn = typeof process !== "undefined" ? (process.env.VM_DUMP_SRC ?? "") : "";

	private dumpSrc(src: Value): void {
		src = live(src);
		if (!(src instanceof DMObject)) return;
		const d = (v: Value): string => {
			v = live(v);
			if (v instanceof DMObject && !(v instanceof DMAtom) && v.type.path === "/matrix")
				return `matrix(${["a", "b", "c", "d", "e", "f"].map((k) => String(v.getVar(k))).join(",")})`;
			return this.debugDescribe(v, true);
		};
		const parts = [...src.ownVars()].map(([k, v]) => `${k}=${d(v)}`);
		for (const [k, v0] of src.ownVars()) {
			const v = live(v0);
			if (v instanceof DMAtom)
				parts.push(`${k}{${["pixel_x", "pixel_y", "transform", "icon", "icon_state"].map((n) => `${n}=${d(v.getVar(n))}`).join(" ")}}`);
		}
		this.vm.warnLog(`[vm-dump] ${this.debugDescribe(src)}: ${parts.join(" | ")}`);
	}
}
