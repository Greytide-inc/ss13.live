// The right-click popup menu, split out of clients.ts.
//
// BYOND (client.show_popup_menus, default on): a right-click on the map lists the atoms on that tile, each with a submenu of
// the verbs the player can use on it; nothing is sent as a Click. Rules used (DM reference, "verb" settings; not measured in
// a real DreamSeeker, the popup is GUI-only):
// - an atom's own verbs (its `verbs` list) count when `set src` allows it for usr: `in view(R)` / `in oview(R)` / `in range(R)` /
//   `in orange(R)` (R = the setting's range, else the view), `in world`, `in usr` (usr.contents), `= usr` (only usr itself),
//   `= usr.loc`; a mob's verbs with no `set src` are `src = usr`, so they show when the mob itself is right-clicked.
// - the mob's (and client's) verbs whose first argument is an atom (`atom/A as mob|obj|turf in view()`, tg's Examine and
//   Point To) show on each atom that fits the argument's type and `in` source, and run with that atom as the argument.
// - `set hidden` and `set popup_menu = 0` verbs never show; `set invisibility` above the mob's see_invisible hides one.
// - the entries are the turf, objs and mobs the client sees on the tile, top of the draw order first (plane, then layer);
//   atoms with no verbs are left out; the area is not listed (assumed). Verbs are sorted by name.
// Not modelled: `set src = usr.group`, the verb's own `set category` (the popup is flat), icons in the menu.

import type { Clients } from "./clients.js";
import type { VM } from "./interpreter.js";
import { overrideOf, verbCommand, verbDef, verbSrc } from "./clients.js";
import { ArgType } from "./command-line.js";
import { ProcAttr } from "./json.js";
import { stripMarkers } from "./markers.js";
import { DMObject, live } from "./objects.js";
import { DMProc } from "./objtree.js";
import { stringify, type Value } from "./value.js";
import { DMAtom, Kind, viewHalfSize } from "./world.js";

interface PopupVerb {
	name: string;
	owner: DMObject;
	proc: DMProc;
	pre: Value[];
}
interface PopupEntry {
	atom: DMObject;
	name: string;
	verbs: PopupVerb[];
}

export class PopupMenus {
	constructor(
		private readonly clients: Clients,
		private readonly vm: VM,
	) {}

	private readonly menus = new WeakMap<DMObject, { id: number; entries: PopupEntry[] }>();
	private menuId = 0;

	/** The menu for a right-click on a tile whose visible atoms are `objs`. No items = show nothing and send the click instead. */
	popupMenu(c: DMObject, objs: DMObject[]): { id: number; items: { name: string; verbs: string[] }[] } {
		const mob = live(c.getVar("mob"));
		const usr = mob instanceof DMAtom ? mob : null;
		const entries: PopupEntry[] = [];
		const num = (o: DMObject, k: string) => {
			const v = o.getVar(k);
			return typeof v === "number" ? v : 0;
		};
		const order = objs
			.map((o, i) => ({ o, i }))
			.sort((a, b) => num(b.o, "plane") - num(a.o, "plane") || num(b.o, "layer") - num(a.o, "layer") || b.i - a.i)
			.map((x) => x.o);
		if (usr) {
			const cache = new Map<string, Set<DMObject>>();
			const view = live(c.getVar("view"));
			const [vrx, vry] = viewHalfSize(view) ?? [7, 7]; // a "WxH" client.view is a rectangle
			const around = (fn: string, r: number | undefined): Set<DMObject> => {
				// view/oview/range/orange from usr
				const key = fn + ":" + (r ?? vrx + "x" + vry);
				let set = cache.get(key);
				if (!set)
					cache.set(
						key,
						(set = new Set(
							this.vm.map.rangeList(r ?? vrx, usr, fn.startsWith("o"), fn.endsWith("view"), false, r ?? vry).items.map(live) as DMObject[],
						)),
					);
				return set;
			};
			const seeInv = num(usr, "see_invisible");
			for (const x of order) {
				if (!(x instanceof DMAtom) || x.kind === Kind.Area) continue;
				const verbs = this.popupVerbs(c, usr, x, around, seeInv);
				if (verbs.length) entries.push({ atom: x, name: stripMarkers(stringify(x.getVar("name"))), verbs });
			}
		}
		const id = ++this.menuId;
		this.menus.set(c, { id, entries });
		return { id, items: entries.map((e) => ({ name: e.name, verbs: e.verbs.map((v) => v.name) })) };
	}

