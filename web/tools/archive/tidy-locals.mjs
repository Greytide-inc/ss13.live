#!/usr/bin/env node
// tidy-locals.mjs - Renames the translator's leftover locals in web/game ($N temps, numbered names like banfolder_1) and puts one top-level local per line (review-fixes step 7).
// Usage (from web/): node tools/archive/tidy-locals.mjs [--apply] [--pass inline|temps|numbered|split] [--report FILE] PATH...
//   Without --apply it only reports. Each pass parses afresh: run inline (three times), temps, numbered, split, in that order.
//   inline: a temp read once, holding a value with no side effects that nothing between could change, goes back into its expression.
//   temps: the rest get a name taken from what they hold or where they are read (none when only a generic one fits).
//   The proof that nothing changed is tools/bundle-compare.mjs (before/after build/translated-tg.js).
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { resolve, relative } from "node:path";
import ts from "typescript";
import { procNameSets } from "../proc-calls.mjs";
import * as lib from "../tidy-locals-lib.mjs";

const web = resolve(import.meta.dirname, "../..");
const game = resolve(web, "game");
const TG = resolve(process.env.HOME, "Desktop/projects/tgstation"); // read only: the DM source the game was translated from
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const pass = argv.includes("--pass") ? argv[argv.indexOf("--pass") + 1] : "temps";
const reportAt = argv.includes("--report") ? argv[argv.indexOf("--report") + 1] : null;
const paths = argv.filter((a, i) => !a.startsWith("--") && !["--pass", "--report", "--names"].includes(argv[i - 1]));
const K = ts.SyntaxKind;

// ---- names a new local may never take ----------------------------------------------------------------------
const { globalProcs } = procNameSets(game);
const natives = new Set([...readFileSync(resolve(web, "src/vm/native-procs.ts"), "utf8").matchAll(/"\/proc\/(\w+)"/g)].map((m) => m[1]));
const defines = new Set([...readFileSync(resolve(game, "_defines.d.ts"), "utf8").matchAll(/declare const (\w+)/g)].map((m) => m[1]));
const SPECIAL =
	"list prob pick each new_ GLOB T P g fmt parent_proc truthy isEqual add subtract multiply divide rt f Value Frame src usr world global args vars dot self window document globalThis console process require module exports Math JSON Object Array String Number Boolean Symbol Map Set WeakMap Date Error Promise RegExp Function undefined NaN Infinity arguments eval name length";
const RESERVED =
	"break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await as any of type";
