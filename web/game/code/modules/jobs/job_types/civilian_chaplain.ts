// Based on /tg/station's code/modules/jobs/job_types/civilian_chaplain.dm.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T } = rt;


rt.type(2757, "/datum/job/chaplain", "/datum/job", {
	title: "Chaplain",
	flag: 1024,
	department_head: null,
	department_flag: 4,
	faction: "Station",
	total_positions: 1,
	spawn_positions: 1,
	supervisors: "the head of personnel",
	selection_color: "#dddddd",
	outfit: rt.typePath("/datum/outfit/job/chaplain"),
	access: null,
	minimal_access: null,
});

// civilian_chaplain.dm:8
rt.def("/datum/job/chaplain/proc/<init>", function _init_(f: Frame) {
	parent_proc();
	this.department_head = list("Head of Personnel");
	this.access = list(6, 22, 27, 46);
	this.minimal_access = list(6, 22, 27, 46);
	return f.dot;
});

// civilian_chaplain.dm:22
rt.def("/datum/job/chaplain/proc/after_spawn", function* after_spawn(f: Frame, H: Value, M: Value) {
	let nrt: Value = null;
	let N: Value = null;
	if (H.mind) {
		H.mind.isholy = 1;
	}
	let B: Value = (yield* new_(T("/obj/item/weapon/storage/book/bible/booze")));
	if (GLOB.SSreligion.religion) {
		B.deity_name = GLOB.SSreligion.deity;
		B.name = GLOB.SSreligion.bible_name;
		B.icon_state = GLOB.SSreligion.bible_icon_state;
		B.item_state = GLOB.SSreligion.bible_item_state;
		to_chat(H, `There is already an established religion onboard the station. You are an acolyte of ${GLOB.SSreligion.deity}. Defer to the Chaplain.`);
		yield* H.equip_to_slot_or_del(B, slot_in_backpack);
		nrt = (GLOB.SSreligion.holy_weapon_type || T("/obj/item/weapon/nullrod"));
		N = (yield* new_(nrt, H));
		yield* H.equip_to_slot_or_del(N, slot_in_backpack);
		return f.dot;
	}
	let new_religion: Value = "Christianity";
	if (M.client && rt.index(M.client.prefs.custom_names, "religion")) {
		new_religion = rt.index(M.client.prefs.custom_names, "religion");
	}
	let new_deity: Value = "Space Jesus";
	if (M.client && rt.index(M.client.prefs.custom_names, "deity")) {
		new_deity = rt.index(M.client.prefs.custom_names, "deity");
	}
	B.deity_name = new_deity;
	const lowered = lowertext(new_religion);
	if (lowered === "christianity") {
		B.name = pick("The Holy Bible", "The Dead Sea Scrolls");
	} else if (lowered === "satanism") {
		B.name = "The Unholy Bible";
	} else if (lowered === "cthulu") {
		B.name = "The Necronomicon";
	} else if (lowered === "islam") {
		B.name = "Quran";
	} else if (lowered === "scientology") {
		B.name = pick("The Biography of L. Ron Hubbard", "Dianetics");
	} else if (lowered === "chaos") {
		B.name = "The Book of Lorgar";
	} else if (lowered === "imperium") {
		B.name = "Uplifting Primer";
	} else if (lowered === "toolboxia") {
		B.name = "Toolbox Manifesto";
	} else if (lowered === "homosexuality") {
		B.name = "Guys Gone Wild";
	} else if (lowered === "lol" || lowered === "wtf" || lowered === "gay" || lowered === "penis" || lowered === "ass" || lowered === "poo" || lowered === "badmin" || lowered === "shitmin" || lowered === "deadmin" || lowered === "cock" || lowered === "cocks" || lowered === "meme" || lowered === "memes") {
		B.name = pick("Woodys Got Wood: The Aftermath", "War of the Cocks", "Sweet Bro and Hella Jef: Expanded Edition");
		H.setBrainLoss(100);
	} else if (lowered === "science") {
		B.name = pick("Principle of Relativity", "Quantum Enigma: Physics Encounters Consciousness", "Programming the Universe", "Quantum Physics and Theology", "String Theory for Dummies", "How To: Build Your Own Warp Drive", "The Mysteries of Bluespace", "Playing God: Collector's Edition");
	} else {
		B.name = `The Holy Book of ${new_religion}`;
	}
	if (GLOB.SSreligion) {
		GLOB.SSreligion.religion = new_religion;
		GLOB.SSreligion.bible_name = B.name;
		GLOB.SSreligion.deity = B.deity_name;
	}
	yield* H.equip_to_slot_or_del(B, slot_in_backpack);
	return f.dot;
}, true);

rt.type(700, "/datum/outfit/job/chaplain", "/datum/outfit/job", {
	name: "Chaplain",
	jobtype: rt.typePath("/datum/job/chaplain"),
	belt: rt.typePath("/obj/item/device/pda/chaplain"),
	uniform: rt.typePath("/obj/item/clothing/under/rank/chaplain"),
	backpack_contents: null,
	accessory: rt.typePath("/obj/item/clothing/accessory/pocketprotector/cosmetology"),
	backpack: rt.typePath("/obj/item/weapon/storage/backpack/cultpack"),
	satchel: rt.typePath("/obj/item/weapon/storage/backpack/cultpack"),
});

// civilian_chaplain.dm:94
rt.def("/datum/outfit/job/chaplain/proc/<init>", function _init_(f: Frame) {
	parent_proc();
	this.backpack_contents = rt.alist(f, [T("/obj/item/device/camera/spooky"), 1]);
	return f.dot;
});
