// maptext - BYOND's maptext is a small HTML subset drawn on top of an atom's icon, in
// a box `maptext_width x maptext_height` px, anchored at the atom's bottom-left plus
// `maptext_x`/`maptext_y` (y-up, like pixel_x/pixel_y). This file has three parts:
//
//  - parseMaptext(): a PURE parser (no DOM, no canvas): HTML string -> { align, lines }
//    (lines split only on explicit <br>). Node-tested in tests/draw/maptext.test.ts.
//  - wrapMaptextDoc()/wrapMaptextLine(): a PURE word-wrap pass that splits each <br> line
//    to fit `maptext_width`, given a caller-supplied per-character measure function.
//  - drawMaptext(): the canvas half: wraps (real ctx.measureText), lays the lines out
//    bottom-anchored in the box, and clips to it. Used by station-client.ts (the static
//    station bake) and client-scene.ts (the live scene).
//
// --- findings ----------------------------------------------------------------------------------
//
// **Word wrap (moderate-high confidence).** No BYOND 511 reference text exists under env/byond
// (it is the installed runtime, no maptext docs). Best evidence: OpenDream's
// `env/src/OpenDream/OpenDreamClient/Rendering/MapTextRenderer.cs`, `ProcessWordWrap`: wraps
// at word boundaries (space or `-`); a single word wider than the box force-splits mid-word
// at the character where it stops fitting (`WordWrap.NextMetrics`). `wrapMaptextLine` is a
// character-level port (same boundary rule, same force-split, same "give up wrapping further
// if not even one character fits" edge case). OpenDream is a reimplementation, not BYOND's
// source: corroborating evidence, not proof.
//
// **Vertical anchor: BOTTOM of the box, not the top (moderate-high confidence).** In OpenDream,
// `DreamViewOverlay.DrawIcon` renders to a target of exactly `maptext_width x maptext_height`;
// `RenderToTarget` computes the content's own wrapped height, draws the first line highest
// (`baseLine = (0, height - lineHeight)`, then `baseLine.Y -= lineHeight`) and the last at
// local y=0, which the flip matrix maps to the target's bottom edge. So text sits flush with
// the box's bottom edge and grows UPWARD; overflow clips off the TOP. `drawMaptext` starts its
// first line at `box.y + box.h - totalTextHeight`. Evidence from OpenDream, not a live BYOND capture.
//
// BYOND 511 checked (screenshots, 2026-09): bottom anchor right; align/valign are whole-box,
// from the first text character; <div valign> works in 511; position:relative is ignored.
//
// Supported subset -- anything else falls through to plain text (the tag is dropped,
// its content is kept, unstyled):
//  - plain text
//  - <br> (and <br/>) -- explicit line break
//  - <font color="...">...</font>
//  - <span style="color:...; font-size:...; font-family:...; text-align:...">...</span>
//  - <b>...</b>
//  - <div align=... valign=... style=...>...</div>
//  - text-align / align / valign: whole box, taken from the first text character
//
// Font: tg's skin sets the map to Arial 7pt; drawMaptext() uses Arial (Liberation Sans, same metrics).

export type MaptextAlign = "left" | "center" | "right";

export interface MaptextRun {
	text: string;
	color: string | null; // CSS color string, or null = default (white, BYOND's maptext default)
	fontSize: number | null; // px, or null = default (7, the stand-in for BYOND's 7pt bitmap font)
	bold: boolean;
	family?: string; // a font-family from the style (e.g. "Grand9K Pixel"), or absent = Arial
}

export type MaptextValign = "top" | "middle" | "bottom";

export interface MaptextDoc {
	align: MaptextAlign;
	valign: MaptextValign;
	lines: MaptextRun[][];
}

// tg's skin.dmf map element: Arial 7pt, text-color none (-> white). BYOND 511 screenshot (
// screenshots, 2026-09): 7pt Arial = 9.33px, 9px line pitch, baseline 3px above the line bottom.
const DEFAULT_FONT_PX = (7 * 96) / 72;
const PT_TO_PX = 96 / 72;
const fontOf = (run: MaptextRun) =>
	`${run.bold ? "bold " : ""}${run.fontSize ?? DEFAULT_FONT_PX}px ${run.family ? `"${run.family}", ` : ""}Arial, "Liberation Sans", sans-serif`;

