// tidy-locals-lib.mjs - The shared part of tidy-locals.mjs and bundle-compare.mjs: where a translator temp ($N) is written and read.
import ts from "typescript";

export const K = ts.SyntaxKind;
export const isFn = (n) => ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n);
/** An identifier that names a variable (not a property name, label, key or type). */
export function isVarRef(n) {
	const p = n.parent;
	if (ts.isPropertyAccessExpression(p) && p.name === n) return false;
	if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isPropertySignature(p)) && p.name === n) return false;
	if (ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false;
	if (ts.isTypeReferenceNode(p) || ts.isQualifiedName(p)) return false;
	if ((ts.isFunctionExpression(p) || ts.isFunctionDeclaration(p)) && p.name === n) return false;
	return true;
}
export function idents(node, out = []) {
	const v = (n) => {
		if (ts.isIdentifier(n) && isVarRef(n)) out.push(n);
		ts.forEachChild(n, v);
	};
	v(node);
	return out;
}
export const mentions = (node, t) => idents(node).some((n) => n.text === t);
export const isAssignTo = (e, t) => ts.isBinaryExpression(e) && e.operatorToken.kind === K.EqualsToken && ts.isIdentifier(e.left) && e.left.text === t;
export const isAssignOp = (k) => k >= K.FirstAssignment && k <= K.LastAssignment;
export const isWriteNode = (n) => {
	const p = n.parent;
	if (ts.isBinaryExpression(p) && p.left === n && isAssignOp(p.operatorToken.kind)) return true;
	if ((ts.isPrefixUnaryExpression(p) || ts.isPostfixUnaryExpression(p)) && (p.operator === K.PlusPlusToken || p.operator === K.MinusMinusToken)) return true;
	if ((ts.isForOfStatement(p) || ts.isForInStatement(p)) && p.initializer === n) return true;
	return false;
};
export const inStatementList = (s) => ts.isBlock(s.parent) || ts.isSourceFile(s.parent) || ts.isCaseClause(s.parent) || ts.isDefaultClause(s.parent);
export const isTempName = (s) => /^\$\d+$/.test(s);
/** The function's line that declares the translator's temps: let $0: any, $1: any, $e: any; (no initializers). */
export const isTempLine = (st) =>
	ts.isVariableStatement(st) && st.declarationList.declarations.every((d) => ts.isIdentifier(d.name) && /^\$(\d+|e)$/.test(d.name.text) && !d.initializer);

/**
 * The webs of temp t in function fn: each is a statement d that surely writes t (t = e; or an if/else whose every branch does), then
 * s, the next statement in the same list that mentions t, which only reads it. Returns { webs, tangled } (tangled: why t doesn't
 * split into such webs). occ: t's identifiers in fn, its declarations left out. strict: an if branch holds the write alone (webExpr needs it).
 */
export function tempWebs(fn, t, occ, strict = false, skip = () => false) {
	const webs = [];
	const nested = (n) => {
		for (let p = n.parent; p && p !== fn; p = p.parent) if (isFn(p)) return true;
		return false;
	};
	if (occ.some(nested)) return { webs, tangled: "used in a nested function" };
	const DA = (s) => {
		if (ts.isVariableStatement(s) && s.declarationList.declarations.length === 1) {
			const d = s.declarationList.declarations[0];
			return ts.isIdentifier(d.name) && d.name.text === t && d.initializer && !mentions(d.initializer, t) ? [d.name] : null;
		}
		if (ts.isExpressionStatement(s) && isAssignTo(s.expression, t) && !mentions(s.expression.right, t)) return [s.expression.left];
		if (ts.isIfStatement(s) && s.elseStatement && !mentions(s.expression, t)) {
			const a = DA(s.thenStatement),
				b = DA(s.elseStatement);
			return a && b ? [...a, ...b] : null;
		}
		if (ts.isBlock(s)) {
			const ms = s.statements.filter((x) => mentions(x, t));
			return ms.length === 1 && (!strict || s.statements.length === 1) ? DA(ms[0]) : null;
		}
		return null;
	};
	const segment = (occ) => {
		for (let i = 0; i < occ.length;) {
			const o = occ[i];
			const isDecl = ts.isVariableDeclaration(o.parent) && o.parent.name === o && ts.isVariableStatement(o.parent.parent.parent);
			if (!isDecl && !(isAssignTo(o.parent, t) && o.parent.left === o && ts.isExpressionStatement(o.parent.parent)))
				return { tangled: "read before a sure write" };
			let d = isDecl ? o.parent.parent.parent : o.parent.parent;
			for (; !isDecl;) {
				const up = d.parent;
				if (ts.isBlock(up) && ts.isIfStatement(up.parent) && DA(up.parent)) d = up.parent;
				else if (ts.isIfStatement(up) && up.expression !== d && DA(up)) d = up;
				else break;
			}
			const writes = DA(d);
			if (!writes || !inStatementList(d)) return { tangled: "write not in a plain statement" };
			if (!writes.every((w, k) => occ[i + k] === w)) return { tangled: "writes out of order" };
			const list = d.parent.statements,
				at = list.indexOf(d);
			let s = null;
			for (let k = at + 1; k < list.length; k++)
				if (!skip(list[k]) && mentions(list[k], t)) {
					s = list[k];
					break;
				}
			const j0 = i + writes.length;
			let j = j0;
			if (s) while (j < occ.length && occ[j].pos >= s.pos && occ[j].end <= s.end) j++;
			// a switch: an if-chain that reads t in its conditions, while a branch writes t anew (a nested switch); only the
			// conditions belong to this web, each branch's own webs are found inside it (a later condition never runs after a branch)
			if (s && ts.isIfStatement(s)) {
				const conds = [],
					bodies = [];
				for (let c = s; c; c = ts.isIfStatement(c) ? c.elseStatement : null) {
					if (ts.isIfStatement(c)) {
						conds.push(c.expression);
						bodies.push(c.thenStatement);
					} else bodies.push(c);
				}
				const inS = occ.slice(j0, j);
				const condOcc = inS.filter((n) => conds.some((c) => n.pos >= c.pos && n.end <= c.end));
				if (condOcc.length && condOcc.length < inS.length && inS.some(isWriteNode)) {
					webs.push({ d, writes, s, reads: condOcc, list, at, decl: isDecl });
					for (const b of bodies) {
						const sub = segment(inS.filter((n) => n.pos >= b.pos && n.end <= b.end));
						if (sub) return sub;
					}
					i = j;
					continue;
				}
			}
			if (!s || j === j0) return { tangled: "a write nothing reads" };
			const reads = occ.slice(j0, j);
			if (reads.some(isWriteNode)) return { tangled: "written again where it is read" };
			webs.push({ d, writes, s, reads, list, at, decl: isDecl });
			i = j;
		}
		return null;
	};
	const bad = segment(occ);
	if (bad) return { webs, tangled: bad.tangled };
	webs.sort((a, b) => a.d.pos - b.d.pos);
	return { webs, tangled: null };
}

