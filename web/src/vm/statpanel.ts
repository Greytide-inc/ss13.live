// The statpanel, split out of clients.ts.
//
// Stat() runs for each client at most once a second (guess: the BYOND reference wasn't readable here; DreamSeeker
// refreshes the panel about that often). `statpanel("X")` records tab X and says whether X is the one shown
// (client.statpanel); stat() lines are kept only for the shown panel. Verb categories are extra tabs after those
// (default category "Commands"; `set category = null`, `set hidden` and dot-named verbs are skipped: panelTab). A stat tab appears only
// once statpanel() named it; the first one seen becomes client.statpanel if it was empty.
// Not modelled: icons next to atoms, Stat() sleeping, per-tab refresh rates.

import type { Clients } from "./clients.js";
import type { VM } from "./interpreter.js";
import { ckeyText, panelTab, verbCommand, verbDef } from "./clients.js";
import { stripMarkers } from "./markers.js";
import { DMList, DMObject, live } from "./objects.js";
import { stringify, type Value } from "./value.js";

export class StatPanels {
	constructor(
		private readonly clients: Clients,
		private readonly vm: VM,
	) {
		this.statNatives();
	}

	private readonly statState = new WeakMap<DMObject, { next: number; last: string; refs: DMObject[]; cmds: string[] }>();
	private statCtx: { tabs: string[]; cur: string | null; active: string; lines: [string, string, number][]; refs: DMObject[] } | null = null;

	statTick(c: DMObject): void {
		let st = this.statState.get(c);
		if (!st) this.statState.set(c, (st = { next: 0, last: "", refs: [], cmds: [] }));
		if (this.vm.sched.time < st.next) return;
		st.next = this.vm.sched.time + 10;
		const mob = live(c.getVar("mob"));
		const usr = mob instanceof DMObject ? mob : null;
		const run = () => {
			const active = stringify(c.getVar("statpanel") ?? "");
			const ctx: NonNullable<StatPanels["statCtx"]> = (this.statCtx = { tabs: [], cur: null, active, lines: [], refs: [] });
			try {
				const own = c.type.procs.get("Stat");
				if (own?.hasBody) this.vm.call(own, [], c, usr);
				else {
					const obj = live(c.getVar("statobj"));
					if (usr) this.callStat(usr, usr);
					if (obj instanceof DMObject && obj !== usr) this.callStat(obj, usr);
				}
			} finally {
				this.statCtx = null;
			}
			return ctx;
		};
		let ctx = run();
		if (!ctx.active && ctx.tabs.length) {
			c.setVar("statpanel", ctx.tabs[0]);
			ctx = run();
		}
		const verbTabs = new Map<string, { name: string; cmd: string }[]>();
		for (const src of [usr, c])
			if (src)
				for (const p of this.clients.runtimeVerbs(src)) {
					const k = panelTab(p);
					if (k === null) continue;
					const cmd = verbCommand(p);
					let l = verbTabs.get(k);
					if (!l) verbTabs.set(k, (l = []));
					if (!l.some((x) => x.cmd === cmd)) l.push({ name: String(verbDef(p, (q) => q.verb?.name)?.verb!.name ?? p.name).replace(/_/g, " "), cmd });
				}
		const tabs = [...ctx.tabs, ...[...verbTabs.keys()].filter((k) => !ctx.tabs.includes(k)).sort()];
		const panel = ctx.active;
		let lines: [string, string, number][] = ctx.lines;
		st.refs = ctx.refs;
		st.cmds = [];
		if (panel && verbTabs.has(panel) && !ctx.tabs.includes(panel)) {
			const vs = verbTabs.get(panel)!.sort((a, b) => (a.name < b.name ? -1 : 1));
			lines = vs.map((v): [string, string, number] => ["", v.name, -1]);
			st.cmds = vs.map((v) => v.cmd);
		}
		const json = JSON.stringify([tabs, panel, lines]);
		if (json === st.last) return;
		st.last = json;
		this.clients.send(ckeyText(c), { type: "stat", tabs, panel, lines, verb: st.cmds.length > 0 });
	}

	private callStat(o: DMObject, usr: DMObject | null): void {
		const p = o.type.procs.get("Stat");
		if (p?.hasBody) this.vm.call(p, [], o, usr);
	}

	/** A click on a stat line from the page: an atom line is Click()ed, a verb line runs the verb (like typing it). */
	statClick(c: DMObject, idx: number): string | null {
		const st = this.statState.get(c);
		if (!st) return null;
		if (st.cmds.length) {
			if (st.cmds[idx]) {
				this.clients.typeLine(c, st.cmds[idx]);
				return `verb ${st.cmds[idx]}`;
			}
			return null;
		}
		const o = st.refs[idx];
		if (!o) return null;
		this.clients.click(c, { object: o, x: null, y: null, dbl: false, control: "statwindow.stat", params: "" });
		return `click ${o.type.path}`;
	}

	setStatPanel(c: DMObject, name: string): void {
		c.setVar("statpanel", name);
		const st = this.statState.get(c);
		if (st) st.next = 0;
	}

	private statNatives(): void {
		const add = (name: string, v: Value | undefined) => {
			const x = this.statCtx;
			if (!x || x.cur === null || x.cur !== x.active) return;
			const one = (n: string, val: Value) => {
				val = live(val);
				x.lines.push([n, stripMarkers(stringify(val)), val instanceof DMObject ? x.refs.push(val) - 1 : -1]);
			};
			const val = live(v ?? null);
			if (val instanceof DMList) {
				let first = true;
				for (const i of val.items) {
					one(first ? name : "", i);
					first = false;
				}
			} else one(name, val);
		};
		const nm = (v: Value | undefined) => (v === null || v === undefined ? "" : stringify(v));
		this.vm.natives.set("/proc/statpanel", (_vm, args) => {
			const x = this.statCtx;
			if (!x || args[0] == null) return 0;
			const panel = stringify(args[0]);
			if (!x.tabs.includes(panel)) x.tabs.push(panel);
			x.cur = panel;
			if (args.length > 1) add(nm(args[1]), args[2]);
			return panel === x.active ? 1 : 0;
		});
		this.vm.natives.set("/proc/stat", (_vm, args) => {
			if (args.length <= 1) add("", args[0] ?? null);
			else add(nm(args[0]), args[1]);
			return null;
		});
	}
}
