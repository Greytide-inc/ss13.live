// tg_js: Creative's menu (creative-mode-2.md steps 7 and 8, merged in creative-menu.md step 1). Not from tg.
// A tg-style window (/datum/browser): category tabs down the left, a search box, one scrolling grid of game sprites.
// It holds mobs and items, then walls, floors, windows, doors, machines and furniture (a picked wall or floor replaces the tile's
// turf, ChangeTurf; anything else is made on the tile). It is sent once and then only shown and hidden by a script inside it
// (MENU_SCRIPT, which also searches, FUZZY, and switches tabs with no trip to the game): Tab, F8 and the button toggle it, typing goes to its
// search box at once, Enter picks, Tab or Esc hides. Pictures are made when their cell first scrolls into view (the pics topic).
// Clicking a sprite picks it; clicks on the map then place one on that tile (the menu is the client's click_intercept, as tg's build mode is),
// and a right-click stops. The page draws a see-through copy of the picked sprite on the tile under the mouse: it is told the sprite's
// picture name by output(name, "creative:place") (worker/index.html, placeCopy). The menu opens with its right-hand button, Tab
// (the page toggles an open window itself, else sends the hidden verb below) or F8 (admin_verbs.ts togglebuildmodeself, tg's build mode elsewhere).
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T, P, g } = rt;

const FIRST_PICS = 70; // pictures made before the window is sent: the first tab's opening view
const MENU = "/datum/creative_menu", WINDOW = "/datum/browser", PICTURE = "/icon"; // the types this file makes

// [tab name, type roots]. A type goes in the first tab one of its roots covers; Items takes every other item.
const SPAWN_TABS: [string, string[]][] = [
	["Mobs", ["/mob/living"]],
	["Weapons", ["/obj/item/weapon/gun", "/obj/item/weapon/melee", "/obj/item/weapon/twohanded", "/obj/item/weapon/grenade",
		"/obj/item/weapon/kitchen/knife", "/obj/item/weapon/claymore", "/obj/item/weapon/katana", "/obj/item/weapon/shield"]],
	["Clothing", ["/obj/item/clothing"]],
	["Food", ["/obj/item/weapon/reagent_containers/food"]],
	["Gadgets", ["/obj/item/device", "/obj/item/weapon/wrench", "/obj/item/weapon/screwdriver", "/obj/item/weapon/weldingtool",
		"/obj/item/weapon/crowbar", "/obj/item/weapon/wirecutters", "/obj/item/weapon/storage"]],
	["Items", ["/obj/item"]],
];
const BUILD_TABS: [string, string[]][] = [ // (none of these roots is under a spawn tab's)
	["Walls", ["/turf/closed/wall"]],
	["Floors", ["/turf/open/floor"]],
	["Windows", ["/obj/structure/window", "/obj/structure/grille"]],
	["Doors", ["/obj/machinery/door"]],
	["Machines", ["/obj/machinery"]],
	["Furniture", ["/obj/structure"]],
	["Effects", ["/obj/effect"]],
	["Other", ["/obj", "/mob", "/turf"]], // everything the tabs above leave out
];
// Never in the menu: HUD buttons, spells, ghosts, lobby players and remote eyes (a type under one of these, with no client, is no use placed).
const LEFT_OUT = ["/obj/screen", "/obj/effect/proc_holder", "/mob/dead", "/mob/camera"];
const TABS = [...SPAWN_TABS, ...BUILD_TABS];
const WINDOW_ID = "creative_menu"; // worker/index.html's Tab toggles this window when it exists

// Spawn a crowd (step 10): how many copies one click places, and where: the tiles nearest the clicked one, in rings (DX[i], DY[i]).
const COUNTS = [1, 5, 20, 50];
const DX: number[] = [], DY: number[] = [];
{
	const offs: number[][] = [];
	for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) offs.push([x, y]);
	offs.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || a[1] - b[1] || a[0] - b[0]);
	for (const o of offs) { DX.push(o[0]); DY.push(o[1]); }
}