/** Parses one `style="..."` attribute value; unknown properties are ignored. */
function parseStyle(style: string): { color: string | null; fontSize: number | null; align: MaptextAlign | null; family: string | null } {
	let color: string | null = null,
		family: string | null = null;
	let fontSize: number | null = null;
	let align: MaptextAlign | null = null;
	for (const decl of style.split(";")) {
		const m = /^\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(decl);
		if (!m) continue;
		const [, prop, rawValue] = m;
		const value = rawValue.trim();
		if (prop === "color") color = value;
		else if (prop === "font-size") {
			const n = parseFloat(value);
			if (!Number.isNaN(n)) fontSize = value.endsWith("pt") ? n * PT_TO_PX : n;
		} else if (prop === "font-family") {
			family =
				value
					.split(",")[0]
					.trim()
					.replace(/^["']|["']$/g, "") || null;
		} else if (prop === "text-align") {
			if (value === "left" || value === "center" || value === "right") align = value;
		}
	}
	return { color, fontSize, align, family };
}

/** Reads one `name="value"`/`name='value'`/`name=value` attribute from a tag; name is case-insensitive. */
function attr(tagBody: string, name: string): string | null {
	const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
	const m = re.exec(tagBody);
	if (!m) return null;
	return m[1] ?? m[2] ?? m[3] ?? null;
}

const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
};

function decodeEntities(text: string): string {
	return text.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, ent: string) => {
		if (ent[0] === "#") {
			const code = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
			return Number.isNaN(code) ? whole : String.fromCodePoint(code);
		}
		return ENTITIES[ent.toLowerCase()] ?? whole;
	});
}

interface StyleFrame {
	align: MaptextAlign;
	valign: MaptextValign;
	color: string | null;
	fontSize: number | null;
	bold: boolean;
	family?: string;
}

/** Parses a BYOND maptext HTML-subset string into lines of styled runs, per this file's header. */
export function parseMaptext(html: string): MaptextDoc {
	// BYOND 511: one align/valign for the whole box, the one in effect at the first text char.
	let align: MaptextAlign | null = null;
	let valign: MaptextValign = "bottom";
	const lines: MaptextRun[][] = [[]];
	const stack: StyleFrame[] = [{ align: "left", valign: "bottom", color: null, fontSize: null, bold: false }];
	const currentLine = () => lines[lines.length - 1];

	const pushText = (raw: string) => {
		const text = decodeEntities(raw);
		if (text === "") return;
		const top = stack[stack.length - 1];
		if (align === null) ({ align, valign } = top);
		currentLine().push(
			top.family
				? { text, color: top.color, fontSize: top.fontSize, bold: top.bold, family: top.family }
				: { text, color: top.color, fontSize: top.fontSize, bold: top.bold },
		);
	};

	// Literal newlines are NOT line breaks in BYOND maptext (only <br> is): they are kept as spaces.
	const tagRe = /<[^>]*>/g;
	let last = 0;
	let m: RegExpExecArray | null;
	while ((m = tagRe.exec(html)) !== null) {
		if (m.index > last) pushText(html.slice(last, m.index).replace(/\n/g, " "));
		last = tagRe.lastIndex;
		const tag = m[0];
		const body = tag.slice(1, -1).trim(); // strip < >
		const closing = body.startsWith("/");
		const nameMatch = /^\/?\s*([a-zA-Z0-9]+)/.exec(body);
		const name = nameMatch ? nameMatch[1].toLowerCase() : "";

		if (name === "br") {
			lines.push([]);
			continue;
		}
		if (name === "font" && !closing) {
			const color = attr(body, "color");
			const top = stack[stack.length - 1];
			stack.push({ ...top, color: color ?? top.color });
			continue;
		}
		if ((name === "span" || name === "div") && !closing) {
			const style = attr(body, "style");
			const top = stack[stack.length - 1];
			const next: StyleFrame = { ...top };
			const a = attr(body, "align")?.toLowerCase();
			if (a === "left" || a === "center" || a === "right") next.align = a;
			const v = attr(body, "valign")?.toLowerCase();
			if (v === "top" || v === "middle" || v === "bottom") next.valign = v;
			if (style) {
				const parsed = parseStyle(style);
				if (parsed.color !== null) next.color = parsed.color;
				if (parsed.fontSize !== null) next.fontSize = parsed.fontSize;
				if (parsed.align !== null) next.align = parsed.align;
				if (parsed.family !== null) next.family = parsed.family;
			}
			stack.push(next);
			continue;
		}
		if (name === "b" && !closing) {
			const top = stack[stack.length - 1];
			stack.push({ ...top, bold: true });
			continue;
		}
		if ((name === "font" || name === "span" || name === "div" || name === "b") && closing) {
			if (stack.length > 1) stack.pop();
			continue;
		}
		// Any other tag: dropped; its content still comes through as plain text at the current style.
	}
	if (last < html.length) pushText(html.slice(last).replace(/\n/g, " "));

	return { align: align ?? "left", valign, lines };
}