// proc name -> its argument names (the first rt.def of that name)
const PARAMS = new Map();
{
	const walkP = (d) => {
		for (const e of readdirSync(d)) {
			const p = resolve(d, e);
			if (statSync(p).isDirectory()) walkP(p);
			else if (e.endsWith(".ts"))
				for (const m of readFileSync(p, "utf8").matchAll(/rt\.def\("[^"]*\/(\w+)", function\*? \w*\(f: Frame((?:, \w+: Value)*)\)/g))
					if (!PARAMS.has(m[1]))
						PARAMS.set(
							m[1],
							[...m[2].matchAll(/, (\w+): Value/g)].map((x) => x[1]),
						);
		}
	};
	walkP(game);
}
const refused = new Set([...globalProcs, ...natives, ...defines, ...SPECIAL.split(" "), ...RESERVED.split(" ")]);

// ---- helpers ------------------------------------------------------------------------------------------------
const isFn = (n) => ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n);
/** An identifier that names a variable (not a property name, label or key). */
function isVarRef(n) {
	const p = n.parent;
	if (ts.isPropertyAccessExpression(p) && p.name === n) return false;
	if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isPropertySignature(p)) && p.name === n) return false;
	if (ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false;
	if (ts.isTypeReferenceNode(p) || ts.isQualifiedName(p)) return false;
	if (ts.isFunctionExpression(p) && p.name === n) return false;
	return true;
}
function idents(node, out = []) {
	const v = (n) => {
		if (ts.isIdentifier(n) && isVarRef(n)) out.push(n);
		ts.forEachChild(n, v);
	};
	v(node);
	return out;
}
const isAssignTo = (e, t) => ts.isBinaryExpression(e) && e.operatorToken.kind === K.EqualsToken && ts.isIdentifier(e.left) && e.left.text === t;
const unwrap = (e) => {
	for (;;) {
		if (ts.isParenthesizedExpression(e) || ts.isYieldExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) e = e.expression;
		else return e;
	}
};
const calleeName = (c) => {
	const e = c.expression;
	if (ts.isIdentifier(e)) return e.text;
	if (ts.isPropertyAccessExpression(e)) return (ts.isIdentifier(e.expression) && e.expression.text === "rt" ? "rt." : ".") + e.name.text;
	return null;
};
const okName = (s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && s.length <= 30;
const NAME_OF_CALL = {
	lowertext: "lowered",
	uppertext: "uppered",
	text2num: "number",
	num2text: "number_text",
	rand: "roll",
	pick: "picked",
	pickweight: "picked",
	round: "rounded",
	copytext: "part",
	replacetext: "replaced",
	html_encode: "encoded",
	html_decode: "decoded",
	bicon: "icon_html",
	ckey: "ckey_text",
	key_name: "key_text",
	key_name_admin: "admin_key_text",
	fmt: "text",
	T: "type",
	P: "proc_ref",
	sanitize: "sanitized",
	"rt.len": "count",
	"rt.world": "the_world",
	"rt.getStep": "step_turf",
	get_area: "area",
	"rt.bitAnd": "bits",
	"rt.bitOr": "bits",
	"rt.shiftLeft": "bits",
	"rt.shiftRight": "bits",
};
/** A name for what expression e holds, and whether it is a strong (specific) one. */
function exprName(e) {
	e = unwrap(e);
	if (ts.isCallExpression(e)) {
		const c = calleeName(e);
		if ((c === "rt.at" || c === "rt.index") && e.arguments[1] && ts.isStringLiteral(e.arguments[1]) && okName(e.arguments[1].text))
			return [e.arguments[1].text, true];
		if ((c === "rt.at" || c === "rt.index") && e.arguments[0]) {
			const [n] = exprName(e.arguments[0]);
			return n ? [n + "_entry", false] : ["entry", false];
		}
		if (c === "rt.fv" && ts.isStringLiteral(e.arguments[1])) return [e.arguments[1].text, true];
		if (c && NAME_OF_CALL[c.replace(/^\./, "")]) return [NAME_OF_CALL[c.replace(/^\./, "")], false];
		if (c && NAME_OF_CALL[c]) return [NAME_OF_CALL[c], false];
		const bare = c && c.replace(/^(rt)?\./, "");
		if (bare && /^get_\w+$/.test(bare)) return [bare.slice(4), true];
		if (bare) return [bare + "_result", false];
		return [null, false];
	}
	if (ts.isPropertyAccessExpression(e)) return okName(e.name.text) ? [e.name.text, true] : [null, false];
	if (e.kind === K.ThisKeyword) return ["self_ref", false];
	if (ts.isIdentifier(e) && okName(e.text + "_ref")) return [e.text + "_ref", false];
	if (ts.isNumericLiteral(e) || ts.isPrefixUnaryExpression(e) || ts.isBinaryExpression(e)) return ["number", false];
	if (ts.isConditionalExpression(e)) {
		const [a] = exprName(e.whenTrue),
			[b] = exprName(e.whenFalse);
		return [a && a === b ? a : null, false];
	}
	if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)) return ["text", false];
	return [null, false];
}
/** A name from where a read sits: the "word=" before it in a template, or the property it is written to. */
function ctxName(n) {
	const p = n.parent;
	if (ts.isTemplateSpan(p)) {
		const tpl = p.parent,
			i = tpl.templateSpans.indexOf(p),
			before = i === 0 ? tpl.head.text : tpl.templateSpans[i - 1].literal.text;
		const m = /([A-Za-z_][A-Za-z0-9_]*)\s*[=:]\s*['"]?$/.exec(before);
		if (m && okName(m[1])) return m[1].toLowerCase();
	}
	if (ts.isBinaryExpression(p) && p.right === n && p.operatorToken.kind === K.EqualsToken && ts.isPropertyAccessExpression(p.left)) return p.left.name.text;
	if (ts.isCallExpression(p) && p.arguments.includes(n)) {
		const c = calleeName(p),
			ps = c && PARAMS.get(c.replace(/^(rt)?\./, ""));
		const x = ps && ps[p.arguments.indexOf(n)];
		if (x && okName(x)) return x;
	}
	return null;
}
const STR_CALLS = new Set(
	"fmt key_name key_name_admin round text2num num2text copytext html_encode html_decode replacetext lowertext uppertext rand prob bicon ckey sanitize length findtext add_zero num2hex text isnum istext ismob isturf isobj isarea isloc ispath rt.len rt.bitAnd rt.bitOr rt.bitXor rt.shiftLeft rt.shiftRight rt.isEqual isEqual truthy".split(
		" ",
	),
);
/** True when e can never hold an object or list (so no collector root is needed for it). */
function nonObj(e) {
	e = ts.isParenthesizedExpression(e) ? nonObjParen(e) : e;
	if (e === true) return true;
	switch (e.kind) {
		case K.StringLiteral:
		case K.NoSubstitutionTemplateLiteral:
		case K.TemplateExpression:
		case K.NumericLiteral:
		case K.NullKeyword:
		case K.TrueKeyword:
		case K.FalseKeyword:
			return true;
		case K.PrefixUnaryExpression:
			return e.operator !== K.PlusPlusToken && e.operator !== K.MinusMinusToken;
		case K.ConditionalExpression:
			return nonObj(e.whenTrue) && nonObj(e.whenFalse);
		case K.BinaryExpression: {
			const o = e.operatorToken.kind;
			if (
				[
					K.EqualsEqualsEqualsToken,
					K.ExclamationEqualsEqualsToken,
					K.EqualsEqualsToken,
					K.ExclamationEqualsToken,
					K.LessThanToken,
					K.GreaterThanToken,
					K.LessThanEqualsToken,
					K.GreaterThanEqualsToken,
					K.AsteriskToken,
					K.SlashToken,
					K.PercentToken,
					K.AmpersandToken,
					K.BarToken,
					K.CaretToken,
					K.LessThanLessThanToken,
					K.GreaterThanGreaterThanToken,
				].includes(o)
			)
				return true;
			if (o === K.PlusToken) return isStr(e.left) || isStr(e.right) || (nonObj(e.left) && nonObj(e.right));
			if (o === K.MinusToken) return nonObj(e.left) && nonObj(e.right);
			return false;
		}
		case K.CallExpression: {
			const c = calleeName(e);
			return !!c && STR_CALLS.has(c.replace(/^\./, "rt."));
		}
		case K.YieldExpression: {
			const u = unwrap(e);
			return ts.isCallExpression(u) && STR_CALLS.has(calleeName(u) ?? "");
		}
	}
	return false;
}
const nonObjParen = (e) => unwrap(e);
const isStr = (e) =>
	ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e) || (ts.isCallExpression(e) && calleeName(e) === "fmt");
