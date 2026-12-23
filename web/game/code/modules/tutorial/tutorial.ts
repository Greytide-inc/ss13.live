// tg_js: the controls tutorial (the room itself: src/vm/tutorial-map.ts). Not from tg.
// A solo round in one small quiet room: the player is an Assistant with a goal card (a window) listing the basic controls.
// Nothing is checked or scored. The round starts quietly, as Creative's does (quiet_start()).
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T } = rt;
const WINDOW = "/datum/browser"; // the type this file makes (as creative/menus.ts names its types)

const CARD = `
<p>Try each one in this room. Nothing is checked or scored.</p>
<ul>
<li><b>Move:</b> W A S D or the arrow keys.</li>
<li><b>Pick up:</b> click a thing next to you with an empty hand. Try the bike horn on the table.</li>
<li><b>Use:</b> press Z, or click the thing in your hand. The horn honks; the toolbox opens.</li>
<li><b>Swap hands:</b> X. Your two hands are at the bottom of the screen.</li>
<li><b>Drop:</b> Q drops what is in your hand. R, then a click, throws it.</li>
<li><b>Open:</b> click the closet to open it, click it again to close it.</li>
<li><b>Right-click menu:</b> right-click a thing to see what you can do with it: Examine, Pull and more.</li>
<li><b>Sit:</b> drag yourself onto the chair. B gets you up.</li>
<li><b>Talk:</b> press T, type, then press Enter. Everyone near you hears it.</li>
<li><b>The say box:</b> the bar at the bottom. Its buttons pick Say, Radio (your headset), Me (an action, like <i>waves</i>) or Whisper. A line that starts with / is a command.</li>
</ul>
<p>The rest you learn by playing. When you are ready, go back to ss13.live and pick Singleplayer or Multiplayer.</p>
<p>Closed this card? Type <b>/tutorial</b> in the say box.</p>
`;

/** True in the controls tutorial's room (?map=tutorial). */
rt.def("/proc/is_tutorial", function is_tutorial(f: Frame) {
	return GLOB.SSmapping.config.map_name == "Tutorial" ? 1 : 0;
});
/** True when the round starts quietly: no welcome lines, mode, tips or CentCom announcements (Creative and the tutorial). */
rt.def("/proc/quiet_start", function quiet_start(f: Frame) {
	return is_creative() || is_tutorial() ? 1 : 0;
});

/** Shows the goal card to mob M: a tg-style window (/datum/browser). */
rt.def("/proc/tutorial_card", function* tutorial_card(f: Frame, M: Value) {
	let popup: Value = null;
	popup = yield* new_(T(WINDOW), M, "tutorial", "How to play", 440, 560);
	popup.set_content(CARD);
	yield* popup.open();
	return f.dot;
}, true);

// In the tutorial, a human gets the card when a player takes it over (the round-start join, a reconnect).
rt.def("/mob/living/carbon/human/proc/Login", function* Login(f: Frame) {
	yield* parent_proc();
	if (is_tutorial()) yield* tutorial_card(this);
	return f.dot;
}, true);

// /tutorial in the say box: the card again.
rt.def("/mob/living/carbon/human/verb/tutorial_card_verb", function* tutorial_card_verb(f: Frame) {
	yield* tutorial_card(this);
	return f.dot;
}, true, { hidden: true, verb: { name: "tutorial" } });