// --- Word wrap (pure, Node-testable) ------------------------------------------------------------

interface FlatChar {
	ch: string;
	run: MaptextRun;
	w: number;
}

function isWrapBoundaryChar(ch: string): boolean {
	return ch === " " || ch === "-";
}

/** Flattens one <br>-split line of runs into one character per entry (width via `measureChar`, plus its run's styling).
 *  Iterates by code point, not UTF-16 unit, so surrogate pairs stay together. */
function flattenLine(line: MaptextRun[], measureChar: (ch: string, run: MaptextRun) => number): FlatChar[] {
	const flat: FlatChar[] = [];
	for (const run of line) {
		for (const ch of run.text) {
			flat.push({ ch, run, w: measureChar(ch, run) });
		}
	}
	return flat;
}

/** Re-groups FlatChars into MaptextRuns, merging neighbours of the same style (fewer ctx.font switches; cosmetic). */
function regroupRuns(chars: FlatChar[]): MaptextRun[] {
	const out: MaptextRun[] = [];
	for (const { ch, run } of chars) {
		const top = out[out.length - 1];
		if (top && top.color === run.color && top.fontSize === run.fontSize && top.bold === run.bold && top.family === run.family) {
			top.text += ch;
		} else {
			out.push(
				run.family
					? { text: ch, color: run.color, fontSize: run.fontSize, bold: run.bold, family: run.family }
					: { text: ch, color: run.color, fontSize: run.fontSize, bold: run.bold },
			);
		}
	}
	return out;
}

/** Word-wraps one <br>-split line to fit `maxWidth`: a port of OpenDream's `MapTextRenderer.WordWrap` (see header).
 *  `measureChar(ch, run)` returns the character's pixel width in its run's font; tests pass a fixed-width stub.
 *  Returns one or more lines (never zero, even for an empty input line). */
export function wrapMaptextLine(line: MaptextRun[], maxWidth: number, measureChar: (ch: string, run: MaptextRun) => number): MaptextRun[][] {
	if (maxWidth <= 0 || line.length === 0) return [line];
	const flat = flattenLine(line, measureChar);
	if (flat.length === 0) return [line];

	const breaks: number[] = []; // insert a line break BEFORE flat[index], for each index here
	let posX = 0;
	let wordSizePx = 0;
	let wordStartIndex: number | null = 0;
	let lastCh = "A"; // seed as a non-boundary char, matching WordWrap's own seed
	let forceSplitStart: number | null = null;
	let forceSplitWordSizeAtStart = 0;
	let gaveUp = false;

	for (let i = 0; i < flat.length; i++) {
		const { ch, w } = flat[i];
		if (isWrapBoundaryChar(lastCh) || isWrapBoundaryChar(ch)) {
			// Word boundary: the word just before it is now known in full.
			if (posX > maxWidth && lastCh !== " ") {
				if (wordStartIndex !== null) {
					breaks.push(wordStartIndex);
					posX = wordSizePx;
				}
			}
			wordSizePx = 0;
			wordStartIndex = i;
			forceSplitStart = null;
		}
		const oldWordSize = wordSizePx;
		wordSizePx += w;
		posX += w;
		if (posX > maxWidth) {
			if (forceSplitStart === null) {
				forceSplitStart = i;
				forceSplitWordSizeAtStart = oldWordSize;
			}
			if (wordSizePx > maxWidth) {
				if (forceSplitWordSizeAtStart === 0) {
					// Not even a single character fits on its own line -- give up wrapping the rest
					// of this line, same as OpenDream's `abort` case.
					gaveUp = true;
					break;
				}
				breaks.push(forceSplitStart);
				wordSizePx -= forceSplitWordSizeAtStart;
				wordStartIndex = null;
				posX = wordSizePx;
				forceSplitStart = null;
			}
		}
		lastCh = ch;
	}
	if (!gaveUp && posX > maxWidth && wordStartIndex !== null) {
		breaks.push(wordStartIndex);
	}

	if (breaks.length === 0) return [line];
	const out: MaptextRun[][] = [];
	let start = 0;
	for (const b of breaks) {
		out.push(regroupRuns(flat.slice(start, b)));
		start = b;
	}
	out.push(regroupRuns(flat.slice(start)));
	return out;
}