const SAFE_CALLS = new Set(["rt.at", "rt.index", "T", "P", "isEqual", "truthy", "fmt", "rt.len", "rt.initial", "rt.worldTime"]);
/** True when evaluating these if-conditions can't reach a collector safe point (a proc call, a new, a sleep). */
function condsSafe(conds) {
	let ok = true;
	const v = (n) => {
		if (ts.isYieldExpression(n) || ts.isNewExpression(n) || ts.isTaggedTemplateExpression(n)) ok = false;
		else if (ts.isCallExpression(n) && !SAFE_CALLS.has(calleeName(n) ?? "")) ok = false;
		if (isFn(n)) ok = false;
		ts.forEachChild(n, v);
	};
	for (const c of conds) v(c);
	return ok;
}
const lineStart = (text, pos) => text.lastIndexOf("\n", pos - 1) + 1;
const lineEnd = (text, pos) => {
	const e = text.indexOf("\n", pos);
	return e < 0 ? text.length : e;
};

// ---- the procs of a file ------------------------------------------------------------------------------------
function procFunctions(sf) {
	const out = [];
	for (const st of sf.statements) {
		if (!ts.isExpressionStatement(st) || !ts.isCallExpression(st.expression)) continue;
		const c = st.expression,
			e = c.expression;
		if (!ts.isPropertyAccessExpression(e) || e.expression.getText(sf) !== "rt" || !["def", "tail"].includes(e.name.text)) continue;
		const fn = c.arguments.find((a) => ts.isFunctionExpression(a));
		if (fn && fn.body) out.push({ fn, path: c.arguments[0].getText(sf) });
	}
	return out;
}
function fileTopNames(sf) {
	const out = new Set();
	for (const st of sf.statements) {
		if (ts.isImportDeclaration(st) && st.importClause) {
			const ic = st.importClause;
			if (ic.name) out.add(ic.name.text);
			if (ic.namedBindings) {
				if (ts.isNamespaceImport(ic.namedBindings)) out.add(ic.namedBindings.name.text);
				else for (const s of ic.namedBindings.elements) out.add(s.name.text);
			}
		} else if (ts.isVariableStatement(st)) {
			for (const d of st.declarationList.declarations) for (const n of idents(d.name)) out.add(n.text);
		} else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) out.add(st.name.text);
	}
	return out;
}
const dmWords = new Map();
function dmText(sf) {
	const m = /^\/\/ Based on \/tg\/station's (\S+?)\.?\n/.exec(sf.text);
	if (!m) return "";
	if (!dmWords.has(m[1])) dmWords.set(m[1], existsSync(resolve(TG, m[1])) ? readFileSync(resolve(TG, m[1]), "utf8") : "");
	return dmWords.get(m[1]);
}

// ---- pass "temps": the translator's $N locals -----------------------------------------------------------------
const isTempLine = (st) =>
	ts.isVariableStatement(st) && st.declarationList.declarations.every((d) => ts.isIdentifier(d.name) && /^\$(\d+|e)$/.test(d.name.text) && !d.initializer);

