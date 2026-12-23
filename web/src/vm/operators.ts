// DM's arithmetic, bit and comparison operators on values (BYOND 511 wording for their errors). Split out of interpreter.ts.

import { DMList, DMObject, listAdd, listAnd, listOr, listSubtract, listXor } from "./objects.js";
import { DMRuntimeError, describe, toInt, type Value } from "./value.js";

export function num(v: Value): number {
	return typeof v === "number" ? v : 0;
}

/**
 * Built-in operators on objects (matrices): set by natives-misc. Returns undefined when it doesn't
 * apply, and the operator then raises its usual error. Checked only after the number/list paths.
 */
export const objectOperators: { hook: ((op: "+" | "-" | "*" | "/", a: Value, b: Value) => Value | undefined) | null } = { hook: null };
function objectOp(op: "+" | "-" | "*" | "/", a: Value, b: Value): Value | undefined {
	return objectOperators.hook ? objectOperators.hook(op, a, b) : undefined;
}

// BYOND 511 wording, measured: + and - say "type mismatch", * and / say "Undefined operation".
function typeMismatch(a: Value, op: string, b: Value): DMRuntimeError {
	return new DMRuntimeError(`type mismatch: ${describe(a)} ${op} ${describe(b)}`);
}
function undefinedOp(a: Value, op: string, b: Value): DMRuntimeError {
	return new DMRuntimeError(`Undefined operation: ${describe(a)} ${op} ${describe(b)}`);
}

export function add(a: Value, b: Value): Value {
	if (typeof a === "number" && typeof b === "number") return a + b;
	if (a instanceof DMList) return listAdd(a, b);
	if (typeof a === "string" && typeof b === "string") return a + b;
	if (a === null) return b;
	if (b === null) return a;
	const o = objectOp("+", a, b);
	if (o !== undefined) return o;
	throw typeMismatch(a, "+", b);
}

export function subtract(a: Value, b: Value): Value {
	if (typeof a === "number" && typeof b === "number") return a - b;
	if (a instanceof DMList) return listSubtract(a, b);
	if (a === null && (typeof b === "number" || b === null)) return -num(b);
	if (b === null && typeof a === "number") return a;
	const o = objectOp("-", a, b);
	if (o !== undefined) return o;
	throw typeMismatch(a, "-", b);
}

export function multiply(a: Value, b: Value): Value {
	if ((typeof a === "number" || a === null) && (typeof b === "number" || b === null)) {
		const x = num(a);
		const y = num(b);
		// Measured: BYOND 511 gives 0 (not NaN) for inf * 0.
		if (x === 0 || y === 0) return 0;
		return x * y;
	}
	// Measured: an object operand says "type mismatch", while text and lists say "Undefined operation".
	if (a instanceof DMObject || b instanceof DMObject) {
		const o = objectOp("*", a, b);
		if (o !== undefined) return o;
		throw typeMismatch(a, "*", b);
	}
	throw undefinedOp(a, "*", b);
}

export function divide(a: Value, b: Value): Value {
	if (a === null) return 0;
	if (typeof a === "number" && (typeof b === "number" || b === null)) {
		const y = num(b);
		if (y === 0) throw new DMRuntimeError("Division by zero");
		return a / y;
	}
	const o = objectOp("/", a, b);
	if (o !== undefined) return o;
	throw undefinedOp(a, "/", b);
}

/** `%` works on integers (C semantics: truncate both, result takes the dividend's sign). */
export function modulus(a: Value, b: Value): Value {
	if ((typeof a === "number" || a === null) && (typeof b === "number" || b === null)) {
		const y = toInt(b);
		if (y === 0) throw new DMRuntimeError("Division by zero");
		return toInt(a) % y;
	}
	throw typeMismatch(a, "%", b);
}

export function power(a: Value, b: Value): Value {
	if ((typeof a === "number" || a === null) && (typeof b === "number" || b === null)) return Math.pow(num(a), num(b));
	throw typeMismatch(a, "**", b);
}

// BYOND 511 bitwise operators work on the low 16 bits (measured: ~0 == 65535, 65536|0 == 0).
// On a list: intersection, union and symmetric difference (see objects.ts).
export function bitAnd(a: Value, b: Value): Value {
	if (a instanceof DMList) return listAnd(a, b);
	return toInt(a) & toInt(b) & 0xffff;
}
export function bitOr(a: Value, b: Value): Value {
	if (a instanceof DMList) return listOr(a, b);
	return (toInt(a) | toInt(b)) & 0xffff;
}
export function bitXor(a: Value, b: Value): Value {
	if (a instanceof DMList) return listXor(a, b);
	return (toInt(a) ^ toInt(b)) & 0xffff;
}
// Shifts: the left operand is cut to 16 bits, then shifted as a 32-bit signed int with the count
// taken mod 32 (x86); a count <= 0 leaves the 16-bit value unshifted. (All measured in 511.)
export function shiftLeft(a: Value, b: Value): Value {
	const x = toInt(a) & 0xffff;
	const c = toInt(b);
	return c <= 0 ? x : x << (c & 31);
}
export function shiftRight(a: Value, b: Value): Value {
	const x = toInt(a) & 0xffff;
	const c = toInt(b);
	return c <= 0 ? x : x >> (c & 31);
}

/** `<`. null acts as 0 against numbers and as "" against text. */
export function lessThan(a: Value, b: Value): boolean {
	if (typeof a === "number") {
		if (typeof b === "number") return a < b;
		if (b === null) return a < 0;
	} else if (typeof a === "string") {
		if (typeof b === "string") return a < b;
		if (b === null) return false;
	} else if (a === null) {
		if (typeof b === "number") return 0 < b;
		if (typeof b === "string") return b !== "";
		if (b === null) return false;
	}
	throw new DMRuntimeError(`type mismatch: cannot compare ${describe(a)} to ${describe(b)}`);
}

/**
 * The `<`, `>`, `<=`, `>=` operators (sd1). Measured in BYOND 511 (tests/dm/compare_null.dm):
 * a null left operand is "" against text and 0 otherwise; a null right operand is always 0, so
 * `"a" < null` is a type mismatch ("cannot compare "a" to 0") while `null < "a"` is true.
 * `null <= 0` is true (tg's shuttle timeLeft relies on it). Numbers take the fast path.
 * (lessThan above stays as min()/max()'s ordering.)
 */
function cmpSlow(a: Value, b: Value, op: number): boolean {
	if (a === null) a = typeof b === "string" ? "" : 0;
	if (b === null) b = 0;
	if ((typeof a === "number" && typeof b === "number") || (typeof a === "string" && typeof b === "string")) {
		switch (op) {
			case 0:
				return a < b;
			case 1:
				return a > b;
			case 2:
				return a <= b;
			default:
				return a >= b;
		}
	}
	throw new DMRuntimeError(`type mismatch: cannot compare ${describe(a)} to ${describe(b)}`);
}
export function cmpLt(a: Value, b: Value): boolean {
	return typeof a === "number" && typeof b === "number" ? a < b : cmpSlow(a, b, 0);
}
export function cmpGt(a: Value, b: Value): boolean {
	return typeof a === "number" && typeof b === "number" ? a > b : cmpSlow(a, b, 1);
}
export function cmpLe(a: Value, b: Value): boolean {
	return typeof a === "number" && typeof b === "number" ? a <= b : cmpSlow(a, b, 2);
}
export function cmpGe(a: Value, b: Value): boolean {
	return typeof a === "number" && typeof b === "number" ? a >= b : cmpSlow(a, b, 3);
}
