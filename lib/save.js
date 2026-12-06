import RNG from "./rng.js";
/**
 * Capture the engine and RNG state in one plain, JSON-serializable object.
 *
 * @param engine The engine running the game
 * @param keyFn Returns a stable, unique id for each actor
 */
export function getState(engine, keyFn) {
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
export function setState(engine, state, resolver) {
    if (!state || typeof state !== "object") {
        throw new Error("Invalid save state");
    }
    if (state.version !== 1) {
        throw new Error(`Unsupported save state version ${JSON.stringify(state.version)}`);
    }
    if (!state.engine || !state.rng) {
        throw new Error("Invalid save state: missing engine or RNG state");
    }
    RNG.setSaveState(state.rng);
    engine.setState(state.engine, resolver);
    return engine;
}
export default { getState, setState };
