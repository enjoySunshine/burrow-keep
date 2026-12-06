import Engine, { EngineSaveState } from "./engine.js";
import { RNGState } from "./rng.js";
import { ActorIdFunction, ActorResolver } from "./serializer.js";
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
export declare function getState(engine: Engine, keyFn: ActorIdFunction<any>): GameSaveState;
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
export declare function setState(engine: Engine, state: GameSaveState, resolver: ActorResolver<any>): Engine;
declare const _default: {
    getState: typeof getState;
    setState: typeof setState;
};
export default _default;
