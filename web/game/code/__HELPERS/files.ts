// Based on /tg/station's code/__HELPERS/files.dm.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";
const { T, g } = rt;


// files.dm:3
rt.def("/client/proc/getFiles", function getFiles(f: Frame) {
	let file: Value = null;
	for (file of each(f.argsList)) {
		rt.op(f, "BrowseResource", [], [this, file, null], false);
	}
	return f.dot;
});
