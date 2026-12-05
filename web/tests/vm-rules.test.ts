// vm-rules: small engine rules every game proc leans on, each at its edges. Written for the 2026-12-05 audit, whose
// hand-made bugs in these places all passed npm test: file equality, list ranges, the int clamp, sleep length,
// macro key names, and savefile text escapes.
import assert from "node:assert";
import { parseKey } from "../src/vm/clients.js";
import { DMList } from "../src/vm/objects.js";
import { Resource } from "../src/vm/objtree.js";
import { parseExportedValue } from "../src/vm/savefile.js";
import { Scheduler } from "../src/vm/scheduler.js";
import { isEqual, toInt } from "../src/vm/value.js";

// `==` on files: two icon/sound values with the same path are equal; different paths are not; no coercion to text.
assert.ok(isEqual(new Resource("icons/a.dmi"), new Resource("icons/a.dmi")), "same file path should be equal");
assert.ok(!isEqual(new Resource("icons/a.dmi"), new Resource("icons/b.dmi")), "different files should differ");
assert.ok(!isEqual(new Resource("icons/a.dmi"), "icons/a.dmi"), "a file is not its path text");

// DMList.range(Start, End) -> 0-based [from, to). End 0 = to the end; End may be len+1, not more; Start > End is empty.
const l = new DMList([1, 2, 3]);
assert.deepStrictEqual(l.range(1, 0), [0, 3]);
assert.deepStrictEqual(l.range(2, 4), [1, 3], "End = len+1 is allowed");
assert.deepStrictEqual(l.range(4, 0), [3, 3], "Start = len+1 is an empty range");
assert.deepStrictEqual(l.range(3, 2), [2, 2], "Start > End clamps to empty");
assert.throws(() => l.range(1, 5), /out of bounds/, "End past len+1 is an error");
assert.throws(() => l.range(0, 0), /out of bounds/, "Start 0 is an error");
assert.throws(() => l.range(5, 0), /out of bounds/, "Start past len+1 is an error");
assert.deepStrictEqual(new DMList().range(1, 0), [0, 0], "empty list, whole range");
assert.throws(() => new DMList().range(1, 2), /out of bounds/, "empty list, End 2");

// toInt: BYOND 511's measured clamp. Above 2^31 saturates, exactly 2^31 wraps, below -2^31 saturates.
assert.strictEqual(toInt(2147483647), 2147483647);
assert.strictEqual(toInt(2147483648), -2147483648, "exactly 2^31 wraps");
assert.strictEqual(toInt(2147483649), 2147483647, "above 2^31 saturates");
assert.strictEqual(toInt(-2147483648), -2147483648);
assert.strictEqual(toInt(-2147483649), -2147483647, "below -2^31 saturates");
assert.strictEqual(toInt(-3.7), -3, "truncates toward zero");
assert.strictEqual(toInt(NaN), -2147483648);
assert.strictEqual(toInt("5"), 0, "text is 0");

// sleep length: a delay rounds down to whole ticks, but any positive delay waits at least one.
const s = new Scheduler();
assert.strictEqual(s.ticksFor(0), 0);
assert.strictEqual(s.ticksFor(-1), 0);
assert.strictEqual(s.ticksFor(0.5), 1, "any positive delay waits a tick");
assert.strictEqual(s.ticksFor(1), 1);
assert.strictEqual(s.ticksFor(1.9), 1, "sleep(1.9) is one tick");
assert.strictEqual(s.ticksFor(2), 2);
s.tickLag = 0.5;
assert.strictEqual(s.ticksFor(1), 2, "tick_lag 0.5: sleep(1) is two ticks");
assert.strictEqual(s.ticksFor(0.7), 1);

// macro names: "CTRL+SHIFT+W+REP" -> fixed modifier order; a lone modifier is the key itself, not also a modifier.
assert.deepStrictEqual(parseKey("shift+ctrl+w+rep"), { mods: "SHIFT+CTRL", key: "W", rep: true, up: false });
assert.deepStrictEqual(parseKey("ALT"), { mods: "", key: "ALT", rep: false, up: false });
assert.deepStrictEqual(parseKey("CTRL+UP"), { mods: "", key: "CTRL", rep: false, up: true });
assert.deepStrictEqual(parseKey("CTRL+ALT"), { mods: "CTRL", key: "ALT", rep: false, up: false });

// savefile text: \n, \t and \" escapes.
assert.strictEqual(parseExportedValue('. = "a\\tb"'), "a\tb");
assert.strictEqual(parseExportedValue('. = "a\\nb"'), "a\nb");
assert.strictEqual(parseExportedValue('. = "say \\"hi\\""'), 'say "hi"');

console.log("vm rules ok");
