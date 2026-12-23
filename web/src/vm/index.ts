// index.ts - the vm's front door: what the rest of the engine (worker, tools, translate, appearance) may use from vm.
// Those folders import vm only through this file (tests/boundaries.test.mjs checks). render, on the page's main thread, keeps
// its one direct import (view-los.ts): importing this file would make the page load the whole vm. A new name: add it here.
export { type AnimEvent } from "./animate.js";
export { DMAppearance } from "./appearances.js";
export { ArgsType } from "./args-type.js";
export { type OutMsg } from "./clients.js";
export { clockHook, diffHook } from "./clockhook.js";
export { setUpCreative, setUpCreativeStation, creativeStation, SIZE } from "./creative-map.js";
export { setUpTutorial } from "./tutorial-map.js";
export { errorSource, noteBundle } from "./error-lines.js";
export { GCFlag, GCNode, heap } from "./gc.js";
export {
	add,
	bitAnd,
	bitOr,
	bitXor,
	cmpGe,
	cmpGt,
	cmpLe,
	cmpLt,
	divide,
	lessThan,
	modulus,
	multiply,
	num,
	power,
	shiftLeft,
	shiftRight,
	subtract,
} from "./operators.js";
export { assocList, VM } from "./interpreter.js";
export {
	EndProc,
	Frame,
	genFramePool,
	GenRequest,
	ListEnumerator,
	MOVE_HOOKS,
	type NativeProc,
	NONE,
	rangeEnumerator,
	type RuntimeErrorRecord,
} from "./frame.js";
export { formatString } from "./format-string.js";
export { ProcAttr, type ProcMeta } from "./json.js";
export { output } from "./natives-io.js";
export { rgb } from "./natives-misc.js";
export { jsonEncode } from "./natives-text.js";
export { DMList, DMObject, FieldIC, listAndInPlace, listAssignFrom, listOr, listXor, live, taggedDatums, type VarShape } from "./objects.js";
export { DMProc, DMType, ListLiteral, ObjectTree, Resource } from "./objtree.js";
export { restoreSaves, snapshotMapOk } from "./persist-replay.js";
export { refNext, refOf, refTable } from "./refs.js";
export { TAIL_MARK, Thread } from "./scheduler.js";
export { loadSnapshot, resumeWorld, saveSnapshot, setTailStarter, snapshotObjects } from "./snapshot.js";
export { gcFrom, stress, stressLosLine, stressNoteLos, stressStart, stressTakeGc } from "./stress-log.js";
export { declaredPaths, gameProgram, globals, maps, procDecls, procRef, setGlobalInit, type, typePath } from "./typedefs.js";
export { asDMError, describe, DMRuntimeError, isEqual, isTruthy, NotImplementedError, stringify, toInt, type Value } from "./value.js";
export { computeLos, type LosBox, subLosBox, viewSight } from "./view-los.js";
export {
	DMAtom,
	EAST,
	Kind,
	LOOK_VARS_SIG,
	NORTH,
	registerViewMarks,
	SEE_MOBS,
	SEE_OBJS,
	SEE_THRU,
	SEE_TURFS,
	SIGHT_BLIND,
	SOUTH,
	unregisterViewMarks,
	WEST,
} from "./world.js";
