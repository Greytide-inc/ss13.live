// ESLint for the engine: src/, tools/, tests/, and the page code in worker/ and site/ (npm run lint, part of npm test). web/game is the translated game
// code, kept out (its names are checked by tools/name-check.mjs instead). Rules: the recommended sets, less the ones
// this codebase breaks on purpose (listed with why).
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
	{ ignores: ["game/**", "build/**", "dist/**", "node_modules/**", "tests/fixtures/**", "tools/archive/**", "worker/pixi-no-eval.js", "draw/**", "gallery/**", "skin/**", "scenarios/**"] },
	js.configs.recommended,
	...tseslint.configs.recommended,
	// filled in by tools/build-static.mjs when it writes dist/sw.js
	{ files: ["worker/sw-template.js"], languageOptions: { globals: { __MANIFEST__: "readonly" } } },
	// filled in when the site worker is deployed
	{ files: ["site/worker.js"], languageOptions: { globals: { __BIG__: "readonly" } } },
	{
		languageOptions: { globals: { ...globals.node, ...globals.browser }, ecmaVersion: 2024, sourceType: "module" },
		rules: {
			// DM values are untyped: a var holds a number, a string, an object or a list. any is the honest type in many places.
			"@typescript-eslint/no-explicit-any": "off",
			// a DM proc is a generator by contract, whether or not this one sleeps (web/game/README.md); tests fake such procs.
			"require-yield": "off",
			// tg's text markers and the save format use control characters on purpose.
			"no-control-regex": "off",
			// a defensive first value (let why = "") is this codebase's habit, not a bug.
			"no-useless-assignment": "off",
			// walking up a parent chain starts from this (for (let t = this; t; t = t.parent)).
			"@typescript-eslint/no-this-alias": "off",
			// the save code keeps class constructors in tables: Function is their real type.
			"@typescript-eslint/no-unsafe-function-type": "off",
			// parameters mirror DM proc and callback signatures; a leading _ marks a kept-on-purpose local.
			"@typescript-eslint/no-unused-expressions": ["error", { allowShortCircuit: true, allowTernary: true }],
			"@typescript-eslint/no-unused-vars": ["error", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
		},
	},
);
