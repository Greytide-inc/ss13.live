// Based on /tg/station's code/controllers/subsystem.dm.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T } = rt;


rt.type(11, "/datum/controller/subsystem", "/datum/controller", {
	init_order: 0,
	wait: 20,
	priority: 50,
	flags: 0,
	can_fire: 1,
	last_fire: 0,
	next_fire: 0,
	cost: 0,
	tick_usage: 0,
	tick_overrun: 0,
	state: 0,
	paused_ticks: 0,
	paused_tick_usage: null,
	ticks: 1,
	times_fired: 0,
	queued_time: 0,
	queued_priority: null,
	queue_next: null,
	queue_prev: null,
	runlevels: 14,
	name: "fire coderbus",
	beat: 0,
	beat_spread: 1,
	beat_rounds: 0,
	beat_turned: 0,
	beat_last: null,
	beat_prev: null,
}, { global: { failure_strikes: 617 } });

// tg_js (smooth-ticks): a subsystem with a beat (deciseconds) fires every tick (SS_TICKER, wait 1) but runs each
// thing once per beat, at that thing's own moment in the beat, so mobs and objects no longer all act in the same tick.
// Moments are spread by the golden ratio, so any number of things stays even. beat_rounds counts whole beats (what
// times_fired meant before); beat_turned is 1 on the fire that starts a new beat. beat_spread 0 puts every moment at
// the beat's start: tg's shared beat.
const beatPhases = new WeakMap();
let beatNext = 0;
function beatPhase(thing: any) {
	if (!thing || typeof thing !== "object") return 0;
	let p = beatPhases.get(thing);
	if (p === undefined) { p = (beatNext++ * 0.6180339887) % 1; beatPhases.set(thing, p); }
	return p;
}
// Whether a moment (0..1 of the beat) falls in the game-time window (from, to], in beats.
function beatDue(phase: number, from: number, to: number) {
	if (to - from >= 1) return true;
	const k = Math.floor(to - phase);
	return k + phase > from;
}

// The things of L due this fire (call once per fresh, not resumed, fire); sets beat_rounds and beat_turned.
rt.def("/datum/controller/subsystem/proc/beat_take", function beat_take(f: Frame, L: Value) {
	let thing: Value = null;
	let now: Value = rt.worldTime(f);
	this.beat_prev = this.beat_last === null ? now - 0.001 : this.beat_last;
	this.beat_last = now;
	let from: Value = this.beat_prev / this.beat;
	let to: Value = now / this.beat;
	this.beat_rounds = Math.floor(to);
	this.beat_turned = Math.floor(to) > Math.floor(from) ? 1 : 0;
	if (!this.beat_spread) return this.beat_turned ? L.Copy() : list();
	let out: Value = list();
	for (thing of each(L)) {
		if (beatDue(beatPhase(thing), from, to)) out += thing;
	}
	return out;
});

// The things of L due at another beat (deciseconds) over the same stretch of game time as this fire's beat_take.
rt.def("/datum/controller/subsystem/proc/beat_take_also", function beat_take_also(f: Frame, L: Value, beat: Value) {
	let thing: Value = null;
	let from: Value = this.beat_prev / beat;
	let to: Value = this.beat_last / beat;
	let out: Value = list();
	for (thing of each(L)) {
		if (beatDue(beatPhase(thing), from, to)) out += thing;
	}
	return out;
});

// subsystem.dm:50
rt.def("/datum/controller/subsystem/proc/ignite", function* ignite(f: Frame, resumed: Value) {
	resumed ??= 0;
	f.dot = SS_SLEEPING;
	yield* this.fire(resumed);
	f.dot = this.state;
	if (this.state == SS_SLEEPING) {
		this.state = SS_IDLE;
	}
	if (this.state != SS_PAUSING) return f.dot;
	let QT: Value = this.queued_time;
	this.enqueue();
	this.state = SS_PAUSED;
	this.queued_time = QT;
	return f.dot;
}, true, { waitfor: false });

// subsystem.dm:64
rt.def("/datum/controller/subsystem/proc/fire", function fire(f: Frame, resumed: Value) {
	resumed ??= 0;
	(rt.modSrcVar(f, "flags", SS_NO_FIRE, rt.bitOr));
	rt.throw_(f, new_(T("/exception"), `Subsystem ${this}(${this.type}) does not fire() but did not set the SS_NO_FIRE flag. Please add the SS_NO_FIRE flag to any subsystem that doesn't fire so it doesn't get added to the processing list and waste cpu.`, "code/controllers/subsystem.dm", 65));
	return f.dot;
});

// subsystem.dm:68
rt.def("/datum/controller/subsystem/proc/Destroy", function Destroy(f: Frame) {
	this.dequeue();
	this.can_fire = 0;
	(rt.modSrcVar(f, "flags", SS_NO_FIRE, rt.bitOr));
	GLOB.Master.subsystems -= this;
	return f.dot;
});

