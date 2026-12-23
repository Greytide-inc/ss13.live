// formatString: DM's embedded-text macros ("[]", \the, \a, \roman...) filled in from values. Split out of interpreter.ts.

import { DMAtom } from "./world.js";
import { IMPROPER, PROPER } from "./markers.js";
import { NotImplementedError, describe, formatNumber, stringify, type Value } from "./value.js";
import { refOf } from "./refs.js";

// Format markers are 0xFF00 | suffix, see DMCompiler/Bytecode/StringFormatEncoder.cs.
const FMT_WITH_ARTICLE = 0,
	FMT_NO_ARTICLE = 1,
	FMT_NO_STRINGIFY = 2,
	FMT_REF = 3;
const FMT_ROMAN_LOWER = 18,
	FMT_ROMAN_UPPER = 19;
/** Roman numerals (unverified above 99 and for 0/negatives: 0 prints "", a minus sign is kept). */
function toRoman(n: number, upper: boolean): string {
	let v = Math.trunc(Math.abs(n));
	let s = n < 0 ? "-" : "";
	for (const [k, r] of [
		[1000, "M"],
		[900, "CM"],
		[500, "D"],
		[400, "CD"],
		[100, "C"],
		[90, "XC"],
		[50, "L"],
		[40, "XL"],
		[10, "X"],
		[9, "IX"],
		[5, "V"],
		[4, "IV"],
		[1, "I"],
	] as const) {
		while (v >= k) {
			s += r;
			v -= k;
		}
	}
	return upper ? s : s.toLowerCase();
}
const FMT_PROPER = 16,
	FMT_IMPROPER = 17,
	FMT_ORDINAL = 20,
	FMT_PLURAL = 21;
const FMT_THE_UPPER = 4,
	FMT_THE_LOWER = 5,
	FMT_A_UPPER = 6,
	FMT_A_LOWER = 7;

/**
 * The noun an embedded value names, for articles: an atom's name, or text. A name is proper if it
 * starts with a capital letter, unless it carries the \proper / \improper marker (vm/markers.ts;
 * the compiler's one-character markers are converted when the object tree loads).
 */
function nounOf(v: Value): { text: string; proper: boolean; plural: boolean } | null {
	let raw: string;
	let plural = false;
	if (v instanceof DMAtom && !v.deleted) {
		const n = v.getVar("name");
		raw = typeof n === "string" ? n : "";
		plural = v.getVar("gender") === "plural";
	} else if (typeof v === "string") {
		raw = v;
	} else {
		return null;
	}
	// Measured (web/tests/dm/look.dm): the marker stays in the output ("the \improper Yak").
	const proper = raw.includes(PROPER) ? true : raw.includes(IMPROPER) ? false : /^[A-Z]/.test(raw);
	return { text: raw, proper, plural };
}
const FMT_NAMES = [
	"[]",
	"[] (no article)",
	"no-stringify",
	"\\ref",
	"\\The",
	"\\the",
	"\\A",
	"\\a",
	"\\He",
	"\\he",
	"\\His",
	"\\his",
	"\\him",
	"\\himself",
	"\\His (pronoun)",
	"\\his (pronoun)",
	"\\proper",
	"\\improper",
	"\\i",
	"\\I",
	"\\th",
	"\\s",
	"\\icon",
	"\\red",
	"\\blue",
	"\\green",
	"\\black",
	"\\yellow",
	"\\navy",
	"\\teal",
	"\\cyan",
	"\\b",
	"\\italic",
];

export function formatString(template: string, vals: Value[]): string {
	let out = "";
	let next = 0;
	let prev = -1;
	let roman = 0;
	for (let i = 0; i < template.length; i++) {
		const c = template.charCodeAt(i);
		if ((c & 0xff00) !== 0xff00) {
			out += template[i];
			continue;
		}
		const kind = c & 0xff;
		switch (kind) {
			case FMT_WITH_ARTICLE: {
				// Measured: an atom with an improper name gets "the" ("The" at the very start of the text).
				const v = vals[next];
				const noun = nounOf(v);
				if (noun && v instanceof DMAtom) out += (noun.proper ? "" : out.length === 0 ? "The " : "the ") + noun.text;
				else out += stringify(v);
				prev = next++;
				break;
			}
			case FMT_NO_ARTICLE: {
				// Used right after a text macro like \the; objects print their name, text prints as-is.
				const v = vals[next];
				if (roman !== 0) {
					out += typeof v === "number" ? toRoman(v, roman === FMT_ROMAN_UPPER) : stringify(v);
					roman = 0;
					prev = next++;
					break;
				}
				const noun = nounOf(v);
				if (noun) out += noun.text;
				else if (v !== null && typeof v !== "number") throw new NotImplementedError(`[] after a text macro on ${describe(v)}`);
				else out += stringify(v);
				prev = next++;
				break;
			}
			case FMT_THE_UPPER:
			case FMT_THE_LOWER:
			case FMT_A_UPPER:
			case FMT_A_LOWER: {
				// \the, \The, \a, \an, \A: measured on atoms ("the apple", "an apple"). Proper nouns
				// (capitalised, or marked \proper) take no article; gender "plural" takes "some" (unverified).
				const noun = nounOf(vals[next]);
				if (!noun || noun.proper) break;
				let art: string;
				if (kind === FMT_THE_UPPER || kind === FMT_THE_LOWER) art = "the ";
				else if (noun.plural) art = "some ";
				else art = /^[aeiou]/i.test(noun.text) ? "an " : "a ";
				if (kind === FMT_THE_UPPER || kind === FMT_A_UPPER) art = art[0].toUpperCase() + art.slice(1);
				out += art;
				break;
			}
			case FMT_NO_STRINGIFY:
				prev = next++;
				break;
			case FMT_PROPER:
			case FMT_IMPROPER:
				break;
			case FMT_PLURAL: {
				const v = vals[prev];
				if (!(typeof v === "number" && v === 1)) out += "s";
				break;
			}
			case FMT_ORDINAL: {
				const v = vals[prev];
				if (typeof v === "number") {
					// Measured: the number is reprinted as an integer (2.5\th -> 2nd); 11-13 take "th".
					const n = Math.trunc(v);
					out = out.slice(0, out.length - formatNumber(v).length) + n;
					const m100 = Math.abs(n) % 100,
						m10 = Math.abs(n) % 10;
					out += m100 >= 11 && m100 <= 13 ? "th" : m10 === 1 ? "st" : m10 === 2 ? "nd" : m10 === 3 ? "rd" : "th";
				} else {
					throw new NotImplementedError(`\\th after ${describe(v)}`);
				}
				break;
			}
			case FMT_ROMAN_LOWER:
			case FMT_ROMAN_UPPER:
				// \roman[x] / \Roman[x]: the next [] prints x as a Roman numeral.
				roman = kind;
				break;
			case FMT_REF:
				out += refOf(vals[next]);
				prev = next++;
				break;
			default:
				throw new NotImplementedError(`text macro ${FMT_NAMES[kind] ?? kind}`);
		}
	}
	return out;
}
