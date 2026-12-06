/**
 * Helpers shared by the state-saving APIs.
 *
 * A saved state never contains references to game objects. Actors (or any
 * other values handled by the schedulers) are represented by stable IDs that
 * are supplied by the game.
 */
export declare type ActorId = string | number;
export declare type ActorIdFunction<T> = (actor: T) => ActorId;
export declare type ActorResolver<T> = ((id: ActorId) => T) | {
    [id: string]: T;
} | {
    [id: number]: T;
};
export declare function validateActorId(id: unknown): ActorId;
export declare function resolveActor<T>(resolver: ActorResolver<T>, id: ActorId): T;
/**
 * Returns an id-producing function that is stable for a given actor and
 * rejects two different actors sharing the same id.
 */
export declare function createIdSerializer<T>(keyFn: ActorIdFunction<T>): ActorIdFunction<T>;