function tempsPass(file, sf, text, rep) {
	const edits = [];
	const hasValue = /import type \{[^}]*\bValue\b/.test(text);
	const top = fileTopNames(sf);
	for (const { fn, path } of procFunctions(sf)) {
		const body = fn.body,
			tempSt = body.statements.find(isTempLine);
		const declTemps = new Map(); // $N declared with a value (let $0: any = e;) -> its declaration
		const vd = (n) => {
			if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && lib.isTempName(n.name.text) && n.initializer) declTemps.set(n.name.text, n);
			if (!isFn(n)) ts.forEachChild(n, vd);
		};
		ts.forEachChild(body, vd);
		const where = relative(web, file) + ":" + (sf.getLineAndCharacterOfPosition(fn.getStart(sf)).line + 1) + " " + path;
		const all = idents(body).filter((n) => !(tempSt && n.parent === tempSt.declarationList.declarations.find((d) => d.name === n)));
		const taken0 = new Set([...idents(fn).map((n) => n.text), ...top]);
		const usedHere = new Set();
		for (const [t, d] of declTemps) {
			if (tempSt && tempSt.declarationList.declarations.some((x) => x.name.text === t)) throw new Error(where + ": " + t + " declared twice");
			const occ = all.filter((n) => n.text === t);
			const names = [];
			const [en, strong] = exprName(d.initializer);
			if (en && strong) names.push(en);
			for (const n of occ)
				if (!(ts.isVariableDeclaration(n.parent) && n.parent.name === n)) {
					const c = ctxName(n);
					if (c) names.push(c);
				}
			if (en) names.push(en);
			const nm = names.flatMap(alts).find((x) => okName(x) && !refused.has(x) && !taken0.has(x) && !usedHere.has(x));
			if (!nm) {
				rep.left.push(where + " " + t + ": declared temp, no free name (" + names.join(",") + ")");
				continue;
			}
			usedHere.add(nm);
			rep.declared++;
			rep.names.push(where + " " + t + " -> " + nm + " (declared)");
			for (const n of occ) edits.push([n.getStart(sf), n.end, nm]);
		}
		if (!tempSt) continue;
		const temps = tempSt.declarationList.declarations.map((d) => d.name.text);
		const taken = new Set([...idents(fn).map((n) => n.text), ...top, ...usedHere]);
		const used = new Map(); // new name -> [scope blocks of in-place consts] or "root"
		const free = (name, block) => {
			if (!name || !okName(name) || refused.has(name) || taken.has(name) || /^\$/.test(name)) return false;
			const u = used.get(name);
			if (!u) return true;
			if (u === "root" || !block) return false;
			return u.every((b) => !(b.pos <= block.pos && block.end <= b.end) && !(block.pos <= b.pos && b.end <= block.end));
		};
		const take = (name, block) => {
			if (!block) used.set(name, "root");
			else used.set(name, [...(used.get(name) || []), block]);
		};
		const keep = []; // temps that stay as they are
		const rooted = []; // new top-level lets
		for (const t of temps) {
			const occ = all.filter((n) => n.text === t).sort((a, b) => a.pos - b.pos);
			if (t === "$e") {
				if (occ.length) keep.push(t);
				continue;
			}
			if (!occ.length) {
				rep.dropped++;
				continue;
			}
			const { webs, tangled } = lib.tempWebs(fn, t, occ, false);
			if (tangled) {
				const names = [];
				for (const n of occ) {
					if (isAssignTo(n.parent, t) && n.parent.left === n) {
						const [x, strong] = exprName(n.parent.right);
						if (x) names.push(x);
						if (x && strong) names.push(x, x);
					} else {
						const c = ctxName(n);
						if (c) names.push(c);
					}
				}
				const pick = mostCommon(names);
				const nm = pick && alts(pick).find((x) => free(x, null));
				if (!nm) {
					keep.push(t);
					rep.left.push(where + " " + t + ": " + tangled + (pick ? ", name " + pick + " taken" : ", no name"));
					continue;
				}
				take(nm, null);
				rep.names.push(where + " " + t + " -> " + nm + " (tangled)");
				rooted.push({ name: nm, init: false });
				for (const n of occ) edits.push([n.getStart(sf), n.end, nm]);
				rep.tangled++;
				continue;
			}
			// classify each web
			for (const w of webs) {
				const single = w.writes.length === 1 && ts.isExpressionStatement(w.d);
				const rhs = w.writes.map((x) => x.parent.right);
				w.nonObj = rhs.every(nonObj);
				if (single && ts.isIfStatement(w.s) && w.at + 1 === w.list.indexOf(w.s)) {
					const conds = [];
					for (let c = w.s; c && ts.isIfStatement(c); c = c.elseStatement) conds.push(c.expression);
					if (w.reads.every((r) => conds.some((c) => r.pos >= c.pos && r.end <= c.end)) && condsSafe(conds)) w.kind = "subject";
				}
				if (!w.kind && single && w.nonObj && w.d.parent !== body) w.kind = "const";
				if (!w.kind) w.kind = "root";
				const en = rhs.map(exprName),
					strongE = en.every(([x, s]) => x && s) && new Set(en.map(([x]) => x)).size === 1 ? en[0][0] : null,
					weakE = en.every(([x]) => x) && new Set(en.map(([x]) => x)).size === 1 ? en[0][0] : null,
					ctx = mostCommon(w.reads.map(ctxName).filter(Boolean));
				w.names = [strongE, ctx, weakE].filter(Boolean);
			}
			const roots = webs.filter((w) => w.kind === "root");
			const merge = roots.length > 1 && roots.some((w) => !w.nonObj);
			const plan = [];
			let failed = null;
			const local = new Map(); // tentative takes, undone on failure
			const tryName = (cands, block) => {
				for (const c of cands) for (const x of alts(c)) if (free(x, block) && !local.has(x)) return x;
				return null;
			};
			let keepRoots = false; // roots stay on $N, the rest is named (only when no root can hold an object longer for it)
			if (merge) {
				const nm = tryName([...new Set(roots.flatMap((w) => w.names))], null);
				if (!nm) failed = "merged roots, no free name (" + roots.flatMap((w) => w.names).join(",") + ")";
				else {
					local.set(nm, null);
					for (const w of roots) plan.push([w, nm]);
				}
			}
			for (const w of webs) {
				if (failed) break;
				if (merge && w.kind === "root") continue;
				const block = w.kind === "root" ? null : w.d.parent;
				const nm = tryName(w.names, block);
				if (!nm && w.kind === "root" && roots.every((x) => x.nonObj)) {
					keepRoots = true;
					continue;
				}
				if (!nm) {
					failed = w.kind + " web, no free name (" + (w.names.join(",") || "none") + ")";
					break;
				}
				if (w.kind === "root") local.set(nm, null);
				plan.push([w, nm]);
				take(nm, block); // in-place consts may share a name with ones in other blocks
			}
			if (failed) {
				for (const [w, nm] of plan)
					if (used.get(nm) && used.get(nm) !== "root")
						used.set(
							nm,
							used.get(nm).filter((b) => b !== w.d.parent),
						);
				keep.push(t);
				rep.left.push(where + " " + t + ": " + failed);
				continue;
			}
			if (keepRoots) {
				keep.push(t);
				rep.left.push(where + " " + t + ": some root webs keep $N, no free name");
			}
			const rootNames = new Set();
			for (const [w, nm] of plan) {
				rep[w.kind]++;
				rep.names.push(
					where +
						" " +
						t +
						" -> " +
						nm +
						" (" +
						w.kind +
						") @" +
						(sf.getLineAndCharacterOfPosition(w.d.getStart(sf)).line + 1) +
						" | " +
						w.d.getText(sf).replace(/\s+/g, " ").slice(0, 110) +
						" || " +
						w.s.getText(sf).replace(/\s+/g, " ").slice(0, 120),
				);
				if (w.kind === "root") {
					take(nm, null);
					if (!rootNames.has(nm)) rooted.push({ name: nm, init: true });
					rootNames.add(nm);
					for (const n of [...w.writes, ...w.reads]) edits.push([n.getStart(sf), n.end, nm]);
				} else {
					const wr = w.writes[0];
					edits.push([wr.getStart(sf), wr.end, "const " + nm]);
					for (const n of w.reads) edits.push([n.getStart(sf), n.end, nm]);
				}
			}
		}
		// the temp line: one line per new rooted local, then what stays
		const ls = lineStart(text, tempSt.getStart(sf)),
			le = lineEnd(text, tempSt.end),
			indent = /^\s*/.exec(text.slice(ls, le))[0];
		if (text.slice(tempSt.end, le).trim()) throw new Error(where + ": something follows the temp line");
		const ty = hasValue ? "Value" : "any";
		const lines = [
			...rooted.map((r) => indent + "let " + r.name + ": " + ty + (r.init ? " = null;" : ";")),
			...keep.map((k) => indent + "let " + k + ": any;"),
		];
		edits.push([ls, le + 1, lines.map((l) => l + "\n").join("")]);
		rep.tempLines++;
	}
	return edits;
}
const alts = (c) => (GENERIC.has(c) || /_(result|ref|entry)$/.test(c) ? [] : [c, c + "_value"]);
// names that say nothing more than $N does: such a temp keeps its $N
const GENERIC = new Set(["text", "number", "entry", "self_ref", "type", "the_world", "bits", "count"]);
function mostCommon(xs) {
	const c = new Map();
	for (const x of xs) c.set(x, (c.get(x) || 0) + 1);
	let best = null;
	for (const [x, n] of c) if (!best || n > c.get(best)) best = x;
	return best;
}