/** The expression a web's d computes: e for t = e;, c ? A : B for an if/else. text(node) gives a node's source. */
/** The value a write node stores: the right of t = e, or a declaration's initializer. */
export const rhsOf = (w) => (ts.isVariableDeclaration(w.parent) ? w.parent.initializer : w.parent.right);
export function webExpr(d, text) {
	if (ts.isBlock(d)) return webExpr(d.statements[0], text);
	if (ts.isVariableStatement(d)) {
		const e = d.declarationList.declarations[0].initializer;
		return { text: text(e), primary: isPrimary(e) };
	}
	if (ts.isExpressionStatement(d)) return { text: text(d.expression.right), primary: isPrimary(d.expression.right) };
	const c = text(d.expression),
		a = webExpr(d.thenStatement, text),
		b = webExpr(d.elseStatement, text);
	const part = (x) => (x.primary ? x.text : "(" + x.text + ")");
	return { text: part({ text: c, primary: isPrimary(d.expression) }) + " ? " + part(a) + " : " + part(b), primary: false };
}
export function isPrimary(e) {
	return (
		ts.isIdentifier(e) ||
		e.kind === K.ThisKeyword ||
		e.kind === K.NullKeyword ||
		e.kind === K.TrueKeyword ||
		e.kind === K.FalseKeyword ||
		ts.isStringLiteral(e) ||
		ts.isNumericLiteral(e) ||
		ts.isNoSubstitutionTemplateLiteral(e) ||
		ts.isTemplateExpression(e) ||
		ts.isPropertyAccessExpression(e) ||
		ts.isElementAccessExpression(e) ||
		ts.isCallExpression(e) ||
		ts.isParenthesizedExpression(e) ||
		ts.isArrayLiteralExpression(e)
	);
}
/** A spot where any expression may stand without parentheses: a template span, a call argument, an array item, the right of =. */
export function bareSlot(n) {
	const p = n.parent;
	return (
		ts.isTemplateSpan(p) ||
		(ts.isCallExpression(p) && p.arguments.includes(n)) ||
		ts.isArrayLiteralExpression(p) ||
		(ts.isBinaryExpression(p) && p.right === n && p.operatorToken.kind === K.EqualsToken) ||
		(ts.isVariableDeclaration(p) && p.initializer === n) ||
		ts.isExpressionStatement(p) ||
		ts.isParenthesizedExpression(p)
	);
}
/** A temp read inlined: the expression, in parentheses unless it is primary or the spot takes any expression. */
export const inlineText = (e, r) => (e.primary || bareSlot(r) ? e.text : "(" + e.text + ")");
/** The full lines a statement fills, or null when it shares a line. */
export function ownLines(text, st, sf) {
	const a = st.getStart(sf),
		ls = text.lastIndexOf("\n", a - 1) + 1;
	let le = text.indexOf("\n", st.end);
	if (le < 0) le = text.length;
	if (text.slice(ls, a).trim() || text.slice(st.end, le).trim()) return null;
	return [ls, Math.min(le + 1, text.length)];
}
