#!/usr/bin/env node
// bundle-compare.mjs - Proves a tidy of web/game changed nothing but names and layout: compares two builds of build/translated-tg.js (review-fixes step 7).
// Usage (from web/): node tools/bundle-compare.mjs BEFORE.js AFTER.js [--inline]
//   Each top-level statement is printed without comments or layout; in a proc or tail, every local becomes L, a declaration becomes
//   its assignment (null and empty ones go), f.vars lines go, and redundant parentheses go. Then the two must be equal, and the
//   locals must pair up one to one (a $N temp may split into several names). --inline also puts every one-read translator temp
//   back into where it is read, on both sides (what tidy-locals --pass inline does by hand), so an inlined temp compares equal.
//   Prints the procs whose collector roots (f.vars) lost a name that isn't a $N temp. Exit 1 on any difference.
import { readFileSync } from "node:fs";
import ts from "typescript";
import { K, rhsOf, idents, isTempLine, isTempName, tempWebs, webExpr, inlineText, isPrimary, bareSlot, isFn } from "./tidy-locals-lib.mjs";

const [beforePath, afterPath] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const doInline = process.argv.includes("--inline");
const printer = ts.createPrinter({ removeComments: true });

function procFn(st) {
	if (!ts.isExpressionStatement(st) || !ts.isCallExpression(st.expression)) return null;
	const c = st.expression;
	if (!ts.isPropertyAccessExpression(c.expression) || c.expression.expression.getText() !== "rt") return null;
	return c.arguments.find((a) => ts.isFunctionExpression(a)) ?? null;
}
/** The statement's text with every one-read temp web put back where it is read. */
function inlineAll(text) {
	for (let round = 0; round < 5000; round++) {
		const sf = ts.createSourceFile("x.js", text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
		const fn = procFn(sf.statements[0]);
		if (!fn) return text;
		const tl = fn.body.statements.find(isTempLine);
		const declTemps = [];
		const vd = (n) => {
			if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && isTempName(n.name.text) && n.initializer) declTemps.push(n.name.text);
			if (!isFn(n) || n === fn) ts.forEachChild(n, vd);
		};
		vd(fn.body);

		const fvars = fn.body.statements.filter(
			(s) => ts.isExpressionStatement(s) && ts.isBinaryExpression(s.expression) && s.expression.left.getText(sf) === "f.vars",
		);
		const all = idents(fn.body).filter(
			(n) => !(tl && tl.declarationList.declarations.some((d) => d.name === n)) && !fvars.some((s) => n.pos >= s.pos && n.end <= s.end),
		);
		const tempNames = new Set([
			...(tl ? tl.declarationList.declarations.map((d) => d.name.text) : []),
			...declTemps,
			...all.map((n) => n.text).filter(isTempName),
		]);
		let done = false;
		for (const t of tempNames) {
			if (!isTempName(t)) continue;
			const occ = all.filter((n) => n.text === t).sort((a, b) => a.pos - b.pos);
			const { webs, tangled } = tempWebs(fn, t, occ, true, (s) => fvars.includes(s));
			if (tangled) continue;
			for (const w of webs) {
				const e = webExpr(w.d, (n) => n.getText(sf));
				const simple = w.writes.length === 1 && isSimple(rhsOf(w.writes[0]));
				if (w.reads.length !== 1 && !simple) continue;
				if (idents(w.d).some((n) => isTempName(n.text) && n.text !== t)) continue;
				const edits = [[w.d.getStart(sf), w.d.end, ""], ...w.reads.map((r) => [r.getStart(sf), r.end, inlineText(e, r)])].sort((a, b) => b[0] - a[0]);
				for (const [a, b, s] of edits) text = text.slice(0, a) + s + text.slice(b);
				done = true;
				break;
			}
			if (done) break;
		}
		if (!done) return text;
	}
	return text;
}
export const isSimple = (e) =>
	ts.isIdentifier(e) ||
	e.kind === K.ThisKeyword ||
	ts.isStringLiteral(e) ||
	ts.isNumericLiteral(e) ||
	e.kind === K.NullKeyword ||
	(ts.isPrefixUnaryExpression(e) && e.operator === K.MinusToken && ts.isNumericLiteral(e.operand));