// A catalogue entry: { type, name, icon, state, smooth (corner pieces), color (a "#rrggbb" tint or null), tab, label (what tells it from
// others of the same name and sprite, or ""), pic (its picture name for the window), rsc (the picture, made on first show) }.
const catalogues: Map<string, any[]> = new Map();
const byPic: Map<string, any> = new Map(); // picture name -> entry
const sentPics: WeakMap<any, Set<string>> = new WeakMap(); // menu -> the picture names its player has been sent
let picNo = 0;

// Every type under the tabs' roots that has a name and a sprite its icon file really holds, sorted by name. Types with the same name and
// sprite are kept (a full belt, an airless floor, a hidden pipe: they look alike but differ), each labelled by its path (labelCopies).
// Made once, by the first open (open passes DM's typesof and icon_states as kindsOf and statesOf); later callers get it as made.
function catalogue(f: Frame, tabs: any, kindsOf: any = null, statesOf: any = null) {
	const key = tabs.map((t) => t[0]).join();
	let list: any = catalogues.get(key);
	if (list || !kindsOf) return list ?? [];
	const states: Map<string, Set<string>> = new Map();
	const roots: any[] = tabs.map((x: any) => [x[0], x[1].map((p: string) => T(p))]);
	const left: any[] = LEFT_OUT.map((p) => T(p));
	list = [];
	for (const [tab, types] of roots) {
		for (const root of types) {
			const L: any = kindsOf(root);
			for (const t of [...L.items].sort((a: Value, b: Value) => a.path.localeCompare(b.path))) { // a type before its subtypes: the first of the same name and sprite is kept
				if (roots.find((x: any) => x[1].some((r: Value) => istype_path(t, r)))[0] !== tab) continue;
				if (left.some((r: Value) => istype_path(t, r))) continue;
				const name = rt.initial(f, t, "name"), icon = rt.initial(f, t, "icon"), state = rt.initial(f, t, "icon_state");
				if (!name || !icon || typeof state !== "string" || !state) continue;
				const file = icon.path ?? String(icon);
				let s = states.get(file);
				if (!s) {
					const S: any = statesOf(icon);
					states.set(file, s = new Set(S.items.map(String)));
				}
				// a smoothed wall, window or table (icon_smoothing.ts) has only corner pieces: its picture is the lone piece, its four "-i" corners
				const smooth = !s.has(state) && s.has("1-i") && s.has("4-i");
				if (!s.has(state) && !smooth) continue;
				const color = rt.initial(f, t, "color");
				const e = { type: t, name: String(name).replace(/\xff[\s\S]/g, ""), icon, state: smooth ? "1-i" : state, smooth, tab, label: "", id: `${name}|${file}|${state}`,
					color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : null, pic: `cs${++picNo}.png` };
				list.push(e);
				byPic.set(e.pic, e);
			}
		}
	}
	labelCopies(list);
	list.sort((a: any, b: any) => a.name.localeCompare(b.name) || a.type.path.localeCompare(b.type.path));
	catalogues.set(key, list);
	return list;
}
// Entries with the same name and sprite get labels: their path past the part they share, at most its last two parts ("full",
// "brown/hidden", "airless/white"). The one at the shared part itself (often the plain version) gets none.
function labelCopies(list: any[]) {
	const groups: Map<string, any[]> = new Map();
	for (const e of list) {
		const g = groups.get(e.id);
		if (g) g.push(e);
		else groups.set(e.id, [e]);
	}
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		const parts = g.map((e) => e.type.path.split("/"));
		let n = 0;
		while (parts.every((p) => n < p.length && p[n] === parts[0][n])) n++;
		for (let i = 0; i < g.length; i++) g[i].label = parts[i].slice(Math.max(n, parts[i].length - 2)).join("/").replace(/_/g, " ");
	}
}
function istype_path(t: Value, root: Value) {
	for (let p = t; p; p = p.parent) if (p === root) return true;
	return false;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;").replace(/"/g, "&quot;");

/** The client's Creative menu, made on first use (kept in GLOB.creative_menus). */
rt.def("/proc/creative_menu_of", function* creative_menu_of(f: Frame, C: Value) {
	if (!C) return null;
	let M: Value = null;
	for (M of each(GLOB.creative_menus)) {
		if (M.holder == C) return M;
	}
	M = yield* new_(T(MENU), C);
	GLOB.creative_menus += M;
	return M;
}, true);

