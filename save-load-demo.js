#!/usr/bin/env node

/*
 * Save/load demo.
 *
 * A game of eight units runs for 300 actions. At several points the library
 * state (engine + scheduler + RNG) is written to JSON files together with the
 * game-side actor data. Each save is then loaded by a *child process* (new
 * actor objects, new scheduler, new engine, restored RNG) that continues to
 * action 300.
 *
 * The uninterrupted run and the save/reload run are printed side by side; the
 * last line states whether every action, timestamp and RNG roll matches.
 *
 * The engine normally locks when an actor returns a promise (a player waiting
 * for input). Every actor in this demo yields after acting, so the save points
 * also cover "engine locked while the game waits for input".
 *
 * Usage:
 *   node save-load-demo.js                  # Speed scheduler, default save points
 *   node save-load-demo.js action           # Action scheduler
 *   node save-load-demo.js simple           # Simple scheduler
 *   node save-load-demo.js speed 40 120     # custom save points
 *
 * With no arguments all three schedulers are run in sequence.
 * The script re-invokes itself with "--load" to be the fresh process.
 */

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const childProcess = require("child_process");

const HANDS = 300;
const SEED = 20261206;
const DEFAULT_CUTS = [40, 120, 222]; // 40 and 222 are player-input points (engine locked)

const NAMES = ["player", "dog1", "dog2", "mage", "orc", "rat", "bat", "ghost"];
const SPEEDS = [100, 133, 75, 200, 50, 300, 3, 166];
// The rng is seeded fresh in createGame, which runs in both processes.
const RNG_INITIAL_SEED = SEED;

/* ------------------------------------------------------------------ */
/* Game world (identical code runs in both processes)                  */
/* ------------------------------------------------------------------ */

function makeScheduler(kind) {
	switch (kind) {
		case "speed": return new ROT.Scheduler.Speed();
		case "action": return new ROT.Scheduler.Action();
		case "simple": return new ROT.Scheduler.Simple();
	}
	throw new Error(`Unknown scheduler "${kind}"`);
}

function makeUnit(data) {
	return {
		id: data.id,
		speed: data.speed,
		alive: data.alive,
		isPlayer: data.id === "player",
		busyTurns: data.busyTurns,
		getSpeed() { return this.speed; }
	};
}

function initialUnitData() {
	return NAMES.map((id, i) => ({ id, speed: SPEEDS[i], alive: true, busyTurns: 0 }));
}

function createGame(kind, unitData, handBase) {
	ROT.RNG.setSeed(RNG_INITIAL_SEED);

	const scheduler = makeScheduler(kind);
	const engine = new ROT.Engine(scheduler);
	const units = unitData.map(makeUnit);
	const record = [];
	const game = { kind, scheduler, engine, units, record, handBase, pending: [] };

	wireActors(game);
	for (const unit of units) { scheduler.add(unit, true); }
	return game;
}

/**
 * Attach act() behavior. Used for freshly created and reloaded units alike,
 * so both processes behave identically.
 */
function wireActors(game) {
	for (const unit of game.units) {
		unit.act = function () {
			/* the mage spends three turns on a long cast (action scheduler only) */
			if (game.kind === "action" && this.id === "mage" && this.alive) {
				this.busyTurns = (this.busyTurns + 1) % 6;
				if (this.busyTurns === 1) { game.scheduler.setDuration(3); }
			}

			const roll = ROT.RNG.getUniformInt(1, 100);
			const hand = game.handBase + game.record.length + 1;
			const event = { hand, actor: this.id, time: game.scheduler.getTime(), roll };

			/* a hit is resolved on the player and interrupts the turn */
			if (roll <= 5) {
				event.actor = "player";
				event.damage = ROT.RNG.getUniformInt(1, 6);
			}
			game.record.push(event);

			/* mid-run speed changes */
			if (hand === 50) { game.units[6].speed += 60; }
			if (hand === 150) { game.units[3].speed += 60; }

			/* the rat dies and is removed from the scheduler */
			if (hand === 190 && this.id === "rat") {
				this.alive = false;
				game.scheduler.remove(this);
			}

			/* variable action lengths for the action scheduler */
			if (game.kind === "action" && this.id !== "mage" && !this.isPlayer) {
				game.scheduler.setDuration(1 + (hand % 3));
			}

			/*
			 * Yield after every action: the player is waiting for input. The
			 * engine is locked exactly as it is during a real input wait, and
			 * the demo can save at an action boundary.
			 */
			return new Promise(resolve => { game.pending.push(resolve); });
		};
	}
}

/**
 * Drive the game until `target` actions have been recorded, releasing each
 * yielded action ("the player presses a key").
 */
async function advance(game, target) {
	let guard = 0;
	while (game.handBase + game.record.length < target) {
		if (game.engine._lock > 0) {
			if (game.pending.length) {
				game.pending.shift()();
			} else {
				game.engine.start();
			}
		}
		await new Promise(resolve => setTimeout(resolve, 0));
		if (++guard > HANDS * 40) { throw new Error("game did not progress"); }
	}
}

/* ------------------------------------------------------------------ */
/* Game-side save data (the library knows nothing about any of this)   */
/* ------------------------------------------------------------------ */

function gameDataOf(game) {
	return {
		units: game.units.map(u => ({
			id: u.id, speed: u.speed, alive: u.alive, busyTurns: u.busyTurns
		}))
	};
}

/* ------------------------------------------------------------------ */
/* Child process: load the JSON files and continue                     */
/* ------------------------------------------------------------------ */

