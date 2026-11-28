// Based on /tg/station's code/modules/admin/verbs/getlogs.dm.
import * as rt from "#runtime";
import type { Frame, Value } from "#runtime";

// tg_js: getserverlog (".getserverlog"), view_txt_log ("Show Server Log") and view_atk_log ("Show Server Attack Log") removed:
// they sent the file as a BYOND download, which the web page has no way to receive.
