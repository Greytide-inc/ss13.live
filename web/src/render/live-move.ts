// live-move - movement prediction for liveClientView: your own steps drawn before the server answers them, the pulled thing and swapped
// mobs with them, and the server's moves turned into glides (the camera's too). makeMovePredict(ctx) returns what liveClientView calls.

import type { BuiltAppearance } from "../appearance/appearance.js";
import type { ViewUpdate } from "../worker/client-view.js";
import type { viewStats as ViewStats } from "./client-scene.js";
import { glideAt, predGlide as predGlideAt, serverGlide, type Glide } from "./glide.js";
import { TILE_PX } from "./station-client.js";

/** What liveClientView shares with movement prediction. last is a getter: liveClientView reassigns it. */
export interface MovePredictCtx {
	apps: Map<number, BuiltAppearance>;
	glides: Map<number, Glide>;
	readonly last: ViewUpdate | null;
	viewStats: typeof ViewStats;
	glideSlow: number;
	sendStep: (dir: number) => void;
	markId: (id: number) => void;
	schedule: () => void;
}

/** A sent step not yet answered. tiles 0: a turn in place. rest: sent from standing still. n: its number among the steps sent.
 *  push: drawn as a push (tiles and dx, dy set to 0: your mob stays), the direction the pushed mob goes (pdx, pdy). */
interface Step {
	id: number;
	dx: number;
	dy: number;
	tiles: number;
	dir: number;
	at: number;
	rest: boolean;
	drawn: boolean;
	n: number;
	push?: [number, number];
}
/** One of the update's moves: tiles from (x0, y0) to (x1, y1), at size px a tick; anim 0: NO_STEPS. */
interface Move {
	id: number;
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	dx: number;
	dy: number;
	size: number;
	anim: number;
}
/** What applyMoves' cases share for one update. camSz: the glide size the camera started with in it. imgsOk: the mob's images, when its
 *  predicted step was taken: they keep the mob's glide, not their own server step. */
interface UpdateCtx {
	u: ViewUpdate;
	e: ViewUpdate["eyeTile"];
	pe: ViewUpdate["eyeTile"] | undefined;
	now: number;
	start: (old: Glide | null | undefined, dx: number, dy: number, size: number) => Glide;
	camSz: number;
	imgsOk: Set<number>;
}