// ---- pass "inline": a temp that holds a side-effect-free value read once goes back where it is read --------------
const PURE_CALLS = new Set([
	"rt.initial",
	"rt.worldTime",
	"fmt",
	"T",
	"P",
	"rt.at",
	"rt.index",
	"isEqual",
	"truthy",
	"rt.len",
	"rt.istype",
	"rt.bitAnd",
	"rt.bitOr",
	"rt.bitXor",
	"rt.shiftLeft",
	"rt.shiftRight",
]);
/** No call (but PURE_CALLS), new, yield, assignment, ++/--, delete or nested function in n; tempOk: assignments to a $N temp are allowed (their right sides are still checked). */
function pure(n, tempOk = false) {
	let ok = true;
	const v = (x) => {
		if (!ok) return;
		if (ts.isYieldExpression(x) || ts.isNewExpression(x) || ts.isDeleteExpression(x) || ts.isTaggedTemplateExpression(x) || isFn(x)) ok = false;
		else if (ts.isCallExpression(x) && !PURE_CALLS.has(calleeName(x) ?? "")) ok = false;
		else if (
			ts.isBinaryExpression(x) &&
			lib.isAssignOp(x.operatorToken.kind) &&
			!(tempOk && x.operatorToken.kind === K.EqualsToken && ts.isIdentifier(x.left) && lib.isTempName(x.left.text))
		)
			ok = false;
		else if ((ts.isPrefixUnaryExpression(x) || ts.isPostfixUnaryExpression(x)) && (x.operator === K.PlusPlusToken || x.operator === K.MinusMinusToken))
			ok = false;
		else if (!tempOk && ts.isIdentifier(x) && lib.isTempName(x.text)) ok = false;
		ts.forEachChild(x, v);
	};
	v(n);
	return ok;
}
/** The leaves (values) and conditions of a web's d: t = e; or if (c) {t = A} else {t = B}. */
function webParts(d, leaves = [], conds = []) {
	if (ts.isBlock(d)) return webParts(d.statements[0], leaves, conds);
	if (ts.isVariableStatement(d)) leaves.push(d.declarationList.declarations[0].initializer);
	else if (ts.isExpressionStatement(d)) leaves.push(d.expression.right);
	else {
		conds.push(d.expression);
		webParts(d.thenStatement, leaves, conds);
		webParts(d.elseStatement, leaves, conds);
	}
	return { leaves, conds };
}
function inlinePass(file, sf, text, rep) {
	const edits = [];
	for (const { fn, path } of procFunctions(sf)) {
		const body = fn.body,
			tempSt = body.statements.find(lib.isTempLine);
		const declTemps = [];
		const vd = (n) => {
			if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && lib.isTempName(n.name.text) && n.initializer) declTemps.push(n.name.text);
			if (!isFn(n)) ts.forEachChild(n, vd);
		};
		ts.forEachChild(body, vd);
		if (!tempSt && !declTemps.length) continue;
		const where = relative(web, file) + ":" + (sf.getLineAndCharacterOfPosition(fn.getStart(sf)).line + 1) + " " + path;
		// rooted names: arguments and top-level locals (the collector sees them), and this
		const rootedNames = new Set(fn.parameters.flatMap((p) => lib.idents(p.name).map((n) => n.text)));
		for (const st of body.statements)
			if (ts.isVariableStatement(st) && st !== tempSt && !(st.declarationList.flags & ts.NodeFlags.Const))
				for (const d of st.declarationList.declarations) for (const n of lib.idents(d.name)) rootedNames.add(n.text);
		const all = lib.idents(body).filter((n) => !(tempSt && tempSt.declarationList.declarations.some((d) => d.name === n)));
		const removed = [];
		const tempNames = new Set([...(tempSt ? tempSt.declarationList.declarations.map((d) => d.name.text) : []), ...declTemps]);
		for (const t of tempNames) {
			if (!lib.isTempName(t)) continue;
			const occ = all.filter((n) => n.text === t).sort((a, b) => a.pos - b.pos);
			const { webs, tangled } = lib.tempWebs(fn, t, occ, true);
			if (tangled) continue;
			const verdicts = [];
			for (const w of webs) {
				const { leaves, conds } = webParts(w.d);
				const simple = w.writes.length === 1 && isSimpleLeaf(leaves[0]);
				const why = (() => {
					if (w.reads.length !== 1 && !simple) return "read " + w.reads.length + " times";
					if (!conds.every((c) => pure(c))) return "condition not side-effect-free";
					// a value that may be an object needs a root while it waits: this, an argument or top-level local, usr/src/args;
					// a var of one of those is held by its owner, so it may wait only if nothing after the read in its statement can free it
					const rootedRef = (l) =>
						l.kind === K.ThisKeyword ||
						(ts.isIdentifier(l) && (rootedNames.has(l.text) || defines.has(l.text))) ||
						["f.usr", "f.src"].includes(l.getText(sf)) ||
						(ts.isElementAccessExpression(l) && l.expression.getText(sf) === "f.args" && ts.isNumericLiteral(l.argumentExpression));
					const propRef = (l) => ts.isPropertyAccessExpression(l) && (rootedRef(l.expression) || propRef(l.expression));
					for (const l of leaves) {
						if (!pure(l)) return "value not side-effect-free";
						if (nonObj(l) || rootedRef(l)) continue;
						if (!propRef(l)) return "value may be an object";
						if (w.reads.length !== 1) return "an owner's var read more than once";
						const r = w.reads[0];
						let after = true;
						const va = (x) => {
							if (!after) return;
							if (x.end <= r.end || x.getStart(sf) >= w.s.end) return;
							if (x.getStart(sf) >= r.end && !pure(x, true)) {
								after = false;
								return;
							}
							ts.forEachChild(x, va);
						};
						va(w.s);
						if (!after) return "an owner's var, and its statement can free things after the read";
					}
					// this.x and this.f() lower to src's own faster paths, so a this that is read as a receiver stays named
					if (
						leaves.some((l) => l.kind === K.ThisKeyword) &&
						w.reads.some((r) => (ts.isPropertyAccessExpression(r.parent) || ts.isElementAccessExpression(r.parent)) && r.parent.expression === r)
					)
						return "this as a receiver";
					for (const r of w.reads)
						for (let p = r.parent; p && p !== w.s.parent; p = p.parent) if (ts.isIterationStatement(p, false) || isFn(p)) return "read in a loop";
					// nothing between the write and the last read may change what the value reads; a constant or a rooted name
					// (this, a literal, an argument or top-level local, usr, src) can only change by an assignment to it
					const constLeaf = (l) =>
						l.kind === K.ThisKeyword ||
						(isSimpleLeaf(l) && !ts.isIdentifier(l)) ||
						ts.isNoSubstitutionTemplateLiteral(l) ||
						(ts.isIdentifier(l) && defines.has(l.text));
					const nameLeaf = (l) => (ts.isIdentifier(l) && rootedNames.has(l.text)) || ["f.usr", "f.src"].includes(l.getText(sf));
					const last = w.reads[w.reads.length - 1].getStart(sf);
					const cheap = !conds.length && leaves.every((l) => constLeaf(l) || nameLeaf(l));
					if (cheap) {
						const lt = new Set(leaves.filter(nameLeaf).map((l) => l.getText(sf)));
						let bad = null;
						const vc = (x) => {
							if (bad || x.end <= w.d.end || x.getStart(sf) >= last) return;
							if (isFn(x)) bad = "a nested function between write and read";
							else if (
								(ts.isBinaryExpression(x) && lib.isAssignOp(x.operatorToken.kind) && lt.has(x.left.getText(sf))) ||
								((ts.isPrefixUnaryExpression(x) || ts.isPostfixUnaryExpression(x)) && lt.has(x.operand.getText(sf)))
							)
								bad = "its source is assigned between write and read";
							ts.forEachChild(x, vc);
						};
						vc(body);
						if (bad) return bad;
					}
					if (cheap) {
						// the full side-effect check below is not needed
					} else {
						let ok = true;
						const v = (x) => {
							if (!ok) return;
							if (x.end <= w.d.end) return;
							if (x.getStart(sf) >= last) return;
							if (x.pos >= w.d.end && x.end <= last && !pure(x, true)) {
								ok = false;
								return;
							}
							ts.forEachChild(x, v);
						};
						v(body);
						if (!ok) return "a side effect between write and read";
					}
					const names = new Set(leaves.flatMap((l) => lib.idents(l).map((n) => n.text)));
					for (const n of lib.idents(w.s)) if (names.has(n.text) && lib.isWriteNode(n)) return "its source is written where it is read";
					const leafTexts = leaves.map((l) => l.getText(sf));
					let written = false;
					const vw = (x) => {
						if (ts.isBinaryExpression(x) && lib.isAssignOp(x.operatorToken.kind)) {
							const lt = x.left.getText(sf);
							if (leafTexts.some((s) => s === lt || s.startsWith(lt + ".") || s.startsWith(lt + "["))) written = true;
						}
						ts.forEachChild(x, vw);
					};
					vw(w.s);
					if (written) return "its source is written where it is read";
					if (!lib.ownLines(text, w.d, sf)) return "write shares a line";
					return null;
				})();
				verdicts.push([w, why]);
			}
			// a declaring web goes only with every other web of its temp (they need the declaration)
			const allOk = verdicts.every(([, why]) => !why);
			for (let [w, why] of verdicts) {
				if (!why && w.decl && !allOk) why = "declared here, kept for its other uses";
				if (why) {
					rep.left.push(where + " " + t + " @" + (sf.getLineAndCharacterOfPosition(w.d.getStart(sf)).line + 1) + ": " + why);
					continue;
				}
				const e = lib.webExpr(w.d, (n) => n.getText(sf));
				const [a, b] = lib.ownLines(text, w.d, sf);
				edits.push([a, b, ""]);
				for (const r of w.reads) edits.push([r.getStart(sf), r.end, lib.inlineText(e, r)]);
				removed.push(w);
				rep.inlined++;
			}
		}
		// a read inside another inlined web's write would be cut twice
		for (const w of removed)
			for (const x of removed) if (x !== w && x.reads.some((r) => r.pos >= w.d.pos && r.end <= w.d.end)) throw new Error(where + ": nested inline");
	}
	return edits;
}
const isSimpleLeaf = (e) =>
	ts.isIdentifier(e) ||
	e.kind === K.ThisKeyword ||
	ts.isStringLiteral(e) ||
	ts.isNumericLiteral(e) ||
	e.kind === K.NullKeyword ||
	(ts.isPrefixUnaryExpression(e) && e.operator === K.MinusToken && ts.isNumericLiteral(e.operand));