/** Word-wraps every line of a parsed maptext doc (see wrapMaptextLine); `align` passes through. */
export function wrapMaptextDoc(doc: MaptextDoc, maxWidth: number, measureChar: (ch: string, run: MaptextRun) => number): MaptextDoc {
	const lines: MaptextRun[][] = [];
	for (const line of doc.lines) lines.push(...wrapMaptextLine(line, maxWidth, measureChar));
	return { align: doc.align, valign: doc.valign, lines };
}

// --- Canvas drawing ---------------------------------------------------------------------------

export interface MaptextBox {
	maptext: string | null;
	maptextWidth: number;
	maptextHeight: number;
	maptextX: number;
	maptextY: number;
}

/** Where the maptext box sits on the tile-local canvas: same anchoring as the icon itself (drawLayer in
 *  station-client.ts), bottom-left of the tile plus maptext_x/maptext_y (y-up, so maptext_y is SUBTRACTED
 *  on screen). `tileSize` is the tile's pixel height (TILE_PX, 32). */
export function maptextBoxRect(a: MaptextBox, originX: number, originY: number, tileSize: number): { x: number; y: number; w: number; h: number } {
	const x = originX + a.maptextX;
	const bottom = originY + tileSize - a.maptextY;
	const y = bottom - a.maptextHeight;
	return { x, y, w: a.maptextWidth, h: a.maptextHeight };
}

/** One character's pixel width in its run's font via a real canvas context (switches `ctx.font` per call: drawMaptext only). */
function measureCharOnCanvas(ctx: CanvasRenderingContext2D, ch: string, run: MaptextRun): number {
	ctx.font = fontOf(run);
	return ctx.measureText(ch).width;
}

/** Draws one atom/overlay's maptext (if any), word-wrapped, clipped to its box, anchored to the box's BOTTOM
 *  (header "Vertical anchor"): overflow clips the earliest lines at the top. `originX`/`originY` are the tile's
 *  top-left in the destination canvas (as drawLayer); `tileSize` is passed in so this module has no station-client.ts import. */
const OUTLINE_OFFSETS: [number, number][] = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1],
	[-1, -1],
	[1, -1],
	[-1, 1],
	[1, 1],
];

/** a maptext with a text-shadow style (runechat, balloon alerts) gets a black edge so it reads on light and dark floors. */
export const maptextOutlined = (a: MaptextBox): boolean => !!a.maptext && a.maptext.includes("text-shadow");

export function drawMaptext(ctx: CanvasRenderingContext2D, a: MaptextBox, originX: number, originY: number, tileSize: number): void {
	if (!a.maptext) return;
	const parsed = parseMaptext(a.maptext);
	const outlined = maptextOutlined(a);
	const box = maptextBoxRect(a, originX, originY, tileSize);
	if (box.w <= 0 || box.h <= 0) return;
	const doc = wrapMaptextDoc(parsed, box.w, (ch, run) => measureCharOnCanvas(ctx, ch, run));

	ctx.save();
	ctx.beginPath();
	ctx.rect(box.x, box.y, box.w, box.h);
	ctx.clip();
	ctx.textBaseline = "alphabetic";

	// ponytail: pitch = round(px), baseline 0.3*px above the line bottom; measured only at 7pt.
	const pxOf = (line: MaptextRun[]) => Math.max(...line.map((r) => r.fontSize ?? DEFAULT_FONT_PX), DEFAULT_FONT_PX);
	const lineHeightOf = (line: MaptextRun[]) => Math.round(pxOf(line)) + (line.some((r) => r.family) ? 2 : 0); // a pixel font's lines get room for their 1 px edges
	const totalHeight = doc.lines.reduce((sum, line) => sum + lineHeightOf(line), 0);
	// bottom-anchored by default (grows upward, overflow clips at the top); <div valign> moves it.
	let y = doc.valign === "top" ? box.y : doc.valign === "middle" ? box.y + (box.h - totalHeight) / 2 : box.y + box.h - totalHeight;
	y = Math.round(y);
	for (const line of doc.lines) {
		const lineHeight = lineHeightOf(line);
		const baseline = y + lineHeight - Math.round(pxOf(line) * 0.3);
		if (line.length === 0) {
			y += lineHeight;
			continue;
		}
		let totalWidth = 0;
		const widths: number[] = [];
		for (const run of line) {
			ctx.font = fontOf(run);
			const w = ctx.measureText(run.text).width;
			widths.push(w);
			totalWidth += w;
		}
		let x = box.x;
		if (doc.align === "center") x = box.x + (box.w - totalWidth) / 2;
		else if (doc.align === "right") x = box.x + box.w - totalWidth;
		for (let i = 0; i < line.length; i++) {
			const run = line[i];
			ctx.font = fontOf(run);
			if (outlined) {
				// a style with text-shadow gets a 1 px black outline all round, so runechat reads on light and dark floors
				ctx.fillStyle = "#000000";
				for (const [dx, dy] of OUTLINE_OFFSETS) ctx.fillText(run.text, Math.round(x) + dx, baseline + dy);
			}
			ctx.fillStyle = run.color ?? "#ffffff";
			ctx.fillText(run.text, Math.round(x), baseline);
			x += widths[i];
		}
		y += lineHeight;
	}
	ctx.restore();
}

