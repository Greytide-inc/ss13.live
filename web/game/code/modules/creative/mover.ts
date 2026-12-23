// tg_js: Creative's move tool (creative-mode-2.md step 9). Not from tg.
// The move button on the right column turns it on and off. While on it is the client's click_intercept (as the menus are, menus.ts):
// a click on a mob or object picks it (a yellow corner box, an image only its player sees) and three little buttons float above it:
// move, turn, delete. Dragging a picked thing (or anything) onto another tile moves it and everything picked with it; the move button
// does the same with a click on the tile after it. Dragging from one floor tile to another picks everything in that box.
// Ctrl+click adds or takes away one thing. A click on empty floor, or a right-click, lets go; a right-click with nothing picked turns
// the tool off. A wall can be picked too: delete turns it back into floor. Drags reach it through client/MouseDrop (Types/Client.ts).
// While the button is still held (client/MouseDrag), dragged things move along with the pointer and a floor drag keeps a box; the page
// draws that box and sharp copies of the three little buttons over the map (outputs to "creative:box" and "creative:gizmos",
// worker/index.html): the buttons' sprites stay underneath, for the page's clicks to find.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T } = rt;

const MOVER = "/datum/creative_mover", GIZMO = "/obj/effect/creative_gizmo", MARK = "/image", FLOOR = "/turf/open/indestructible/creative";
const BUTTON = "/obj/screen/ghost/creative_move"; // the types this file names (T(NAME), as menus.ts does)
const ACTIONS = ["move", "turn", "delete"]; // the little buttons, left to right
const BOX_MAX = 400; // a box pick takes at most this many things

/** The client's move tool, made on first use (kept in GLOB.creative_movers). */
rt.def("/proc/creative_mover_of", function* creative_mover_of(f: Frame, C: Value) {
	let M: Value = null;
	if (!C) return null;
	for (M of each(GLOB.creative_movers)) {
		if (M.holder == C) return M;
	}
	M = yield* new_(T(MOVER));
	M.holder = C;
	M.picked = rt.list();
	M.marks = rt.list();
	M.gizmos = rt.list();
	GLOB.creative_movers += M;
	return M;
}, true);

rt.type("/datum/creative_mover", "/datum", {
	holder: null, // the client
	on: 0,
	picked: null, // the picked things
	marks: null, // their yellow boxes (images in the client's images)
	gizmos: null, // the three little buttons
	moving: 0, // the move button was pressed: the next floor click moves the picked things there
	dragged: 0, // things moved during this held drag: the release (a click on the dragged thing) keeps them picked
	box: "", // the floor drag's box, "x1,y1,x2,y2", while the button is held
	gizmo_at: "", // the tile of the little buttons, "x,y" ("" none)
});

// Tells the page (worker/index.html) the box or the little buttons' tile.
rt.def("/datum/creative_mover/proc/tell_page", function tell_page(f: Frame, control: Value, text: Value) {
	if (this.holder) rt.op(f, "OutputControl", [], [this.holder, text, control], false);
	return 1;
});

rt.def("/datum/creative_mover/proc/set_box", function set_box(f: Frame, text: Value) {
	if (this.box == text) return 0;
	this.box = text;
	this.tell_page("creative:box", text);
	return 1;
});

rt.def("/datum/creative_mover/proc/turn_on", function* turn_on(f: Frame) {
	const C: Value = this.holder;
	const was: Value = C.click_intercept;
	if (was && was !== this && hascall(was, "quit")) yield* was.quit(); // tg's build mode
	if (was && was !== this && hascall(was, "stop_placing")) yield* was.stop_placing(); // a menu that is placing
	C.click_intercept = this;
	C.show_popup_menus = 0;
	this.on = 1;
	to_chat(C, "<span class='notice'>Move tool on: click a mob or object to pick it, drag to move, drag across the floor to pick many. Right-click to let go.</span>");
	return 1;
}, true);