// ---- pass "numbered": locals named like banfolder_1 ----------------------------------------------------------
function numberedPass(file, sf, text, rep) {
	const edits = [];
	const top = fileTopNames(sf),
		dm = dmText(sf);
	for (const { fn, path } of procFunctions(sf)) {
		const where = relative(web, file) + ":" + (sf.getLineAndCharacterOfPosition(fn.getStart(sf)).line + 1) + " " + path;
		const params = new Set(fn.parameters.flatMap((p) => idents(p.name).map((n) => n.text)));
		const decls = [];
		const v = (n) => {
			if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) decls.push(n);
			ts.forEachChild(n, v);
		};
		v(fn.body);
		const refs = idents(fn);
		const taken = new Set([...refs.map((n) => n.text), ...top]);
		const done = new Set();
		for (const d of decls) {
			const old = d.name.text,
				m = /^([A-Za-z_][A-Za-z0-9_]*?)_(\d+)$/.exec(old);
			if (!m || params.has(old) || done.has(old)) continue;
			done.add(old);
			if (dm && new RegExp("\\b" + old + "\\b").test(dm)) continue; // a DM name
			if (refs.some((n) => n.text === old && ts.isShorthandPropertyAssignment(n.parent))) {
				rep.left.push(where + " " + old + ": used as a {shorthand} key");
				continue;
			}
			const isConst = !!(d.parent.flags & ts.NodeFlags.Const);
			const [en, strong] = isConst && d.initializer ? exprName(d.initializer) : [null, false];
			const cands = isConst && d.initializer ? [m[1], en, en && en + "_value"] : [m[1]];
			if (isConst && d.initializer && strong) cands.unshift(en);
			const nm = cands.find((x) => x && okName(x) && !refused.has(x) && !taken.has(x));
			if (!nm) {
				rep.left.push(where + " " + old + ": " + cands.filter(Boolean).join("/") + " taken");
				continue;
			}
			taken.add(nm);
			rep.renamed++;
			for (const n of refs) if (n.text === old) edits.push([n.getStart(sf), n.end, nm]);
		}
	}
	return edits;
}