rt.type("/datum/creative_menu", "/datum", {
	holder: null, // the client
	picked: null, // the type being placed
	is_open: 0, // the window is open
	count: 1, // how many one click places (COUNTS)
});
rt.def("/datum/creative_menu/proc/New", function New(f: Frame, C: Value) {
	this.holder = C;
	return f.dot;
});

// The search, in the window's script (plain JavaScript text; tests/creative-fuzzy.test.mjs runs it too). cmScore(query, name, path tail):
// every word of the query must be found as letters in order in the name or (worth less) the type path's last two parts, else null.
// A higher score is a better match: bonus for letters in a row, for the start of a word and of the name, a little off per letter skipped.
const FUZZY = `function cmWord(w,s){const n=s.length,m=w.length;if(!m)return 0;if(m>n)return null;const NO=-1e9;let prev=null;
for(let i=0;i<m;i++){const cur=new Array(n).fill(NO),c=w[i];
for(let j=i;j<n;j++){if(s[j]!==c)continue;const p=j?s[j-1]:"";const b=1+(j===0?3:" -_/(.'".includes(p)?2:0);
if(i===0){cur[j]=b-Math.min(j,10)*0.05;continue}
let best=j>0&&prev[j-1]>NO?prev[j-1]+b+2:NO;
for(let k=i-1;k<j-1;k++)if(prev[k]>NO){const v=prev[k]+b-Math.min(j-k-1,10)*0.2;if(v>best)best=v}
cur[j]=best}
prev=cur}
let r=NO;for(const v of prev)if(v>r)r=v;return r>NO?r:null}
function cmScore(q,name,tail){q=q.toLowerCase().trim();const ws=q.split(" ").filter(Boolean);if(!ws.length)return null;
name=name.toLowerCase();tail=tail.toLowerCase();let t=0;
for(const w of ws){const a=cmWord(w,name),b=cmWord(w,tail);if(a===null&&b===null)return null;t+=Math.max(a===null?-1e9:a,b===null?-1e9:b*0.6)}
if(name===q)t+=5;return t-name.length*0.01}`;