// Turning off (also when a menu starts placing: menus.ts start_placing calls stop_placing).
rt.def("/datum/creative_mover/proc/stop_placing", function* stop_placing(f: Frame) {
	const C: Value = this.holder;
	yield* this.let_go();
	this.set_box("");
	this.dragged = 0;
	this.on = 0;
	if (C && C.click_intercept === this) {
		C.click_intercept = null;
		C.show_popup_menus = 1;
	}
	yield* creative_update_mover_button(C);
	return 1;
}, true);

// What can be picked: mobs and objects on the map (not the player's own mob, the little buttons, or things without a tile), and walls.
rt.def("/datum/creative_mover/proc/can_pick", function can_pick(f: Frame, A: Value) {
	if (!A || A.gc_destroyed || A === this.holder.mob) return 0;
	if (this.gizmos.Find(A)) return 0;
	if (isturf(A)) return A.density ? 1 : 0; // a wall
	if (!ismob(A) && !isobj(A)) return 0;
	return isturf(A.loc) ? 1 : 0;
});

rt.def("/datum/creative_mover/proc/pick_thing", function* pick_thing(f: Frame, A: Value) {
	const C: Value = this.holder;
	if (!this.can_pick(A) || this.picked.Find(A)) return 0;
	this.picked += A;
	const I: Value = yield* new_(T(MARK), rt.rsc("icons/mob/screen_ghost.dmi"), A, "creative_select", 30);
	I.mouse_opacity = 0;
	I.appearance_flags = 2; // RESET_COLOR: not tinted with the thing
	this.marks += I;
	C.images += I;
	return 1;
}, true);

rt.def("/datum/creative_mover/proc/unpick_thing", function* unpick_thing(f: Frame, A: Value) {
	let I: Value = null;
	if (!this.picked.Find(A)) return 0;
	this.picked -= A;
	for (I of each(this.marks)) {
		if (I.loc !== A) continue;
		this.marks -= I;
		if (this.holder) this.holder.images -= I;
	}
	return 1;
}, true);

// The tile of the first picked thing still there (the move button and click-to-move measure from it), or null.
rt.def("/datum/creative_mover/proc/first_tile", function first_tile(f: Frame) {
	let A: Value = null;
	for (A of each(this.picked)) {
		if (A && !A.gc_destroyed) return isturf(A) ? A : A.loc;
	}
	return null;
});

rt.def("/datum/creative_mover/proc/let_go", function* let_go(f: Frame) {
	let A: Value = null;
	for (A of each(this.picked)) {
		yield* this.unpick_thing(A);
	}
	yield* this.place_gizmos();
	this.moving = 0;
	return 1;
}, true);

// The little buttons float over the first picked thing that is still there (none when nothing is picked).
rt.def("/datum/creative_mover/proc/place_gizmos", function* place_gizmos(f: Frame) {
	let A: Value = null;
	let G: Value = null;
	let at: Value = null;
	for (A of each(this.picked)) {
		if (A && !A.gc_destroyed) {
			at = isturf(A) ? A : A.loc;
			break;
		}
	}
	if (!at) {
		for (G of each(this.gizmos)) {
			yield* qdel(G);
		}
		this.gizmos = rt.list();
		if (this.gizmo_at) this.tell_page("creative:gizmos", (this.gizmo_at = ""));
		return 0;
	}
	if (!rt.len(f, this.gizmos)) {
		for (let i = 0; i < 3; i++) {
			G = yield* new_(T(GIZMO), at);
			G.action = ACTIONS[i];
			G.icon_state = `creative_gizmo_${ACTIONS[i]}`;
			G.name = ACTIONS[i];
			G.pixel_x = (i - 1) * 13;
			this.gizmos += G;
		}
	}
	for (G of each(this.gizmos)) {
		if (G.loc !== at) yield* G.forceMove(at);
	}
	const where = `${at.x},${at.y}`;
	if (this.gizmo_at != where) this.tell_page("creative:gizmos", (this.gizmo_at = where));
	return 1;
}, true);

