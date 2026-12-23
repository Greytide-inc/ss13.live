// Based on /tg/station's code/controllers/subsystem/npcpool.dm.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T } = rt;


rt.type(31, "/datum/controller/subsystem/npcpool", "/datum/controller/subsystem", {
	canBeUsed: null,
	needsDelegate: null,
	needsAssistant: null,
	processing: null,
	currentrun: null,
	stage: null,
	z_has_client: null,
	name: "NPC Pool",
	flags: 85, // tg_js: + SS_TICKER, wait 1, beat 20 (smooth-ticks, subsystem.ts beat_take); tg: 69, wait 20
	wait: 1,
	beat: 20,
	quick_beat: 5, // tg_js (smooth-ticks): idle hostile mobs look for a target this often (quick_think); 0 = off
	quickrun: null,
	priority: 20,
	runlevels: 12,
});

// npcpool.dm:6
rt.def("/datum/controller/subsystem/npcpool/proc/New", function* New(f: Frame) {
	if (GLOB.SSnpcpool != this) {
		if (rt.istype(GLOB.SSnpcpool, T("/datum/controller/subsystem/npcpool"))) {
			yield* this.Recover();
			yield* qdel(GLOB.SSnpcpool);
		}
		GLOB.SSnpcpool = this;
	}
	this.PreInit();
	return f.dot;
}, true);

// npcpool.dm:12
rt.def("/datum/controller/subsystem/npcpool/proc/<init>", function _init_(f: Frame) {
	parent_proc();
	this.canBeUsed = list();

	this.needsDelegate = list();

	this.needsAssistant = list();

	this.processing = list();

	this.currentrun = list();

	this.z_has_client = list();
	return f.dot;
});

// npcpool.dm:22
rt.def("/datum/controller/subsystem/npcpool/proc/stat_entry", function* stat_entry(f: Frame) {
	yield* parent_proc(`NPCS:${rt.len(f, this.processing)}|D:${rt.len(f, this.needsDelegate)}|A:${rt.len(f, this.needsAssistant)}|U:${rt.len(f, this.canBeUsed)}`);
	return f.dot;
}, true);

// npcpool.dm:25
rt.def("/datum/controller/subsystem/npcpool/proc/stop_processing", function stop_processing(f: Frame, I: Value) {
	this.processing -= I;
	this.currentrun -= I;
	this.needsDelegate -= I;
	this.canBeUsed -= I;
	this.needsAssistant -= I;
	return f.dot;
});

// npcpool.dm:32
rt.def("/datum/controller/subsystem/npcpool/proc/npc_z_asleep", function npc_z_asleep(f: Frame, H: Value) {
	let _T: Value = null;
	if (H.target) {
		return 0;
	}
	if (!(_T = rt.getStep(f, H, 0))) {
		return 0;
	}
	return (!rt.index(this.z_has_client, `${_T.z}`) ? 1 : 0);
});