// The script inside the window (it runs in the popup's frame, worker/popups.js). It gets the catalogue as CM ([picture, name, tab
// number, path tail, label] each) and draws the list itself: a tab's things in name order, or with a search the best matches from every tab;
// clicking a tab clears the search. Cells are added 120 at a time as the list scrolls near its end; a cell's picture is set when it comes
// into view (the bridge fills it in once the page has the PNG) and asked of the game in batches (a pics form submit) unless already sent.
// The game calls cm_toggle and cm_picked through output(text, "creative_menu:fn"). Showing and hiding is a winset the page applies
// itself; the window's focus= option makes the page focus the frame when it is written or shown, and the frame's focus goes to the
// search box (and any typing key that lands elsewhere in it). Enter picks the chosen sprite (the first, or one picked with the arrow keys)
// and hides; Tab, Esc or F8 hides. A pick is a plain link (the page takes the keyboard back); the count and pics are form submits, which keep it.
const MENU_SCRIPT = `(()=>{${FUZZY}
const $=(s)=>document.querySelector(s),box=$(".cmsearch"),list=$(".cmlist"),grid=$(".cmgrid"),foot=$(".cmpicked"),more=$(".cmmore"),tabs=[...document.querySelectorAll(".cmtab")];
const full=(e)=>e[4]?e[1]+" ("+e[4]+")":e[1],nameOf={};for(const e of CM)nameOf[e[0]]=full(e);
let vis=true,sel=0,tab=CM_TAB,res=[],drawn=0,picked=CM_PICKED,want=[],wantT=0;const asked=new Set(CM_SENT);
const show=(v)=>{vis=v;window.__go="byond://winset?${WINDOW_ID}.is-visible="+(v?"true":"false")};
window.cm_toggle=()=>show(!vis);
const say=(t)=>{foot.textContent=t||(picked?"Picked: "+nameOf[picked]+". Click tiles to place. Right-click to stop.":"Click a sprite to pick it.")};
window.cm_picked=(pic)=>{picked=pic||"";for(const a of grid.children)a.classList.toggle("pick",a.dataset.pic===picked);say()};
const ask=()=>{wantT=0;if(!want.length)return;const f=$(".cmpicsform");f.elements.pics.value=want.splice(0,80).join(",");f.submit();if(want.length)wantT=setTimeout(ask,50)};
const io=new IntersectionObserver((es)=>{for(const e of es){if(!e.isIntersecting)continue;io.unobserve(e.target);const p=e.target.parentNode.dataset.pic;e.target.src=p;if(!asked.has(p)){asked.add(p);want.push(p)}}if(want.length&&!wantT)wantT=setTimeout(ask,30)},{root:list,rootMargin:"200px"});
const add=()=>{const end=Math.min(res.length,drawn+120);for(let i=drawn;i<end;i++){const e=CM[res[i]],a=document.createElement("a"),im=document.createElement("img");
a.className="cmcell"+(e[0]===picked?" pick":"")+(i===sel?" sel":"");a.href="?src="+CM_REF+";pick="+e[0];a.dataset.pic=e[0];a.dataset.i=i;a.append(im);if(e[4]){const l=document.createElement("span");l.className="cmlabel";l.textContent=e[4];a.append(l)}grid.append(a);io.observe(im)}drawn=end};
const fill=()=>{while(drawn<res.length&&more.offsetTop-list.offsetTop<list.scrollTop+list.clientHeight+300)add()};
list.addEventListener("scroll",fill);
const render=()=>{const q=box.value.trim();
if(q){const sc=[];for(let i=0;i<CM.length;i++){const s=cmScore(q,CM[i][1],CM[i][3]);if(s!==null)sc.push([s,i])}sc.sort((a,b)=>b[0]-a[0]||(CM[a[1]][1]<CM[b[1]][1]?-1:1));res=sc.map((x)=>x[1])}
else{res=[];for(let i=0;i<CM.length;i++)if(CM[i][2]===tab)res.push(i)}
for(const t of tabs)t.classList.toggle("linkOn",!q&&+t.dataset.tab===tab);
io.disconnect();grid.textContent="";drawn=0;sel=0;list.scrollTop=0;more.textContent=res.length?"":"Nothing found.";fill()};
const size=()=>{if(!innerHeight)return;list.style.height=Math.max(80,innerHeight-list.getBoundingClientRect().top-$(".cmfeet").offsetHeight-12)+"px";fill()};
addEventListener("resize",size);
box.addEventListener("input",render);
for(const t of tabs)t.addEventListener("click",()=>{tab=+t.dataset.tab;box.value="";render();box.focus()});
grid.addEventListener("mouseover",(e)=>{const a=e.target.closest("a.cmcell");if(a)say(full(CM[res[+a.dataset.i]]))});
grid.addEventListener("mouseleave",()=>say());
const cols=()=>{const c=grid.children;let n=0;while(n<c.length&&c[n].offsetTop===c[0].offsetTop)n++;return n||1};
const mark=(n)=>{const c=grid.children;if(c[sel])c[sel].classList.remove("sel");sel=n;while(sel>=drawn&&drawn<res.length)add();if(c[sel]){c[sel].classList.add("sel");c[sel].scrollIntoView({block:"nearest"})}};
const typeHere=()=>{box.focus();box.select()};
addEventListener("focus",typeHere);
document.addEventListener("click",(e)=>{const a=e.target.closest&&e.target.closest("a.cmcell");if(a)cm_picked(a.dataset.pic)});
for(const c of document.querySelectorAll(".cmcount"))c.addEventListener("click",()=>{const f=$(".cmcountform");f.elements.count.value=c.dataset.n;for(const o of document.querySelectorAll(".cmcount"))o.classList.toggle("linkOn",o===c);f.submit()});
document.addEventListener("keydown",(e)=>{
if(e.key==="Tab"||e.key==="Escape"||e.key==="F8"){e.preventDefault();show(false);return}
if(e.target!==box&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&(e.key.length===1||e.key==="Backspace"||e.key==="Enter"))box.focus();
if(e.key==="Enter"){e.preventDefault();const a=grid.children[sel];if(a){show(false);a.click()}return}
const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols(),ArrowDown:cols()}[e.key];
if(d&&res.length){e.preventDefault();mark(Math.max(0,Math.min(res.length-1,sel+d)))}
});
render();size();say();typeHere();
})()`;