	private popupVerbs(c: DMObject, usr: DMAtom, x: DMAtom, around: (fn: string, r: number | undefined) => Set<DMObject>, seeInv: number): PopupVerb[] {
		const out: PopupVerb[] = [];
		const seen = new Set<string>();
		const hidden = (src: DMObject, p: DMProc): boolean => {
			for (const q of [p, overrideOf(src, p)])
				for (let z: DMProc | null = q; z; z = z.superProc) if (z.attributes & (ProcAttr.Hidden | ProcAttr.HidePopupMenu)) return true;
			const inv = verbDef(p, (q) => q.verb?.invisibility)?.verb!.invisibility;
			return typeof inv === "number" && inv > seeInv;
		};
		const nameOf = (p: DMProc) => String(verbDef(p, (q) => q.verb?.name)?.verb!.name ?? p.name).replace(/_/g, " ");
		const add = (owner: DMObject, p: DMProc, pre: Value[]) => {
			const cmd = verbCommand(p);
			if (seen.has(cmd)) return;
			seen.add(cmd);
			out.push({ name: nameOf(p), owner, proc: p, pre });
		};
		const takesAtom = (p: DMProc): boolean => ((p.argSpecs[0]?.Type ?? 0) & (ArgType.Mob | ArgType.Obj | ArgType.Turf)) !== 0;
		const firstAtomArg = (p: DMProc): boolean => {
			const a = p.argSpecs[0];
			const mask = a?.Type ?? 0;
			const kind =
				(x.kind === Kind.Mob && mask & ArgType.Mob) || (x.kind === Kind.Obj && mask & ArgType.Obj) || (x.kind === Kind.Turf && mask & ArgType.Turf);
			if (!a || !kind) return false;
			const t = a.TypePath ? this.vm.tree.getType(a.TypePath) : undefined;
			if (t && !x.type.isSubtypeOf(t)) return false;
			const m = /^(o?view|o?range)(?::(\d+))?$/.exec(a.Source ?? "");
			if (m) return around(m[1], m[2] === undefined ? undefined : Number(m[2])).has(x);
			return true; // in world / a list expression we don't evaluate / no `in`: any atom of that type
		};
		// (1) the atom's own verbs
		for (const p of this.clients.runtimeVerbs(x)) {
			if (hidden(x, p)) continue;
			const k = verbSrc(p);
			let ok: boolean;
			if (k === undefined || k === 10)
				ok = x === usr && !takesAtom(p); // `src = usr` (the default for a mob's verbs)
			else if (k === 8 || k === 9) ok = true;
			else if (k === 11) ok = x.loc === usr;
			else if (k === 12) ok = x === usr.loc;
			else if (k >= 0 && k <= 7)
				ok = around(
					["view", "view", "oview", "oview", "range", "range", "orange", "orange"][k],
					verbDef(p, (q) => q.verb?.range)?.verb!.range as number | undefined,
				).has(x);
			else ok = false;
			if (ok) add(x, p, []);
		}
		// (2) the player's own verbs that take this atom as their first argument
		for (const owner of [usr, c]) {
			for (const p of this.clients.runtimeVerbs(owner)) {
				const k = verbSrc(p);
				if ((k !== undefined && k !== 10) || hidden(owner, p) || !firstAtomArg(p)) continue;
				add(owner, p, [x]);
			}
		}
		return out.sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0));
	}

	/** The player chose verb `v` of entry `a` in menu `id`: runs it like the command line would (missing arguments asked for in dialogs). */
	popupPick(c: DMObject, id: number, a: number, v: number): string | null {
		const m = this.menus.get(c);
		const pv = m && m.id === id ? m.entries[a]?.verbs[v] : undefined;
		if (!m || !pv) return null;
		this.menus.delete(c);
		const mob = live(c.getVar("mob"));
		this.clients.click(c, {
			object: null,
			x: null,
			y: null,
			dbl: false,
			control: "mapwindow.map",
			params: "",
			run: () => this.clients.runVerb(c, mob instanceof DMObject ? mob : null, { src: pv.owner, proc: pv.proc }, "", pv.pre),
		}); // next tick, like a verb typed in
		return `${m.entries[a].atom.type.path} -> ${verbCommand(pv.proc)}`;
	}
}