// Moves every picked thing that can move by the step from `from` to `to` (two tiles); walls stay.
rt.def("/datum/creative_mover/proc/move_by", function* move_by(f: Frame, from: Value, to: Value) {
	let A: Value = null;
	let dest: Value = null;
	if (!from || !to) return 0;
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	if (!dx && !dy) return 0;
	for (A of each(this.picked)) {
		if (!A || A.gc_destroyed || isturf(A) || !isturf(A.loc)) continue;
		if ((dest = rt.locate(A.x + dx, A.y + dy, A.z))) yield* A.forceMove(dest);
	}
	this.moving = 0;
	yield* this.place_gizmos();
	return 1;
}, true);

rt.def("/datum/creative_mover/proc/turn_picked", function* turn_picked(f: Frame) {
	let A: Value = null;
	for (A of each(this.picked)) {
		if (A && !A.gc_destroyed && !isturf(A)) yield* A.setDir(turn(A.dir, -90));
	}
	return 1;
}, true);

// Delete: things are deleted; a wall becomes the floor under it (the creative floor there, plating on a station map, else the wall's own base).
rt.def("/datum/creative_mover/proc/delete_picked", function* delete_picked(f: Frame) {
	let A: Value = null;
	const gone: Value = yield* this.picked.Copy();
	yield* this.let_go();
	for (A of each(gone)) {
		if (!A || A.gc_destroyed) continue;
		if (isturf(A)) yield* A.ChangeTurf(creative_off_floor(A) ? A.baseturf : T(is_creative_floor() ? FLOOR : "/turf/open/floor/plating"));
		else yield* qdel(A);
	}
	return 1;
}, true);

// Clicks while the tool is on (true: the click is used). Shift, alt and middle clicks do what they always do.
rt.def("/datum/creative_mover/proc/InterceptClickOn", function* InterceptClickOn(f: Frame, user: Value, params: Value, object: Value) {
	const pa: Value = params2list(params);
	if (pa.Find("right")) {
		if (rt.len(f, this.picked)) yield* this.let_go();
		else yield* this.stop_placing();
		return 1;
	}
	if (pa.Find("shift") || pa.Find("alt") || pa.Find("middle")) return 0;
	this.set_box("");
	if (this.dragged) { // the release of a held drag, on the dragged thing (it moved under the pointer): it stays picked
		this.dragged = 0;
		return 1;
	}
	if (this.gizmos.Find(object)) {
		if (object.action == "move") this.moving = 1;
		else if (object.action == "turn") yield* this.turn_picked();
		else if (object.action == "delete") yield* this.delete_picked();
		return 1;
	}
	if (this.moving && rt.len(f, this.picked)) {
		let here: Value = object;
		while (here && !isturf(here)) here = here.loc;
		yield* this.move_by(this.first_tile(), here);
		return 1;
	}
	if (pa.Find("ctrl")) {
		if (this.picked.Find(object)) yield* this.unpick_thing(object);
		else yield* this.pick_thing(object);
	} else {
		yield* this.let_go();
		yield* this.pick_thing(object);
	}
	yield* this.place_gizmos();
	return 1;
}, true);

// Drags while the tool is on (client/MouseDrop asks first; true: used). A picked thing, the move button or any thing dragged onto a tile
// moves there with everything picked; a drag from floor to floor picks everything in that box.
rt.def("/datum/creative_mover/proc/InterceptMouseDrop", function* InterceptMouseDrop(f: Frame, src_object: Value, over_object: Value, over_location: Value) {
	let A: Value = null;
	let B: Value = null;
	let here: Value = over_location || over_object;
	while (here && !isturf(here)) here = here.loc;
	this.set_box("");
	this.dragged = 0;
	if (!here || !src_object) return 1;
	if (this.gizmos.Find(src_object)) {
		if (src_object.action == "move") yield* this.move_by(this.first_tile(), here);
		return 1;
	}
	if (isturf(src_object) && !this.can_pick(src_object)) { // a box from floor to floor
		yield* this.let_go();
		const x1 = Math.min(src_object.x, here.x), x2 = Math.max(src_object.x, here.x), y1 = Math.min(src_object.y, here.y), y2 = Math.max(src_object.y, here.y);
		let n = 0;
		for (A of each(block(rt.locate(x1, y1, here.z), rt.locate(x2, y2, here.z)))) {
			for (B of each(A.contents)) {
				if (n < BOX_MAX && (yield* this.pick_thing(B))) n++;
			}
		}
		yield* this.place_gizmos();
		return 1;
	}
	if (!this.can_pick(src_object) || isturf(src_object)) return 1;
	if (!this.picked.Find(src_object)) {
		yield* this.let_go();
		yield* this.pick_thing(src_object);
	}
	yield* this.move_by(src_object.loc, here);
	return 1;
}, true);