// The window's html (plain JavaScript text: in a proc a template string is DM's). o: { ref, data (CM), tab, sent, picked (its picture name), count }.
function menuHtml(o: any) {
	const tabs = TABS.map((x: any, i: number) => `<a class='cmtab' data-tab='${i}'>${x[0]}</a>`).join("");
	const counts = COUNTS.map((n) => `<span class='cmcount ${n === o.count ? "linkOn" : ""}' data-n='${n}'>${n}</span>`).join(" ");
	const json = (v: any) => JSON.stringify(v).replace(/</g, "\\u003c");
	return `<style>
.cm{display:flex;gap:6px;margin-top:6px}.cmtabs{width:84px;flex:none}.cmtabs a{display:block;margin:0 0 2px 0;cursor:pointer}
.cmlist{flex:1;overflow-y:auto;height:300px}.cmmore{color:#aaa;padding:4px;min-height:1px}
.cmgrid{display:grid;grid-template-columns:repeat(auto-fill,70px);gap:3px}
.cmcell{position:relative;width:70px;height:70px;box-sizing:border-box;background:#1a1a1a;border:1px solid #3a3a3a;display:flex;align-items:center;justify-content:center;margin:0;padding:0!important}
.cmgrid a.cmcell{background:#1a1a1a;color:#ddd}.cmgrid a.cmcell:hover{border-color:#8ab4f8;background:#24303f}.cmgrid .cmcell.pick{border:1px solid #ffd34e;background:#3a3420;box-shadow:inset 0 0 0 1px #ffd34e}
.cmgrid .cmcell.sel{border-color:#8ab4f8}.cmcount{cursor:pointer;padding:0 4px;text-decoration:underline}.cmcount.linkOn{text-decoration:none}
.cmcell img{width:64px;height:64px;image-rendering:pixelated}
.cmlabel{position:absolute;left:1px;right:1px;bottom:1px;font-size:9px;line-height:11px;text-align:center;color:#eee;background:rgba(0,0,0,.65);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;pointer-events:none}.cmfoot{font-size:11px;color:#aaa;margin-top:6px}
</style>
<input class='cmsearch' value='' placeholder='Search...' autocomplete='off' style='width:200px'>
<div class='cm'><div class='cmtabs'>${tabs}</div><div class='cmlist'><div class='cmgrid'></div><div class='cmmore'></div></div></div>
<form class='cmcountform'><input type='hidden' name='src' value='${o.ref}'><input type='hidden' name='count' value=''></form>
<form class='cmpicsform'><input type='hidden' name='src' value='${o.ref}'><input type='hidden' name='pics' value=''></form>
<div class='cmfeet'><div class='cmfoot'>Each click places: ${counts}</div>
<div class='cmfoot'><span class='cmpicked'></span> Tab or Esc hides the menu.</div></div>
<script>var CM=${json(o.data)},CM_TAB=${o.tab},CM_REF=${json(o.ref)},CM_PICKED=${json(o.picked)},CM_SENT=${json(o.sent)};</script>
<script>${MENU_SCRIPT}</script>`;
}