/** Canonical text of a top-level statement, and for a proc: its local names in order and its f.vars names. */
function canon(text, tab) {
	if (doInline && /\$\d/.test(text)) text = inlineAll(text);
	const sf = ts.createSourceFile("x.js", text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
	const st = sf.statements[0];
	const fn = procFn(st);
	if (!fn) return { text: sf.statements.map((s) => printer.printNode(ts.EmitHint.Unspecified, s, sf)).join("\n"), names: [], roots: [] };
	const params = new Set(fn.parameters.flatMap((p) => idents(p.name).map((n) => n.text)));
	const bound = new Set();
	const v = (n) => {
		if (ts.isVariableDeclaration(n)) for (const x of idents(n.name)) bound.add(x.text);
		if (ts.isParameter(n) && n.parent !== fn) for (const x of idents(n.name)) bound.add(x.text);
		ts.forEachChild(n, v);
	};
	v(fn.body);
	for (const p of params) bound.delete(p);
	const names = [],
		roots = [];
	const f = ts.factory;
	const tr = (ctx) => {
		const visit = (n) => {
			if (ts.isExpressionStatement(n) && ts.isBinaryExpression(n.expression) && n.expression.left.getText?.(sf) === "f.vars") {
				for (const x of idents(n.expression.right)) roots.push(x.text);
				return undefined;
			}
			if (
				ts.isVariableStatement(n) ||
				(ts.isVariableDeclarationList(n) && !ts.isForStatement(n.parent) && !ts.isForOfStatement(n.parent) && !ts.isForInStatement(n.parent))
			) {
				const list = ts.isVariableStatement(n) ? n.declarationList : n;
				const kept = list.declarations.filter((d) => d.initializer && d.initializer.kind !== K.NullKeyword);
				if (!kept.length) return undefined;
				const exprs = kept.map((d) => f.createBinaryExpression(ts.visitNode(d.name, visit), K.EqualsToken, ts.visitNode(d.initializer, visit)));
				return exprs.map((e) => f.createExpressionStatement(e));
			}
			if (ts.isParenthesizedExpression(n) && n.parent && (bareSlot(n) || isPrimary(n.expression))) return ts.visitNode(n.expression, visit);
			if (
				ts.isElementAccessExpression(n) &&
				ts.isIdentifier(n.expression) &&
				(n.expression.text === "$P" || n.expression.text === "$q") &&
				ts.isNumericLiteral(n.argumentExpression)
			)
				return f.createElementAccessExpression(n.expression, f.createStringLiteral(tab[n.expression.text][+n.argumentExpression.text] ?? "?"));
			if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "$M")
				return f.createPropertyAccessExpression(n.expression, tab.$M[n.name.text] ?? "x");
			if (ts.isIdentifier(n) && n.parent && bound.has(n.text) && isVarRefSafe(n)) {
				names.push(n.text);
				return f.createIdentifier("L");
			}
			return ts.visitEachChild(n, visit, ctx);
		};
		return (node) => ts.visitNode(node, visit);
	};
	const out = ts.transform(st, [tr]).transformed[0];
	return { text: printer.printNode(ts.EmitHint.Unspecified, out, sf), names, roots, path: st.expression.arguments[0].getText(sf) };
}
function isVarRefSafe(n) {
	const p = n.parent;
	if (ts.isPropertyAccessExpression(p) && p.name === n) return false;
	if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p)) && p.name === n) return false;
	if (ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false;
	if ((ts.isFunctionExpression(p) || ts.isFunctionDeclaration(p)) && p.name === n) return false;
	return true;
}
/** Every statement inside the bundle's file blocks, with that file's call-site tables ($P procs, $q vars, $M method sites). */
function topStatements(path) {
	const text = readFileSync(path, "utf8");
	const sf = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, false, ts.ScriptKind.JS);
	const out = [];
	for (const blk of sf.statements) {
		if (!ts.isBlock(blk)) {
			out.push({ text: text.slice(blk.getStart(sf), blk.end), tab: {} });
			continue;
		}
		const tab = { $P: [], $q: [], $M: {} };
		const sts = [];
		for (const s of blk.statements) {
			const st = text.slice(s.getStart(sf), s.end);
			if (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => ["$P", "$q", "$M", "$v"].includes(d.name.getText(sf)))) {
				for (const d of s.declarationList.declarations) {
					const nm = d.name.getText(sf),
						init = d.initializer;
					if ((nm === "$P" || nm === "$q") && ts.isCallExpression(init)) {
						const arr = init.arguments.find((a) => ts.isArrayLiteralExpression(a));
						tab[nm] = arr.elements.map((e) => e.text);
					} else if (nm === "$M" && ts.isObjectLiteralExpression(init))
						for (const p of init.properties) tab.$M[p.name.getText(sf)] = p.initializer.arguments[0].text;
				}
				continue;
			}
			sts.push(st);
		}
		for (const st of sts) out.push({ text: st, tab });
	}
	return out;
}
const A = topStatements(beforePath),
	B = topStatements(afterPath);