// --- Sharp speech (pixi-view's text overlay) -------------------------------------------------------

/** The soft shadow behind sharp outlined text: blur (game px, Gaussian sigma), squashed to this share of its height, this dark. Picked from mockups (2026-11-28). */
const SHADOW_BLUR = 10,
	SHADOW_SQUASH = 0.5,
	SHADOW_ALPHA = 0.9 * 0.85;
const sharpCache = new Map<string, SharpMaptext | null>();

export interface SharpMaptext {
	/** the finished text, edge and shadow, in screen pixels */
	img: HTMLCanvasElement;
	/** where the box's top-left corner sits in `img`, and how many screen pixels one game pixel became (a whole number, so a pixel font keeps even pixels) */
	x: number;
	y: number;
	unit: number;
}

/** Forget every cached picture (a font finished loading: those drawn before it used the stand-in font). */
export function clearSharpMaptext(): void {
	sharpCache.clear();
}

/** An outlined maptext drawn for a screen where one game pixel is `k` screen pixels: the text at a whole number of screen pixels per game pixel
 *  (the nearest to k, at least 1), its 1 px edge all round, and a blurred shadow squashed flat behind it. Cached: the same speech is drawn every frame. */
export function sharpMaptext(a: MaptextBox, k: number): SharpMaptext | null {
	if (!a.maptext || a.maptextWidth <= 0 || a.maptextHeight <= 0) return null;
	const unit = Math.max(1, Math.round(k)),
		sigma = Math.round(SHADOW_BLUR * k);
	const key = `${unit}|${sigma}|${a.maptextWidth}x${a.maptextHeight}|${a.maptext}`;
	const hit = sharpCache.get(key);
	if (hit !== undefined) return hit;
	if (sharpCache.size >= 256) sharpCache.clear(); // ponytail: cleared whole when full
	const pad = sigma * 3,
		w = a.maptextWidth * unit + 2 * pad,
		h = a.maptextHeight * unit + 2 * pad;
	const text = document.createElement("canvas");
	text.width = w;
	text.height = h;
	const tc = text.getContext("2d")!;
	tc.setTransform(unit, 0, 0, unit, pad, pad);
	drawMaptext(tc, { ...a, maptextX: 0, maptextY: 0 }, 0, a.maptextHeight - TILE_FOR_BOX, TILE_FOR_BOX);
	// the shadow: the text's shape, blurred, turned black, squashed about the text's own middle row
	const shape = document.createElement("canvas");
	shape.width = w;
	shape.height = h;
	const sc = shape.getContext("2d")!;
	sc.filter = `blur(${sigma}px)`;
	sc.drawImage(text, 0, 0);
	sc.filter = "none";
	sc.globalCompositeOperation = "source-in";
	sc.fillStyle = "#000";
	sc.fillRect(0, 0, w, h);
	const rows = tc.getImageData(0, 0, w, h).data;
	let top = -1,
		bottom = -1;
	for (let y = 0; y < h; y++)
		for (let x = 3 + y * w * 4, end = x + w * 4; x < end; x += 4)
			if (rows[x]) {
				if (top < 0) top = y;
				bottom = y;
				break;
			}
	if (top < 0) {
		sharpCache.set(key, null);
		return null;
	}
	const img = document.createElement("canvas");
	img.width = w;
	img.height = h;
	const ic = img.getContext("2d")!;
	const mid = (top + bottom + 1) / 2;
	ic.setTransform(1, 0, 0, SHADOW_SQUASH, 0, mid * (1 - SHADOW_SQUASH));
	ic.globalAlpha = SHADOW_ALPHA;
	ic.drawImage(shape, 0, 0);
	ic.setTransform(1, 0, 0, 1, 0, 0);
	ic.globalAlpha = 1;
	ic.drawImage(text, 0, 0);
	const out = { img, x: pad, y: pad, unit };
	sharpCache.set(key, out);
	return out;
}
const TILE_FOR_BOX = 32; // any tile height works: drawMaptext only uses it to find the box, and the origin above cancels it