// Plain JavaScript helpers for the procs below: in a proc, `e.x` on a catalogue entry would read a DM var.
// The pictures of these entries go to the player's window, each once per menu (made once, from the type's icon and icon_state, facing south).
function* sendPictures(f: Frame, M: Value, C: Value, on: any) {
	let sent = sentPics.get(M);
	if (!sent) sentPics.set(M, sent = new Set());
	for (const e of on) {
		if (sent.has(e.pic)) continue;
		if (!e.rsc) {
			const I: Value = yield* g.new_(f, T(PICTURE), [e.icon, e.state, 2, 1]);
			if (e.smooth) for (const c of ["2-i", "3-i", "4-i"]) yield* g.callName(f, I, "Blend", [yield* g.new_(f, T(PICTURE), [e.icon, c, 2, 1]), 3]); // 3 = ICON_OVERLAY
			if (e.color) yield* g.callName(f, I, "Blend", [e.color, 2]); // 2 = ICON_MULTIPLY: the type's color tint (coloured pipes, ...)
			e.rsc = yield* g.call(f, P("/proc/fcopy_rsc"), null, [I]);
		}
		rt.op(f, "BrowseResource", [], [C, e.rsc, e.pic], false);
		sent.add(e.pic);
	}
}
// The type of the entry with that picture name or type path, or null; a type's picture name.
function findType(f: Frame, key: string) {
	const e = byPic.get(key) ?? catalogue(f, TABS).find((x: any) => x.type.path === key);
	return e ? e.type : null;
}
function picOf(f: Frame, type: Value) {
	const e = catalogue(f, TABS).find((x: any) => x.type === type);
	return e ? e.pic : "";
}
const isTurfType = (t: Value) => /^\/turf\//.test(t.path);
// The window's catalogue ([picture, name, tab number, path tail, label]), the first tab's opening view, and what the menu has sent.
function windowData(f: Frame) {
	const list = catalogue(f, TABS);
	return list.map((e: any) => [e.pic, e.name, TABS.findIndex((x) => x[0] === e.tab), e.type.path.split("/").slice(-2).join("/"), e.label]);
}
function firstView(f: Frame) {
	return catalogue(f, TABS).filter((e: any) => e.tab === TABS[0][0]).slice(0, FIRST_PICS);
}
const sentList = (M: Value) => [...(sentPics.get(M) ?? [])];
const entriesOf = (names: string[]) => names.map((n) => byPic.get(n)).filter((e) => e).slice(0, 100);

rt.def("/datum/creative_menu/proc/open", function* open(f: Frame) {
	const C: Value = this.holder;
	if (!C || !C.mob) return 0;
	catalogue(f, TABS, (root: Value) => typesof(root), (icon: Value) => icon_states(icon));
	const picked: Value = this.picked;
	const pic = picked ? picOf(f, picked) : "";
	yield* sendPictures(f, this, C, firstView(f));
	const html = menuHtml({ count: Number(this.count) || 1, ref: rt.fmt("＃", [this]), data: windowData(f), tab: 0, sent: sentList(this), picked: pic });
	const W: Value = yield* new_(T(WINDOW), C.mob, WINDOW_ID, "Creative", 640, 560, this);
	W.set_window_options("can_close=1;can_minimize=0;can_maximize=0;can_resize=1;titlebar=1;focus=true;title=Creative menu;");
	W.set_content(html);
	yield* W.open();
	this.is_open = 1;
	return 1;
}, true);

// One argument of a window link ("src=[0x..];pick=cs3.png"), as text (at most max characters), or null.
function arg(href: string, key: string, max = 40) {
	for (const part of String(href).split(/[;&]/)) {
		const at = part.indexOf("=");
		if (at > 0 && part.slice(0, at) === key) return decodeURIComponent(part.slice(at + 1).replace(/\+/g, " ")).slice(0, max);
	}
	return null;
}

rt.def("/datum/creative_menu/proc/Topic", function* Topic(f: Frame, href: Value, href_list: Value) {
	const C: Value = this.holder;
	if (!C || f.usr !== C.mob) return f.dot;
	if (arg(href, "close")) {
		this.is_open = 0;
		return f.dot;
	}
	const pick = arg(href, "pick", 120);
	const pics = arg(href, "pics", 4000);
	const count = Number(arg(href, "count"));
	if (COUNTS.includes(count)) this.count = count; // the window shows it already
	if (pick) {
		const t = findType(f, pick); // a picture name, or a type path (scripts)
		if (t) yield* this.start_placing(t, picOf(f, t)); // the window marks it itself
	}
	if (pics) yield* sendPictures(f, this, C, entriesOf(pics.split(","))); // cells that scrolled into view (the window sets their pictures already)
	return f.dot;
}, true);

