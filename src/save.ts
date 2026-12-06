import Engine, {EngineSaveState} from "./engine.js";
import RNG, {RNGState} from "./rng.js";
import {ActorIdFunction, ActorResolver} from "./serializer.js";

/**
 * Complete library-side save state: the engine (including the scheduler and
 * its event queue) and the global RNG. Game-specific data (actor descriptions,
 * maps, inventories, ...) is deliberately not included; the game supplies
 * that itself and only uses actor ids to reconnect it on load.
 */
export interface GameSaveState {
	version: 1;
	engine: EngineSaveState;
	rng: RNGState;
}

/**
 * Capture the engine and RNG state in one plain, JSON-serializable object.
 *
 * @param engine The engine running the game
 * @param keyFn Returns a stable, unique id for each actor
 */
export function getState(engine: Engine, keyFn: ActorIdFunction<any>): GameSaveState {
	return {
		version: 1,
		engine: engine.getState(keyFn),
		rng: RNG.getSaveState()
	};
}

/**
 * Restore a state previously returned by getState.
 *
 * @param engine A freshly constructed engine whose scheduler has the same
 *   (empty) type as the saved one
 * @param state The saved state
 * @param resolver A function or an object map translating saved actor ids back
 *   to the game's actor objects. Every id referenced by the state must resolve;
 *   a missing id throws.
 */
export function setState(engine: Engine, state: GameSaveState, resolver: ActorResolver<any>): Engine {
	if (!state || typeof state !== "object") { throw new Error("Invalid save state"); }
	if (state.version !== 1) { throw new Error(`Unsupported save state version ${JSON.stringify((state as any).version)}`); }
	if (!state.engine || !state.rng) { throw new Error("Invalid save state: missing engine or RNG state"); }

	RNG.setSaveState(state.rng);
	engine.setState(state.engine, resolver);
	return engine;
}

export default { getState, setState };