// npcpool.dm:48
rt.def("/datum/controller/subsystem/npcpool/proc/fire", function fire(f: Frame, resumed: Value) {
	let C: Value = null;
	let _T: Value = null;
	let SA: Value = null;
	let thing: Value = null;
	let checkInRange: Value = null;
	let check: Value = null;
	let candidate: Value = null;
	let helpProb: Value = null;
	let chfac: Value = null;
	let canfac: Value = null;
	let facCount: Value = null;
	let C_8: Value = null;
	let $0: any;
	resumed ??= 0;
	if (!resumed) {
		this.currentrun = this.beat_take(GLOB.simple_animals);
		this.quickrun = this.quick_beat ? this.beat_take_also(GLOB.simple_animals, this.quick_beat) : list();
		this.stage = 0;
		this.z_has_client.len = 0;
		for (C of each(GLOB.clients, T("/client"))) {
			if (_T = rt.getStep(f, C.mob, 0)) {
				rt.setAt(this.z_has_client, `${_T.z}`, 1);
			}
			if (C.eye && C.eye != C.mob) {
				if (_T = rt.getStep(f, C.eye, 0)) {
					rt.setAt(this.z_has_client, `${_T.z}`, 1);
				}
			}
		}
	}
	let currentrun: Value = this.currentrun;
	if (this.stage == 0) {
		for (SA of each(this.quickrun)) { // a few a tick, each a target search: no pause needed
			if (SA && !SA.ckey && SA.stat != 2) SA.quick_think();
		}
		this.quickrun.len = 0;
		while (rt.len(f, currentrun)) {
			SA = rt.index(currentrun, rt.len(f, currentrun));
			--currentrun.len;
			// tg bug fix: a mob hard-deleted while this run was paused leaves a null in the copy (null.ckey runtime).
			if (!SA) {
				continue;
			}
			if (!SA.ckey &&!(rt.istype(SA, T("/mob/living/simple_animal/hostile")) && this.npc_z_asleep(SA))) {
				if (SA.stat != 2) {
					SA.handle_automated_movement();
				}
				if (SA.stat != 2) {
					SA.handle_automated_action();
				}
				if (SA.stat != 2) {
					SA.handle_automated_speech();
				}
			}
			if (rt.tickUsage(f) > GLOB.current_ticklimit || this.state != 2 ? this.pause() : 0) {
				return f.dot;
			}
		}
		// tg_js (smooth-ticks): the interactive humans' stages keep tg's one run per beat, in slot 0
		if (!this.beat_turned) return f.dot;
		this.stage = 1;
		currentrun = this.processing.Copy();
		this.currentrun = currentrun;
	}
	let canBeUsed: Value = this.canBeUsed;
	if (this.stage == 1) {
		while (rt.len(f, currentrun)) {
			thing = rt.index(currentrun, rt.len(f, currentrun));
			--currentrun.len;
			thing.InteractiveProcess();
			checkInRange = view(MAX_RANGE_FIND, thing);
			if (thing.IsDeadOrIncap(0) || !rt.locateIn(f, thing.TARGET, checkInRange)) {
				this.needsDelegate += thing;
			} else if (rt.bitAnd(thing.doing, FIGHTING)) {
				this.needsAssistant += thing;
			} else {
				canBeUsed += thing;
			}
			if (rt.tickUsage(f) > GLOB.current_ticklimit || this.state != 2 ? this.pause() : 0) {
				return f.dot;
			}
		}
		this.stage = 2;
		currentrun = this.needsDelegate;
		this.currentrun = currentrun;
	}
	if (this.stage == 2) {
		while (rt.len(f, currentrun) && rt.len(f, canBeUsed)) {
			check = rt.index(currentrun, rt.len(f, currentrun));
			candidate = rt.index(canBeUsed, rt.len(f, canBeUsed));
			--currentrun.len;
			helpProb = 0;
			chfac = check.faction;
			canfac = candidate.faction;
			facCount = rt.length(chfac) * rt.length(canfac);
			C_8 = null;
			for (C_8 of each(chfac)) {
				if (rt.isIn(f, C_8, canfac)) {
					if ((helpProb = min(100, helpProb + 25)) >= 100) {
						break;
					}
				}
			}
			if (facCount == 1 && helpProb) {
				helpProb = 100;
			}
			if (prob(helpProb) && candidate.takeDelegate(check)) {
				--canBeUsed.len;
				candidate.eye_color = "red";
				candidate.update_icons();
			}
			if (rt.tickUsage(f) > GLOB.current_ticklimit || this.state != 2 ? this.pause() : 0) {
				return f.dot;
			}
		}
		this.stage = 3;
		currentrun = this.needsAssistant;
		this.currentrun = currentrun;
	}
	while (rt.len(f, currentrun) && rt.len(f, canBeUsed)) {
		check = rt.index(currentrun, rt.len(f, currentrun));
		candidate = rt.index(canBeUsed, rt.len(f, canBeUsed));
		--currentrun.len;
		helpProb = 0;
		chfac = check.faction;
		canfac = candidate.faction;
		facCount = rt.length(chfac) * rt.length(canfac);
		C_8 = null;
		for (C_8 of each(chfac)) {
			if (rt.isIn(f, C_8, canfac)) {
				if ((helpProb = min(100, helpProb + 25)) >= 100) {
					break;
				}
			}
		}
		if (facCount == 1 && helpProb) {
			helpProb = 100;
		}
		if (prob(helpProb) && candidate.takeDelegate(check, 0)) {
			--canBeUsed.len;
			candidate.eye_color = "yellow";
			candidate.update_icons();
		}
		$0 = (!rt.len(f, currentrun) ? 1 : 0);
		if (!$0) {
			if (rt.tickUsage(f) > GLOB.current_ticklimit || this.state != 2) {
				$0 = this.pause();
			} else {
				$0 = 0;
			}
		}
		if ($0) {
			return f.dot;
		}
	}
	return f.dot;
});
