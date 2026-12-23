# web/tools/archive

One-off measuring probes, kept for the record (review fixes step 3, 2026-12-09). Nothing runs them: no npm script, test, skill or other tool.
Their paths were fixed for this folder (run from web/ as `node tools/archive/NAME`), but they were not re-run after the move: check one still works before trusting its numbers.

- `gc-profile.mjs`, `old-garbage.mjs`: garbage-collection and long-lived garbage profiles.
- `snap-census.mjs`, `snap-byz.mjs`: what a saved world holds, by class and by z-level.
- `ws-measure.mjs`: bytes per message type per player (the wire-size work).
- `lag-run.sh`, `lag-probe.mjs`, `lag-replay.mjs`: one player on a bad link through `tools/netem-proxy.mjs`.
- `overview-bench.mjs`: timing whole-station captures for a landing-page map (an idea with no plan yet).
- `tidy-locals.mjs`: the robot that put the translator's temps (`$0`) back into their expressions or named them, and split the locals one per line (review-fixes step 7; proof: `tools/bundle-compare.mjs`).