// ---- pass "split": one top-level local per line --------------------------------------------------------------
function splitPass(file, sf, text, rep) {
	const edits = [];
	for (const { fn } of procFunctions(sf))
		for (const st of fn.body.statements) {
			if (!ts.isVariableStatement(st) || st.declarationList.declarations.length < 2) continue;
			const ls = lineStart(text, st.getStart(sf)),
				le = lineEnd(text, st.end);
			if (text.slice(ls, st.getStart(sf)).trim() || text.slice(st.end, le).trim() || text.slice(st.getStart(sf), st.end).includes("\n")) {
				rep.left.push(relative(web, file) + ":" + (sf.getLineAndCharacterOfPosition(st.getStart(sf)).line + 1) + ": declaration line not alone");
				continue;
			}
			const indent = /^\s*/.exec(text.slice(ls, le))[0],
				kw = st.declarationList.flags & ts.NodeFlags.Const ? "const" : st.declarationList.flags & ts.NodeFlags.Let ? "let" : "var";
			edits.push([ls, le, st.declarationList.declarations.map((d) => indent + kw + " " + d.getText(sf) + ";").join("\n")]);
			rep.split++;
		}
	return edits;
}

// ---- driver -------------------------------------------------------------------------------------------------
const files = [];
const walk = (p) => {
	if (statSync(p).isDirectory()) for (const e of readdirSync(p).sort()) walk(resolve(p, e));
	else if (p.endsWith(".ts") && !p.endsWith(".d.ts")) files.push(p);
};
for (const p of paths.length ? paths : [game]) walk(resolve(p));
const rep = {
	files: 0,
	dropped: 0,
	tangled: 0,
	subject: 0,
	const: 0,
	root: 0,
	renamed: 0,
	split: 0,
	inlined: 0,
	declared: 0,
	tempLines: 0,
	left: [],
	names: [],
};
const PASS = { inline: inlinePass, temps: tempsPass, numbered: numberedPass, split: splitPass }[pass];
if (!PASS) throw new Error("unknown --pass " + pass);
for (const file of files) {
	const text = readFileSync(file, "utf8");
	const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
	const edits = PASS(file, sf, text, rep).sort((a, b) => b[0] - a[0]);
	if (!edits.length) continue;
	for (let i = 1; i < edits.length; i++) if (edits[i][1] > edits[i - 1][0]) throw new Error(relative(web, file) + ": overlapping edits at " + edits[i][0]);
	let out = text;
	for (const [a, b, s] of edits) out = out.slice(0, a) + s + out.slice(b);
	rep.files++;
	if (apply) writeFileSync(file, out);
}
const { left, names, ...counts } = rep;
if (argv.includes("--names")) writeFileSync(argv[argv.indexOf("--names") + 1], names.join("\n") + "\n");
console.log(JSON.stringify(counts), "left:", left.length);
if (reportAt) writeFileSync(reportAt, left.join("\n") + "\n");