// A press starts a new drag (a release off the map sent no click to end the last one).
rt.def("/datum/creative_mover/proc/InterceptMouseDown", function InterceptMouseDown(f: Frame, object: Value) {
	this.dragged = 0;
	this.set_box("");
	return 0;
});

// The button still held over over_object (client/MouseDrag asks first; true: used): what a drop there would move moves there now,
// and a drag from floor to floor shows its box (the drop picks what is in it).
rt.def("/datum/creative_mover/proc/InterceptMouseDrag", function* InterceptMouseDrag(f: Frame, src_object: Value, over_object: Value, over_location: Value) {
	let here: Value = over_location || over_object;
	while (here && !isturf(here)) here = here.loc;
	if (!here || !src_object) return 1;
	if (this.gizmos.Find(src_object)) {
		if (src_object.action == "move" && (yield* this.move_by(this.first_tile(), here))) this.dragged = 1;
		return 1;
	}
	if (isturf(src_object) && !this.can_pick(src_object)) {
		if (src_object.z == here.z) this.set_box(`${Math.min(src_object.x, here.x)},${Math.min(src_object.y, here.y)},${Math.max(src_object.x, here.x)},${Math.max(src_object.y, here.y)}`);
		return 1;
	}
	if (!this.can_pick(src_object) || isturf(src_object) || !isturf(src_object.loc)) return 1;
	if (!this.picked.Find(src_object)) {
		yield* this.let_go();
		yield* this.pick_thing(src_object);
	}
	if (yield* this.move_by(src_object.loc, here)) this.dragged = 1;
	return 1;
}, true);

// The little buttons: things on the map (so a click or drag finds them where they are drawn), drawn above everything.
rt.type("/obj/effect/creative_gizmo", "/obj/effect", {
	name: "button",
	icon: rt.rsc("icons/mob/screen_ghost.dmi"),
	icon_state: "creative_gizmo_move",
	layer: 30,
	pixel_y: 20,
	anchored: 1,
	action: "move",
});

rt.type("/obj/screen/ghost/creative_move", "/obj/screen/ghost", { name: "Move tool", icon_state: "creative_move" });
rt.def("/obj/screen/ghost/creative_move/proc/Click", function* Click(f: Frame) {
	const C: Value = f.usr ? f.usr.client : null;
	if (!C || !C.holder) {
		to_chat(f.usr, "<span class='warning'>Only admins can use this.</span>");
		return f.dot;
	}
	const M: Value = yield* creative_mover_of(C);
	if (M.on) yield* M.stop_placing();
	else yield* M.turn_on();
	yield* creative_update_mover_button(C);
	return f.dot;
}, true);

// The button shows yellow arrows while the tool is on.
rt.def("/proc/creative_update_mover_button", function* creative_update_mover_button(f: Frame, C: Value) {
	let B: Value = null;
	if (!C) return 0;
	const M: Value = yield* creative_mover_of(C);
	for (B of each(C.screen, T(BUTTON))) {
		B.icon_state = M.on ? "creative_move_on" : "creative_move";
		B.name = M.on ? "Move tool (on)" : "Move tool";
	}
	return 1;
}, true);