rt.def("/datum/creative_menu/proc/start_placing", function* start_placing(f: Frame, type: Value, pic: Value) {
	const C: Value = this.holder;
	const was: Value = C.click_intercept;
	if (was && was !== this && hascall(was, "quit")) yield* was.quit(); // tg's build mode
	if (was && was !== this && hascall(was, "stop_placing")) yield* was.stop_placing(); // the move tool (mover.ts)
	this.picked = type;
	C.click_intercept = this;
	C.show_popup_menus = 0; // a right-click comes as a click (stop placing), not the right-click menu
	rt.op(f, "OutputControl", [], [C, pic, "creative:place"], false);
	if (this.is_open) rt.op(f, "OutputControl", [], [C, pic, `${WINDOW_ID}:cm_picked`], false);
	return 1;
}, true);

rt.def("/datum/creative_menu/proc/stop_placing", function* stop_placing(f: Frame) {
	const C: Value = this.holder;
	this.picked = null;
	if (!C) return 0;
	if (C.click_intercept === this) {
		C.click_intercept = null;
		C.show_popup_menus = 1;
	}
	rt.op(f, "OutputControl", [], [C, "", "creative:place"], false);
	if (this.is_open) rt.op(f, "OutputControl", [], [C, "", `${WINDOW_ID}:cm_picked`], false);
	return 1;
}, true);

// A left click on the map places the picked thing on that tile; a right-click stops placing. Clicks with shift, ctrl, alt or the
// middle button do what they always do (examine, ...); screen buttons have their own Click and never come here.
rt.def("/datum/creative_menu/proc/InterceptClickOn", function* InterceptClickOn(f: Frame, user: Value, params: Value, object: Value) {
	const pa: Value = params2list(params);
	if (pa.Find("right")) {
		yield* this.stop_placing();
		return 1;
	}
	if (!this.picked || pa.Find("shift") || pa.Find("ctrl") || pa.Find("alt") || pa.Find("middle")) return 0;
	let here: Value = object;
	let at: Value = null;
	while (here && !isturf(here)) here = here.loc;
	if (!here) return 1;
	const turf = isTurfType(this.picked);
	let left = Math.max(1, Number(this.count) || 1);
	for (let i = 0; i < DX.length && left > 0; i++) { // with a count above 1: the nearest tiles; things skip walls
		if (!(at = rt.locate(here.x + DX[i], here.y + DY[i], here.z)) || (!turf && at.density)) continue;
		if (turf) yield* at.ChangeTurf(this.picked);
		else yield* new_(this.picked, at);
		left--;
	}
	return 1;
}, true);

// Show the menu, or hide it if it shows (the script inside decides: cm_toggle); the first time, or after its "x", send it.
// The button, F8 (togglebuildmodeself) and Tab when the window doesn't exist yet (worker/index.html sends the verb below).
rt.def("/proc/creative_toggle_menu", function* creative_toggle_menu(f: Frame, C: Value) {
	if (!C || !is_creative()) return 0;
	const M: Value = yield* creative_menu_of(C);
	if (M.is_open) {
		rt.op(f, "OutputControl", [], [C, "", `${WINDOW_ID}:cm_toggle`], false);
		return 1;
	}
	return yield* M.open();
}, true);

rt.def("/mob/dead/observer/verb/creative_menu", function* creative_menu(f: Frame) {
	yield* creative_toggle_menu(this.client);
	return f.dot;
}, true, { hidden: true, verb: { name: "creative-menu" } });

rt.type("/obj/screen/ghost/creative_spawnmenu", "/obj/screen/ghost", {
	name: "Creative menu (Tab)",
	icon_state: "creative_spawnmenu",
});
rt.def("/obj/screen/ghost/creative_spawnmenu/proc/Click", function* Click(f: Frame) {
	const C: Value = f.usr ? f.usr.client : null;
	if (!C || !C.holder) {
		to_chat(f.usr, "<span class='warning'>Only admins can use this.</span>");
		return f.dot;
	}
	yield* creative_toggle_menu(C);
	return f.dot;
}, true);