let bad = 0,
	rootNotes = 0;
if (A.length !== B.length) {
	console.log("statement count differs:", A.length, B.length);
	process.exit(1);
}
for (let i = 0; i < A.length; i++) {
	if (!process.env.FORCE && A[i].text === B[i].text && JSON.stringify(A[i].tab) === JSON.stringify(B[i].tab)) continue;
	const a = canon(A[i].text, A[i].tab),
		b = canon(B[i].text, B[i].tab);
	const where = a.path ?? "statement " + i;
	if (a.text !== b.text && process.env.DUMP && where.includes(process.env.DUMP))
		console.log("=== BEFORE\n" + a.text + "\n=== AFTER\n" + b.text + "\n=== RAW BEFORE\n" + A[i].text + "\n=== RAW AFTER\n" + B[i].text);
	if (a.text !== b.text) {
		if (bad++ < 8) {
			const al = a.text.split("\n"),
				bl = b.text.split("\n");
			let k = 0;
			while (k < al.length && al[k] === bl[k]) k++;
			console.log("DIFF " + where + "\n  before: " + (al[k] ?? "").trim().slice(0, 300) + "\n  after:  " + (bl[k] ?? "").trim().slice(0, 300));
		}
		continue;
	}
	// locals pair up: an after-name comes from one before-name; a before-name that isn't a temp goes to one after-name
	const fwd = new Map(),
		back = new Map();
	for (let k = 0; k < a.names.length; k++) {
		const x = a.names[k],
			y = b.names[k];
		(fwd.get(x) ?? fwd.set(x, new Set()).get(x)).add(y);
		(back.get(y) ?? back.set(y, new Set()).get(y)).add(x);
	}
	const err = [...back].filter(([, s]) => s.size > 1).map(([y, s]) => y + " <- " + [...s].join("+"));
	err.push(...[...fwd].filter(([x, s]) => s.size > 1 && !isTempName(x)).map(([x, s]) => x + " -> " + [...s].join("+")));
	if (err.length) {
		if (bad++ < 8) console.log("LOCALS " + where + ": " + err.join(", "));
		continue;
	}
	const lost = a.roots.filter((x) => !isTempName(x) && x !== "$e" && ![...(fwd.get(x) ?? [x])].some((y) => b.roots.includes(y)));
	if (lost.length && rootNotes++ < 20) console.log("ROOTS " + where + " lost " + lost.join(", "));
}
console.log("bundle-compare: " + A.length + " statements, " + bad + " differ" + (rootNotes ? ", " + rootNotes + " procs lost non-temp roots" : ""));
process.exit(bad || rootNotes ? 1 : 0);