// subsystem.dm:78
rt.def("/datum/controller/subsystem/proc/enqueue", function enqueue(f: Frame) {
	let queue_node_priority: Value = null;
	let queue_node_flags: Value = null;
	let SS_priority: Value = this.priority;
	let SS_flags: Value = this.flags;
	let queue_node: Value = GLOB.Master.queue_head;
	while (queue_node) {
		queue_node_priority = queue_node.queued_priority;
		blk57: {
			if (rt.bitAnd((queue_node_flags = queue_node.flags), SS_TICKER)) {
				if (!rt.bitAnd(SS_flags, SS_TICKER)) {
					break blk57;
				}
				if (queue_node_priority < SS_priority) {
					break;
				}
			} else if (rt.bitAnd(queue_node_flags, SS_BACKGROUND)) {
				if (!rt.bitAnd(SS_flags, SS_BACKGROUND)) {
					break;
				}
				if (queue_node_priority < SS_priority) {
					break;
				}
			} else if (!rt.bitAnd(SS_flags, SS_BACKGROUND)) {
				if (rt.bitAnd(SS_flags, SS_TICKER)) {
					break;
				}
				if (queue_node_priority < SS_priority) {
					break;
				}
			}
		}
		queue_node = queue_node.queue_next;
	}
	this.queued_time = rt.worldTime(f);
	this.queued_priority = SS_priority;
	this.state = SS_QUEUED;
	if (rt.bitAnd(SS_flags, SS_BACKGROUND)) {
		GLOB.Master.queue_priority_count_bg += SS_priority;
	} else {
		GLOB.Master.queue_priority_count += SS_priority;
	}
	this.queue_next = queue_node;
	if (!queue_node) {
		this.queue_prev = GLOB.Master.queue_tail;
		if (GLOB.Master.queue_tail) {
			GLOB.Master.queue_tail.queue_next = this;
		} else {
			GLOB.Master.queue_head = this;
		}
		GLOB.Master.queue_tail = this;
	} else if (queue_node == GLOB.Master.queue_head) {
		GLOB.Master.queue_head.queue_prev = this;
		GLOB.Master.queue_head = this;
		this.queue_prev = null;
	} else {
		queue_node.queue_prev.queue_next = this;
		this.queue_prev = queue_node.queue_prev;
		queue_node.queue_prev = this;
	}
	return f.dot;
});

// subsystem.dm:140
rt.def("/datum/controller/subsystem/proc/dequeue", function dequeue(f: Frame) {
	if (this.queue_next) {
		this.queue_next.queue_prev = this.queue_prev;
	}
	if (this.queue_prev) {
		this.queue_prev.queue_next = this.queue_next;
	}
	if (this == GLOB.Master.queue_tail) {
		GLOB.Master.queue_tail = this.queue_prev;
	}
	if (this == GLOB.Master.queue_head) {
		GLOB.Master.queue_head = this.queue_next;
	}
	this.queued_time = 0;
	if (this.state != SS_QUEUED) return f.dot;
	this.state = SS_IDLE;
	return f.dot;
});

// subsystem.dm:151
rt.def("/datum/controller/subsystem/proc/pause", function pause(f: Frame) {
	f.dot = 1;
	if (this.state === SS_RUNNING) {
		this.state = SS_PAUSED;
	} else if (this.state === SS_SLEEPING) {
		this.state = SS_PAUSING;
	}
	return f.dot;
});

// subsystem.dm:160
rt.def("/datum/controller/subsystem/proc/Initialize", function Initialize(f: Frame, start_timeofday: Value) {
	let $2: any;
	let timeofday: any = rt.world().timeofday;
	if (GLOB.rollovercheck_last_timeofday != rt.world().timeofday) {
		$2 = update_midnight_rollover();
	} else {
		$2 = GLOB.midnight_rollovers;
	}
	let time: Value = (timeofday + 864000 * $2 - start_timeofday) / 10;
	let msg: Value = `Initialized ${this.name} subsystem within ${time} second${time == 1 ? "" : "s"}!`;
	to_chat(rt.world(), `<span class='boldannounce'>${msg}</span>`);
	log_world(msg);
	return time;
});

// subsystem.dm:168
rt.def("/datum/controller/subsystem/proc/stat_entry", function* stat_entry(f: Frame, msg: Value) {
	if (!this.statclick) {
		this.statclick = (yield* new_(T("/obj/effect/statclick/debug"), null, "Initializing...", this));
	}
	if (this.can_fire && !rt.isIn(f, SS_NO_FIRE, this.flags)) {
		msg = `${round(this.cost, 1)}ms|${round(this.tick_usage, 1)}%(${round(this.tick_overrun, 1)}%)|${round(this.ticks, 0.1)}\t${msg}`;
	} else {
		msg = `OFFLINE\t${msg}`;
	}
	let title: Value = this.name;
	if (this.can_fire) {
		title = `[${this.state_letter()}]${title}`;
	}
	stat(title, (yield* this.statclick.update(msg)));
	return f.dot;
}, true);

// subsystem.dm:185
rt.def("/datum/controller/subsystem/proc/state_letter", function state_letter(f: Frame) {
	if (this.state === SS_RUNNING) {
		f.dot = "R";
	} else if (this.state === SS_QUEUED) {
		f.dot = "Q";
	} else if (this.state === SS_PAUSED || this.state === SS_PAUSING) {
		f.dot = "P";
	} else if (this.state === SS_SLEEPING) {
		f.dot = "S";
	} else if (this.state === SS_IDLE) {
		f.dot = "  ";
	}
	return f.dot;
});

// subsystem.dm:200
rt.def("/datum/controller/subsystem/proc/postpone", function postpone(f: Frame, cycles: Value) {
	cycles ??= 1;
	if (!(this.next_fire - rt.worldTime(f) < this.wait)) return f.dot;
	this.next_fire += this.wait * cycles;
	return f.dot;
});

// subsystem.dm:208
rt.def("/datum/controller/subsystem/proc/vv_edit_var", function vv_edit_var(f: Frame, var_name: Value, var_value: Value) {
	if (var_name === "can_fire") {
		if (var_value) {
			this.next_fire = rt.worldTime(f) + this.wait;
		}
	} else if (var_name === "queued_priority") {
		return 0;
	}
	f.dot = parent_proc();
	return f.dot;
}, false);