export function makeMovePredict(ctx: MovePredictCtx) {
	const { apps, glides, viewStats, glideSlow, sendStep, markId, schedule } = ctx;
	// Multiplayer only; ?predict=0 turns it off.
	// The page sends each step itself, not held keys, and the server takes exactly those (Clients.step): a key let go can't add a step the
	// page never drew.
	// PRED_MAX: with fewer, a ping longer than a step makes every other step wait for the server. 3, not 2: on a Canada VPN (ping ~400 ms)
	// quick taps waited a ping with two. Steps past it still go out at once (up to QUEUE_MAX): holding them back made a run at ping > 3 steps
	// go in bursts, 3 steps then a pause.
	const PRED_MAX = 3,
		QUEUE_MAX = 8;

	// ---- State, grouped by job ----
	let predOn = false; // a direction key was pressed: prediction runs
	let pending: Step[] = []; // steps sent and not yet answered, oldest first; the first ones (up to PRED_MAX) drawn ahead
	// The server's lists for prediction (serverState): pred = [your mob's id, free tiles, its images' ids...]; run = the AI eye's
	// [sprint, acceleration]; turnFirst = a mech (a key in a direction it doesn't face only turns it); pull = [id, x, y, blocks];
	// swap, push = [id, x, y, ...] (tiles counted from your mob's server tile)
	const server = {
		pred: null as number[] | null,
		run: null as [number, number] | null,
		turnFirst: false,
		pull: null as number[] | null,
		swap: null as number[] | null,
		push: null as number[] | null,
	};
	// Steps sent: how many, how many the server has finished (u.steps), when the last went out. runFrom: the AI eye's first step after a pause
	const sent = { n: 0, done: 0, lastAt: -1e9, runFrom: -1 };
	// Direction keys: held = bits held down, in press order; tap = the last pressed, until a step is sent (a tap let go before the walking
	// pace allowed a step still makes one); timer = the next step's; heldBack = the last step was held, not sent (stepNow)
	const keys = { held: [] as number[], tap: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined, heldBack: false };
	// Walking pace: the last step sent and the last server step of your mob; stepMs = a step's time (from glide_size, 0 till known);
	// confirmMs = keypress (from standing still) to the server's step, recent
	const pace = { lastStepAt: -1e9, lastConfirmAt: -1e9, stepMs: 0, confirmMs: [] as number[] };
	// Ids whose glide has a target prediction set: the pulled thing (-1: none), swapped and pushed mobs
	const targetSet = { pull: -1, swaps: new Set<number>(), pushes: new Set<number>() };
	// The camera glides with the eye. fresh: a camera glide started that no frame has drawn yet (latency)
	const cam: { glide: Glide | null; fresh: boolean } = { glide: null, fresh: false };
	let lastGlide = { ms: 0, at: -1e9 }; // the latest server glide's length and start: light fades take as long

	// ---- Small helpers ----
	/** where your mob is drawn heading: the summed offset (tiles, east+, north+) of the sent steps drawn ahead, from its server tile */
	const drawnAhead = (): [number, number] => {
		let ax = 0,
			ay = 0;
		for (const q of pending)
			if (q.drawn) {
				ax += q.dx;
				ay += q.dy;
			}
		return [ax, ay];
	};
	/** each drawn step in turn, with where the mob is drawn before it (ax, ay) */
	const eachDrawn = (fn: (ax: number, ay: number, q: Step) => void): void => {
		let ax = 0,
			ay = 0;
		for (const q of pending)
			if (q.drawn) {
				fn(ax, ay, q);
				ax += q.dx;
				ay += q.dy;
			}
	};
	// pred[1]: the 7x7 free tiles round the server tile, bit (dy + 3) * 7 + dx + 3: 49 bits, past what << reaches.
	const predFree = (dx: number, dy: number): boolean =>
		Math.abs(dx) <= PRED_MAX &&
		Math.abs(dy) <= PRED_MAX &&
		!!server.pred &&
		Math.floor(server.pred[1] / 2 ** ((dy + PRED_MAX) * (2 * PRED_MAX + 1) + dx + PRED_MAX)) % 2 === 1;
	const predGlide = (old: Glide | null | undefined, tx: number, ty: number, ms: number, now: number): Glide => predGlideAt(old, tx, ty, ms, now, TILE_PX);
	/** the glide already ends at (tx, ty) px (no glide: ends on the tile) */
	const sameTarget = (g: Glide | undefined, tx: number, ty: number): boolean => (g ? (g.tx ?? 0) === tx && (g.ty ?? 0) === ty : !tx && !ty);
	/** The server moved a thing drawn ahead by (dx, dy) tiles: its glide goes on from where it is, now counted from the new tile, to (tx, ty) px. */
	const carryOn = (g: Glide, dx: number, dy: number, tx: number, ty: number): void => {
		g.ox -= dx * TILE_PX;
		g.oy -= dy * TILE_PX;
		g.tx = tx;
		g.ty = ty;
	};
	// The mob's images (a speech bubble, pred[2..]) draw with the mob's own glide: a copy of it, set wherever prediction sets the mob's.
	const predImgs = (id: number): void => {
		const pred = server.pred;
		if (!pred || pred[0] !== id) return;
		const g = glides.get(id);
		for (let i = 2; i < pred.length; i++) {
			if (g) glides.set(pred[i], { ...g });
			else glides.delete(pred[i]);
			markId(pred[i]);
		}
	};

	// ---- Facing ----
	// Your mob faces the way it steps or bumps at once (/atom/movable/Move ends in setDir(direct), blocked or not). Straight steps only.
	// The page draws a copy of the server's look with the dir swapped on every layer that shares the root's (clothes, hair: overlays with no dir
	// of their own); once the server has finished that step (u.steps), its own look comes back, turned or not.
	let faced: { id: number; dir: number; server: BuiltAppearance; n: number } | null = null;
	const turned = (a: BuiltAppearance, dir: number): BuiltAppearance => ({
		...a,
		dir,
		overlays: a.overlays.map((o) => (o.dir === a.dir ? { ...o, dir } : o)),
	});
	const face = (id: number, dx: number, dy: number, n: number): void => {
		if (dx && dy) return;
		const dir = dx > 0 ? 4 : dx < 0 ? 8 : dy > 0 ? 1 : 2,
			look = faced?.id === id ? faced.server : apps.get(id);
		if (!look) return;
		faced = { id, dir, server: look, n };
		if (apps.get(id)!.dir !== dir) {
			apps.set(id, turned(look, dir));
			viewStats.predFace++;
			markId(id);
			schedule();
		}
	};
	const unface = (): void => {
		if (!faced) return;
		if (faced.server.dir === faced.dir) viewStats.predFaceOk++;
		else viewStats.predFaceWrong++;
		apps.set(faced.id, faced.server);
		markId(faced.id);
		schedule();
		faced = null;
	};

	// ---- The pulled thing ----
	// A pulled thing (u.pull: [id, its tile minus the mob's server tile, blocks]) follows the drawn steps by tg's rule (/mob/living/Move):
	// after the puller steps, a pulled thing now more than a tile away, or diagonal to it, moves into the tile the puller left, except on the second
	// half of a diagonal step (atoms_movable Move: vertical half first, then horizontal, then the rule runs once more for the whole step). Tiles
	// are counted from the mob's server tile, east+/north+. Its target is worked out afresh from the server's offset and the drawn steps.
	const pullMove = (fx: number, fy: number, tx: number, ty: number, p: [number, number], second: boolean): void => {
		const ex = p[0] - tx,
			ey = p[1] - ty;
		if (Math.max(Math.abs(ex), Math.abs(ey)) > 1 || (!second && ex && ey)) {
			p[0] = fx;
			p[1] = fy;
		}
	};
	const pullAfter = (p: [number, number], ax: number, ay: number, dx: number, dy: number): void => {
		if (dx && dy) {
			pullMove(ax, ay, ax, ay + dy, p, false);
			pullMove(ax, ay + dy, ax + dx, ay + dy, p, true);
		}
		pullMove(ax, ay, ax + dx, ay + dy, p, false);
	};
	/** a dense pulled thing at p is in the way of the step (dx, dy) from (ax, ay): the server decides (swap, bump) */
	const pulledBlocks = (p: [number, number], ax: number, ay: number, dx: number, dy: number): boolean => {
		const at = (x: number, y: number) => p[0] === x && p[1] === y;
		return at(ax + dx, ay + dy) || (!!(dx && dy) && (at(ax + dx, ay) || at(ax, ay + dy)));
	};
	const predPull = (now: number, ms = pace.stepMs || 150): void => {
		const { pred, pull } = server;
		let tx = 0,
			ty = 0,
			id = -1;
		if (pred && pull) {
			id = pull[0];
			const p: [number, number] = [pull[1], pull[2]];
			eachDrawn((ax, ay, q) => pullAfter(p, ax, ay, q.dx, q.dy));
			tx = (p[0] - pull[1]) * TILE_PX;
			ty = (p[1] - pull[2]) * TILE_PX;
		}
		if (targetSet.pull >= 0 && targetSet.pull !== id) {
			// no longer pulling it: back to the tile the server has it on
			const was = targetSet.pull,
				g0 = glides.get(was);
			if (g0 && (g0.tx || g0.ty)) {
				glides.set(was, predGlide(g0, 0, 0, 150, now));
				markId(was);
				schedule();
			}
			targetSet.pull = -1;
		}
		if (id < 0) return;
		const g = glides.get(id);
		if (sameTarget(g, tx, ty)) return;
		glides.set(id, predGlide(g, tx, ty, ms, now));
		targetSet.pull = id;
		viewStats.predPull++;
		markId(id);
		schedule();
	};

	// ---- Swapped mobs ----
	// Mob swap (u.swap: [id, its tile minus the mob's server tile, ...]): a straight step into a mob listed there swaps the two (/mob/living/MobBump),
	// so the page draws the step and slides that mob into the tile yours left. Where each listed mob is drawn is worked out afresh from the
	// server's offsets and the drawn steps, as for the pulled thing. Diagonal steps never swap (tg refuses them), so a listed mob blocks those.
	const listAt = (list: number[] | null): number[][] => {
		// [id, x, y, server x, server y]
		const l: number[][] = [];
		for (let i = 0; list && i + 2 < list.length; i += 3) l.push([list[i], list[i + 1], list[i + 2], list[i + 1], list[i + 2]]);
		return l;
	};
	const swapsAt = (): number[][] => listAt(server.swap);
	const swapIn = (sp: number[][], x: number, y: number): number[] | undefined => sp.find((e) => e[1] === x && e[2] === y);
	const swapAfter = (sp: number[][], ax: number, ay: number, dx: number, dy: number): void => {
		const e = swapIn(sp, ax + dx, ay + dy);
		if (e && !(dx && dy)) {
			e[1] = ax;
			e[2] = ay;
		}
	};
	/** glides the listed mobs (sp, after the drawn steps) to where they are drawn; ones in set no longer moved glide back to their server tile */
	const glideTo = (sp: number[][], set: Set<number>, now: number, ms: number, count: () => void): void => {
		const want = new Map<number, [number, number]>();
		for (const [id, x, y, x0, y0] of sp) if (x !== x0 || y !== y0) want.set(id, [(x - x0) * TILE_PX, (y - y0) * TILE_PX]);
		for (const id of new Set([...set, ...want.keys()])) {
			const [tx, ty] = want.get(id) ?? [0, 0],
				g = glides.get(id);
			if (sameTarget(g, tx, ty)) {
				if (!tx && !ty) set.delete(id);
				continue;
			}
			glides.set(id, predGlide(g, tx, ty, want.has(id) ? ms : 150, now));
			if (want.has(id)) {
				set.add(id);
				count();
			} else set.delete(id);
			markId(id);
			schedule();
		}
	};
	const predSwap = (now: number, ms = pace.stepMs || 150): void => {
		const sp = swapsAt();
		eachDrawn((ax, ay, q) => swapAfter(sp, ax, ay, q.dx, q.dy));
		glideTo(sp, targetSet.swaps, now, ms, () => viewStats.predSwap++);
	};

	// ---- Pushed mobs ----
	// Mob push (u.push: as u.swap): a straight step into a mob listed there doesn't move yours (Move fails, then /mob/living/Bump -> PushAM
	// steps that mob one tile on), so the page draws the step as a turn and slides that mob on, if the tile past it is free: one the server
	// called free or one a listed mob was pushed off (held keys push again, the other mob is still in front).
	const pushesAt = (): number[][] => listAt(server.push);
	const pushedOff = (x: number, y: number): boolean => pushesAt().some((e) => e[1] === x && e[2] === y);
	const pushAfter = (pu: number[][], ax: number, ay: number, q: Step): void => {
		const e = q.push && swapIn(pu, ax + q.push[0], ay + q.push[1]);
		if (e) {
			e[1] += q.push![0];
			e[2] += q.push![1];
		}
	};
	const predPush = (now: number, ms = pace.stepMs || 150): void => {
		const pu = pushesAt();
		eachDrawn((ax, ay, q) => pushAfter(pu, ax, ay, q));
		glideTo(pu, targetSet.pushes, now, ms, () => viewStats.predPush++);
	};

	// ---- Gliding back ----
	const predBack = (now: number): void => {
		// the guess was wrong: glide back to the tile the server has
		unface();
		if (!pending.length) return;
		const id = pending[0].id;
		pending = [];
		const g = glides.get(id);
		if (g) {
			glides.set(id, predGlide(g, 0, 0, 150, now));
			markId(id);
			predImgs(id);
		}
		if (cam.glide) cam.glide = predGlide(cam.glide, 0, 0, 150, now);
		predPull(now, 150);
		predSwap(now, 150);
		predPush(now, 150);
		schedule();
	};
	/** how long a step may go unanswered before it glides back */
	const predTimeout = (): number => {
		const s = [...pace.confirmMs].sort((a, b) => a - b),
			p = viewStats.pingRecent;
		const t = s.length ? Math.max(250, Math.min(1500, 2 * s[Math.floor(s.length * 0.9)] + 100)) : 600;
		// never before the slowest recent ping could have answered (a Japan VPN, ping 1-3.6 s: every guess used to glide back, then the step came)
		return p.length ? Math.max(t, Math.min(6000, Math.max(...p) + 300 + (pace.stepMs || 200))) : t;
	};

	// ---- Sending steps ----
	// The AI eye (u.predRun = [sprint, acceleration]): AIMove moves it ceil(max(sprint, 10) / 20) tiles a step; sprint grows 0.5 a step up to 50
	// (acceleration on) and is back to 10 after half a second without a step. The server's sprint counts the steps it took; ours adds the ones
	// still unanswered. sent.runFrom: the step sent after such a pause, until the server has taken it (its sprint is from before the pause till then).
	const runTiles = (): number => {
		const run = server.run;
		if (!run) return 1;
		const k = sent.n - 1,
			paused = sent.runFrom >= 0 && sent.done <= sent.runFrom;
		const s = !run[1] ? 10 : paused ? 10 + 0.5 * (k - sent.runFrom) : run[0] + 0.5 * (k - sent.done);
		return Math.ceil(Math.max(10, Math.min(50, s)) / 20);
	};
	const skip = (why: string): void => {
		if (why === viewStats.predSkip.last) return;
		viewStats.predSkip.last = why;
		viewStats.predSkip[why] = Number(viewStats.predSkip[why] ?? 0) + 1;
	};
	// Steps go out on a timer at the walking pace: a frame hook alone would wait for frames, and a still scene draws none.
	const predStep = (now: number): void => {
		stepNow(now);
		clearTimeout(keys.timer);
		if (!predOn || (!keys.held.length && !keys.tap)) return;
		const wait = Math.max(keys.heldBack ? 16 : 0, pace.lastStepAt + (pace.stepMs || 200) - performance.now());
		keys.timer = setTimeout(() => predStep(performance.now()), wait);
	};
	/** the direction the keys ask for now (bits), 0: none */
	const keyDir = (): number => {
		let d = 0;
		for (const b of keys.held) d |= b;
		if ((d & 3) === 3) d &= ~3; // as clients.ts mergeMoves: opposite keys cancel
		if ((d & 12) === 12) d &= ~12;
		if (keys.tap && !keys.held.includes(keys.tap)) d = keys.tap;
		return d;
	};
	/** sends the next step if the keys ask for one and the walking pace allows it, and queues it to be drawn ahead */
	const stepNow = (now: number): void => {
		if (!predOn || (!keys.held.length && !keys.tap)) return;
		if (now < pace.lastStepAt + (pace.stepMs || 200)) return;
		const d = keyDir();
		if (!d) {
			keys.tap = 0;
			return;
		}
		// a step sent but not drawn is unfinished (1 s: a step message the server dropped as a flood is never counted)
		const ahead = sent.n - sent.done > pending.length && now - sent.lastAt < 1000;
		const otherMob = pending.length && pending[0].id !== server.pred?.[0];
		// Held, not sent: a step sent outside pending (a bump the server took, QUEUE_MAX unanswered) made every later one wait too, until the
		// keys paused for a ping (a Canada VPN: one wall bump, then 40 steps each a ping late). Held until the server answers, it goes out and is
		// drawn at once; the server still has the steps before it to walk meanwhile, so it doesn't fall behind.
		keys.heldBack = !!server.pred && !!ctx.last?.eyeTile && (ahead || pending.length >= QUEUE_MAX) && !otherMob;
		if (keys.heldBack) return skip("held");
		keys.tap = 0;
		sendStep(d);
		if (server.run && now - sent.lastAt > 500) sent.runFrom = sent.n;
		sent.n++;
		sent.lastAt = now;
		const rested = now - Math.max(pace.lastStepAt, pace.lastConfirmAt),
			walkMs = pace.stepMs || 200;
		// walking on: keep the server's cadence (frames would add ~8 ms a step)
		pace.lastStepAt = now - pace.lastStepAt < walkMs + 50 ? pace.lastStepAt + walkMs : now;
		const pred = server.pred;
		if (!pred || !ctx.last?.eyeTile) return skip("off");
		if (ahead || pending.length >= QUEUE_MAX || (pending.length && pending[0].id !== pred[0])) return skip("waiting");
		// A mech turns first: the facing is that of the last step or turn sent, else the server's
		const facing = pending.length ? pending[pending.length - 1].dir : apps.get(pred[0])?.dir;
		const tiles = server.turnFirst && facing !== d ? 0 : runTiles();
		const dx = d & 4 ? tiles : d & 8 ? -tiles : 0,
			dy = d & 1 ? tiles : d & 2 ? -tiles : 0;
		pending.push({ id: pred[0], dx, dy, tiles, dir: d, at: now, rest: rested > 2 * (pace.stepMs || 150), drawn: false, n: sent.n });
		drawNext(now);
	};

	// ---- Drawing steps ahead ----
	/** From standing still, the first step takes as long as the server's answer usually does, less the steps that may be drawn ahead after it
	 *  (up to 400 ms): with a ping longer than that, a step at walking speed would stand ahead waiting, then walk on (a hitch at every start). */
	const firstStepMs = (walk: number): number => {
		const s = [...pace.confirmMs].sort((a, b) => a - b);
		return Math.max(walk, Math.min(400, s[pace.confirmMs.length >> 1] - (PRED_MAX - 1) * walk));
	};
	// Draws the sent steps not drawn yet, while fewer than PRED_MAX are drawn ahead and each lands on a tile the server called free. One that
	// doesn't leaves pending with the ones after it: unanswered and undrawn, they hold the next keys until the server has answered them.
	const drawNext = (now: number): void => {
		const { pred, pull } = server;
		if (!pred) return;
		let ax = 0,
			ay = 0,
			nd = 0; // where the mob is drawn heading, from the server's tile
		const pp: [number, number] | null = pull ? [pull[1], pull[2]] : null; // and the pulled thing
		const sp = swapsAt(),
			pu = pushesAt(); // and the mobs a step swaps with or pushes
		for (const [i, q] of pending.entries()) {
			if (q.drawn) {
				if (pp) pullAfter(pp, ax, ay, q.dx, q.dy);
				swapAfter(sp, ax, ay, q.dx, q.dy);
				pushAfter(pu, ax, ay, q);
				ax += q.dx;
				ay += q.dy;
				nd++;
				continue;
			}
			if (nd >= PRED_MAX || q.id !== pred[0]) return;
			if (!q.tiles) {
				// a turn in place
				q.drawn = true;
				nd++;
				face(q.id, q.dir & 4 ? 1 : q.dir & 8 ? -1 : 0, q.dir & 1 ? 1 : q.dir & 2 ? -1 : 0, q.n);
				viewStats.predTurns++;
				continue;
			}
			const { id, dx, dy } = q,
				walk = (pace.stepMs || 150) / q.tiles; // a tile's time: an AI eye's step of several tiles takes one step's time
			// AI eye steps: never more than PRED_MAX tiles ahead (the tiles sent end there)
			if (nd && Math.max(Math.abs(ax + dx), Math.abs(ay + dy)) > PRED_MAX) return skip("far");
			if (pp && pull![3] && pulledBlocks(pp, ax, ay, dx, dy)) return skip("pulled");
			let past = true; // an eye's step of several tiles: each tile on the way (a xenobio eye stops at its area's edge)
			for (let k = 1; k < q.tiles; k++) past &&= predFree(ax + Math.sign(dx) * k, ay + Math.sign(dy) * k);
			const walk1 = (x: number, y: number): boolean => (predFree(x, y) || pushedOff(x, y)) && !swapIn(sp, x, y) && !swapIn(pu, x, y);
			if (!(dx && dy) && q.tiles === 1 && !pull && swapIn(pu, ax + dx, ay + dy) && walk1(ax + 2 * dx, ay + 2 * dy)) {
				// straight into a listed mob, room past it: a push
				viewStats.predSkip.last = "";
				q.push = [dx, dy];
				q.dx = q.dy = q.tiles = 0;
				q.drawn = true;
				nd++;
				pushAfter(pu, ax, ay, q);
				face(id, dx, dy, q.n);
				predPush(now, walk);
				continue;
			}
			const swaps = !(dx && dy) && q.tiles === 1 && !pull && !!swapIn(sp, ax + dx, ay + dy); // straight into a listed mob: the two swap
			if (!swaps && (!past || !walk1(ax + dx, ay + dy) || (dx && dy && !(walk1(ax + dx, ay) && walk1(ax, ay + dy))))) {
				if (i === nd) face(id, dx, dy, q.n); // the next step the server tries: it bumps, and Move turns the mob all the same
				pending.length = i;
				return skip("blocked");
			}
			viewStats.predSkip.last = "";
			const ms = q.rest && !nd && pace.confirmMs.length ? firstStepMs(walk) : walk;
			if (pp) pullAfter(pp, ax, ay, dx, dy);
			swapAfter(sp, ax, ay, dx, dy);
			ax += dx;
			ay += dy;
			nd++;
			q.drawn = true;
			face(id, dx, dy, q.n);
			glides.set(id, predGlide(glides.get(id), ax * TILE_PX, ay * TILE_PX, ms, now));
			predImgs(id);
			predPull(now, ms);
			if (swaps) predSwap(now, ms);
			cam.glide = predGlide(cam.glide, ax * TILE_PX, ay * TILE_PX, ms, now);
			cam.fresh = true;
			viewStats.predSteps++;
			markId(id);
			schedule();
		}
	};

	// ---- The server's updates ----
	/** an update came: a full one or a gone mob forgets the turned look */
	const forget = (u: ViewUpdate): void => {
		if (u.full) faced = null;
		if (faced && u.gone.includes(faced.id)) faced = null;
	};
	/** a new look for id came: if it is the mob drawn turned, it stays turned till the step is done */
	const newLook = (id: number, a: BuiltAppearance): void => {
		if (faced?.id === id) {
			faced.server = a;
			if (a.dir !== faced.dir) apps.set(id, turned(a, faced.dir));
		}
	};
	/** the server's lists for prediction, and how many sent steps it has finished */
	const serverState = (u: ViewUpdate, prev: ViewUpdate | null): void => {
		server.pred = u.pred ?? null;
		server.run = u.predRun ?? null;
		server.turnFirst = !!u.predTurn;
		server.pull = u.pull ?? null;
		server.swap = u.swap ?? null;
		server.push = u.push ?? null;
		if (u.full || prev?.eyeTile?.z !== u.eyeTile?.z) pending = [];
		if (u.full) sent.n = u.steps ?? 0; // a new connection counts from 0
		sent.done = u.steps ?? 0;
		if (faced && sent.done >= faced.n) unface();
	};
	/** the eye moved from the move's old tile to its new one (the camera follows the mob it is on) */
	const eyeStepped = (up: UpdateCtx, m: Move): boolean => !!up.e && !!up.pe && up.e.x === m.x1 && up.e.y === m.y1 && up.pe.x === m.x0 && up.pe.y === m.y0;
	/** applyMoves' cases, in the order it tries them. The pulled thing, drawn ahead: predPull sets the new target. */
	const pulledMoved = (m: Move): boolean => {
		const g = glides.get(m.id);
		if (!g || !(g.tx || g.ty)) return false;
		carryOn(g, m.dx, m.dy, (g.tx ?? 0) - m.dx * TILE_PX, (g.ty ?? 0) - m.dy * TILE_PX);
		markId(m.id);
		return true;
	};
	/** a mob swapped or pushed as drawn: as the pulled thing; predSwap and predPush set the new target */
	const swappedMoved = (m: Move): boolean => {
		const g = glides.get(m.id);
		if (!g) return false;
		carryOn(g, m.dx, m.dy, (g.tx ?? 0) - m.dx * TILE_PX, (g.ty ?? 0) - m.dy * TILE_PX);
		markId(m.id);
		return true;
	};
	/** any server step of your mob: its pace (client/Move sets glide_size from the mob's move delay: 32 / ticks per step), and gap stats */
	const ownMoved = (size: number, now: number): void => {
		viewStats.ownMoves++;
		if (now - pace.lastConfirmAt < 1000 && viewStats.ownMoveGaps.length < 2000) viewStats.ownMoveGaps.push(Math.round(now - pace.lastConfirmAt));
		pace.lastConfirmAt = now;
		if (size > 0) pace.stepMs = (TILE_PX / size) * 50;
	};
	/** The mob with steps sent moved: if the move is the first n of them (a merged view can bring two at once), the glide goes on from the new
	 *  tile towards the steps still drawn ahead, and true. Otherwise the steps are dropped (predWrong) and the move glides as any other. */
	const predictedTaken = (m: Move, up: UpdateCtx): boolean => {
		const g = glides.get(m.id),
			now = up.now;
		let n = 0,
			sx = 0,
			sy = 0;
		for (let i = 0; i < pending.length && !n; i++) {
			sx += pending[i].dx;
			sy += pending[i].dy;
			if (sx === m.dx && sy === m.dy) n = i + 1;
		}
		const p = pending[0];
		if (p.rest) {
			pace.confirmMs.push(now - p.at);
			if (pace.confirmMs.length > 20) pace.confirmMs.shift();
		}
		pending = n ? pending.slice(n) : [];
		if (!n || up.u.full || m.anim === 0 || !g) {
			viewStats.predWrong++;
			return false;
		}
		viewStats.predOk += n;
		const [ax, ay] = drawnAhead(); // the steps still drawn ahead (the server can take undrawn ones too, when a merged view brings several)
		carryOn(g, m.dx, m.dy, ax * TILE_PX, ay * TILE_PX);
		const pred = server.pred;
		for (let i = 2; i < (pred?.[0] === m.id ? pred.length : 0); i++) up.imgsOk.add(pred![i]);
		predImgs(m.id);
		if (cam.glide && eyeStepped(up, m)) carryOn(cam.glide, m.dx, m.dy, ax * TILE_PX, ay * TILE_PX);
		if (viewStats.keyAt) viewStats.keyRecv.push(Math.round(now - viewStats.keyAt));
		markId(m.id);
		return true;
	};
	/** a plain server step: a glide from the old tile; the camera's too if the eye moved with it (an orbiting ghost moves along with its eye
	 *  object: the faster of the two wins) */
	const serverMoved = (m: Move, up: UpdateCtx): void => {
		const { id, dx, dy, size } = m,
			now = up.now;
		glides.set(id, up.start(glides.get(id), dx, dy, size));
		lastGlide = { ms: glides.get(id)!.ms, at: now };
		markId(id);
		const sz = size > 0 ? size : 4;
		if (eyeStepped(up, m) && up.e!.z === up.pe!.z && sz > up.camSz) {
			up.camSz = sz;
			cam.glide = up.start(cam.glide, dx, dy, size);
			cam.fresh = true;
			if (viewStats.keyAt) viewStats.keyRecv.push(Math.round(now - viewStats.keyAt));
		}
	};
	/** The update's moves as glides: the server taking a predicted step goes on from where it is drawn, anything else glides (or snaps) from
	 *  its old tile. Then the steps it answered make room to draw more. Returns whether anything moved. */
	const applyMoves = (u: ViewUpdate, prev: ViewUpdate | null, now: number): boolean => {
		// world.time is in deciseconds; one update per tick (merged: several, held back by the server on a slow link; a click's
		// at-once view has the last tick's time)
		const tickMs = prev && u.worldTime > prev.worldTime ? Math.max(10, ((u.worldTime - prev.worldTime) * 100) / (u.merged ?? 1)) : 50;
		const up: UpdateCtx = {
			u,
			e: u.eyeTile,
			pe: prev?.eyeTile,
			now,
			camSz: -1,
			imgsOk: new Set<number>(),
			start: (old, dx, dy, size) => serverGlide(old, dx, dy, size, now, tickMs * glideSlow, TILE_PX),
		};
		// the mob before its images and riders, which the server can name first: as a step of their own, theirs restarted the camera
		// behind the predicted one
		const pred = server.pred;
		const ownFirst = pred ? [...(u.moved ?? [])].sort((a, b) => Number(b[0] === pred[0]) - Number(a[0] === pred[0])) : (u.moved ?? []);
		let changed = false;
		for (const [id, x0, y0, x1, y1, size, anim] of ownFirst) {
			if (up.imgsOk.has(id)) continue;
			const m: Move = { id, x0, y0, x1, y1, dx: x1 - x0, dy: y1 - y0, size, anim };
			const near = !u.full && anim !== 0 && Math.abs(m.dx) <= 1 && Math.abs(m.dy) <= 1;
			if (near && server.pull && id === server.pull[0] && pulledMoved(m)) {
				changed = true;
				continue;
			}
			if (near && (targetSet.swaps.has(id) || targetSet.pushes.has(id)) && swappedMoved(m)) {
				changed = true;
				continue;
			}
			if (pred && id === pred[0]) ownMoved(size, now);
			if (pending.length && id === pending[0].id && predictedTaken(m, up)) {
				changed = true;
				continue;
			}
			if (!near) {
				glides.delete(id);
				markId(id);
				continue;
			} // a jump, or NO_STEPS: snap
			serverMoved(m, up);
			changed = true;
		}
		while (pending.length && !pending[0].tiles && pending[0].n <= sent.done) pending.shift(); // turns the server has done (they move nothing)
		if (pending.length && sent.n - sent.done < pending.length) predBack(now); // the server finished a sent step without taking it (a bump)
		drawNext(now); // the server's answers freed room to draw more of the sent steps
		predPull(now); // the pulled thing's server step or offset changed: its target from the drawn steps again
		predSwap(now); // and the swapped mobs'
		predPush(now); // and the pushed ones'
		// a bubble that appeared mid-step, or whose own server step came before the mob's: it goes where the mob is drawn
		if (pending.length) predImgs(pending[0].id);
		return changed;
	};

	// ---- Keys and the frame hook ----
	const DIR_BITS: Record<string, number> = { NORTH: 1, SOUTH: 2, EAST: 4, WEST: 8 };
	const predictKey = (key: string, down: boolean): void => {
		predOn = true;
		const b = DIR_BITS[key];
		if (!b) return;
		const i = keys.held.indexOf(b);
		if (i >= 0) keys.held.splice(i, 1);
		if (down) {
			keys.held.push(b);
			keys.tap = b;
			predStep(performance.now());
		}
	};
	/** each frame while prediction is on: a step the server never answered glides back, held keys send the next step, and the probes look */
	const frame = (now: number): void => {
		if (pending.length && now - pending[0].at > predTimeout()) {
			viewStats.predLate++;
			predBack(now);
		}
		predStep(now);
		measure(now);
	};

	// ---- Measuring (F9, the draw tests, firefox-perf) ----
	// your mob's and the camera's drawn spots (x, y px) and the time at the last look; jumpPrev: px moved since the look before
	const probe = { drawnAt: null as number[] | null, jumpPrev: 0 };
	const offsetAt = (g: Glide | null | undefined, now: number): [number, number] => (g && glideAt(g, now)) ?? [0, 0];
	const glideText = (g: Glide | null | undefined, now: number): string =>
		g ? `${g.ox},${g.oy}->${g.tx ?? 0},${g.ty ?? 0} ${Math.round(now - g.t0)}/${Math.round(g.ms)} ms` : "none";
	// Your mob as drawn (its server tile plus its glide), px: a frame that moves it most of a tile at once, and much more than the last, is a
	// jump (predJumps). ?jumpprobe=1 also looks every 16 ms, for headless runs that draw no frames.
	const jumpProbe = (now: number): void => {
		const e = ctx.last?.eyeTile,
			pred = server.pred;
		if (!pred || !e) return;
		const g = glides.get(pred[0]),
			o = offsetAt(g, now),
			c = offsetAt(cam.glide, now);
		const at = [e.x * TILE_PX + o[0], e.y * TILE_PX + o[1], e.x * TILE_PX + c[0], e.y * TILE_PX + c[1], now],
			was = probe.drawnAt;
		if (was && viewStats.predJumps.length < 20) {
			const dm = [at[0] - was[0], at[1] - was[1]],
				dc = [at[2] - was[2], at[3] - was[3]];
			const step = Math.max(...dm.map(Math.abs), ...dc.map(Math.abs));
			if (step >= 24 && step > 2 * probe.jumpPrev + 8) {
				// a fast mover (an AI eye, 3 tiles a tick) moves that far every look: only a sudden change counts
				const ahead = `drawn ahead ${pending.filter((q) => q.drawn).length} of ${pending.length}, sent-done ${sent.n - sent.done}`;
				viewStats.predJumps.push(
					`${Math.round(now)}ms (+${Math.round(now - was[4])}) mob ${dm} cam ${dc} px, ` +
						`glide ${glideText(g, now)}, cam ${glideText(cam.glide, now)}, ${ahead}`,
				);
			}
			probe.jumpPrev = step;
		}
		probe.drawnAt = at;
	};
	if (new URLSearchParams(location.search).get("jumpprobe") === "1") setInterval(() => jumpProbe(performance.now()), 16);
	/** each frame: the jump probe, and how far the mob's images and the pulled thing are drawn from the mob */
	const measure = (now: number): void => {
		jumpProbe(now);
		const { pred, pull } = server;
		if (!pred || !glides.has(pred[0])) return;
		const m = offsetAt(glides.get(pred[0]), now);
		if (pred.length > 2) {
			viewStats.predImgFrames++;
			for (let i = 2; i < pred.length; i++) {
				const b = offsetAt(glides.get(pred[i]), now);
				viewStats.predImgGap = Math.max(viewStats.predImgGap, Math.abs(b[0] - m[0]) + Math.abs(b[1] - m[1]));
			}
		}
		if (pull) {
			// the pulled thing's distance from the mob as drawn, px (a tile = 32 when it trails)
			const b = offsetAt(glides.get(pull[0]), now);
			const gap = Math.max(Math.abs(pull[1] * TILE_PX + b[0] - m[0]), Math.abs(pull[2] * TILE_PX + b[1] - m[1]));
			viewStats.predPullFrames++;
			viewStats.predPullGap = Math.max(viewStats.predPullGap, Math.round(gap));
			if (gap > 1.5 * TILE_PX) viewStats.predPullFar++;
		}
	};

	return {
		PRED_MAX,
		cam,
		predFree,
		drawnAhead,
		predTimeout,
		predictKey,
		frame,
		forget,
		newLook,
		serverState,
		applyMoves,
		get predOn() {
			return predOn;
		},
		get pred() {
			return server.pred;
		},
		get pending() {
			return pending;
		},
		get lastGlide() {
			return lastGlide;
		},
	};
}