async function loadMode(argv) {
	const [kind, cutText, handsText, libPath, gamePath, outPath] = argv;
	const cut = Number(cutText), hands = Number(handsText);

	const librarySave = JSON.parse(fs.readFileSync(libPath, "utf8"));
	const gameSave = JSON.parse(fs.readFileSync(gamePath, "utf8"));

	const game = createGame(kind, gameSave.units, cut);
	/* resolve saved ids to the freshly created unit objects */
	ROT.setSaveState(game.engine, librarySave, id => game.units.find(u => u.id === id));

	await advance(game, hands);
	fs.writeFileSync(outPath, JSON.stringify(game.record));
}

/* ------------------------------------------------------------------ */
/* Parent: full run, save at cuts, spawn a child for each cut          */
/* ------------------------------------------------------------------ */

function format(entry) {
	return `${String(entry.hand).padStart(3)}  ${entry.actor.padEnd(6)}  t=${entry.time.toFixed(6)}  d${entry.roll}`;
}

function same(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}

async function runKind(kind, cuts, dir, showTable) {
	/* uninterrupted reference run */
	const full = createGame(kind, initialUnitData(), 0);
	await advance(full, HANDS);
	const fullRecord = full.record;

	const results = new Map();
	for (const cut of cuts) {
		const partial = createGame(kind, initialUnitData(), 0);
		await advance(partial, cut);

		/* library state: engine + scheduler + RNG, plain JSON */
		const libPath = path.join(dir, `cut-${cut}-lib.json`);
		/* game state: actor data, saved by the game itself */
		const gamePath = path.join(dir, `cut-${cut}-game.json`);
		const outPath = path.join(dir, `cut-${cut}-out.json`);

		fs.writeFileSync(libPath, JSON.stringify(ROT.getSaveState(partial.engine, u => u.id), null, 1));
		fs.writeFileSync(gamePath, JSON.stringify(gameDataOf(partial), null, 1));

		/* a brand-new process continues from the JSON files alone */
		childProcess.execFileSync(process.execPath, [
			__filename, "--load", kind, String(cut), String(HANDS), libPath, gamePath, outPath
		], { stdio: ["ignore", "ignore", "inherit"] });

		const continuation = JSON.parse(fs.readFileSync(outPath, "utf8"));
		const joined = partial.record.concat(continuation);
		const ok = joined.length === fullRecord.length && joined.every((e, i) => same(e, fullRecord[i]));
		const firstDiff = ok ? -1 : joined.findIndex((e, i) => !same(e, fullRecord[i]));

		console.log(`saved at action ${cut}, loaded in a new process: ${ok ? "matches full run" : `MISMATCH (first difference at action ${firstDiff + 1})`}`);
		results.set(cut, joined);
	}

	const cut = cuts[0];
	const joined = results.get(cut);
	const identical = joined.length === fullRecord.length && joined.every((e, i) => same(e, fullRecord[i]));
	const indent = showTable ? "\n" : ""; // blank line between scheduler runs

	if (showTable) {
		console.log(`\nscheduler: ${kind}, seed: ${SEED}, save at action ${cut}`);
		console.log("  full run                              |  saved run (loaded by a new process)");
		console.log("  --------------------------------------|--------------------------------------");
		for (let i = 0; i < HANDS; i++) {
			const a = fullRecord[i];
			const b = joined[i];
			console.log(`  ${format(a)}  |  ${same(a, b) ? format(b) : `${format(b || {})}  <-- DIFF`}`);
		}
	}

	console.log(`${indent}${identical ? "IDENTICAL" : "MISMATCH"}: reloaded run ${identical ? "matches" : "differs from"} the uninterrupted run (${HANDS} actions)\n`);
	return identical;
}

async function main() {
	const argv = process.argv.slice(2);

	if (argv[0] === "--load") {
		await loadMode(argv.slice(1));
		return;
	}

	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rot-save-demo-"));
	const valid = ["speed", "action", "simple"];
	const first = (argv[0] || "").toLowerCase();
	const kinds = valid.indexOf(first) !== -1
		? [first]
		: (first === "all" || argv.length === 0 ? valid : null);
	if (!kinds) { throw new Error("usage: node save-load-demo.js [speed|action|simple|all] [cut...]"); }
	const cuts = (kinds.length === 1 && argv.length > 1) ? argv.slice(1).map(Number) : DEFAULT_CUTS;

	let allOk = true;
	for (let i = 0; i < kinds.length; i++) {
		const ok = await runKind(kinds[i], cuts, dir, i === 0);
		allOk = allOk && ok;
	}

	console.log(`${allOk ? "IDENTICAL" : "MISMATCH"}: ${allOk ? "all reloaded runs match" : "at least one reloaded run differs from"} the uninterrupted run${kinds.length > 1 ? ` (${kinds.join(", ")} schedulers, ${HANDS} actions each)` : ` (${HANDS} actions)`}`);
	process.exitCode = allOk ? 0 : 1;
}

/*
 * Node prints a MODULE_TYPELESS_PACKAGE_JSON warning when loading the ES
 * modules in lib/ from a CommonJS script; it is harmless. Keep the output
 * clean for recording.
 */
const origEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
	const text = String(warning && warning.message || warning);
	if (text.includes("MODULE_TYPELESS_PACKAGE_JSON") || text.includes("Reparsing as ES module")) { return; }
	return origEmitWarning.call(process, warning, ...rest);
};

/* The library is ES modules; load it dynamically from this CommonJS script. */
let ROT;
import(path.join(__dirname, "lib", "index.js")).then(module => {
	ROT = module;
	return main();
}).catch(error => {
	console.error(error);
	process.exitCode = 1;
});
