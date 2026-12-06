/**
 * Helpers shared by the state-saving APIs.
 *
 * A saved state never contains references to game objects. Actors (or any
 * other values handled by the schedulers) are represented by stable IDs that
 * are supplied by the game.
 */

export type ActorId = string | number;

export type ActorIdFunction<T> = (actor: T) => ActorId;

export type ActorResolver<T> = ((id: ActorId) => T) | { [id: string]: T } | { [id: number]: T };

export function validateActorId(id: unknown): ActorId {
	if (typeof id === "string") { return id; }
	if (typeof id === "number" && isFinite(id)) { return id; }
	throw new Error(`Invalid actor id ${JSON.stringify(id)}; actor ids must be finite numbers or strings`);
}

export function resolveActor<T>(resolver: ActorResolver<T>, id: ActorId): T {
	let actor: T | null | undefined;

	if (typeof resolver === "function") {
		actor = resolver(id);
	} else if (resolver && typeof resolver === "object") {
		actor = (resolver as { [id: string]: T })[String(id)];
	} else {
		throw new Error("No actor resolver supplied when loading state");
	}

	if (actor === undefined || actor === null) {
		throw new Error(`Cannot resolve actor id ${JSON.stringify(id)}: no matching actor was supplied`);
	}

	return actor;
}

/**
 * Returns an id-producing function that is stable for a given actor and
 * rejects two different actors sharing the same id.
 */
export function createIdSerializer<T>(keyFn: ActorIdFunction<T>): ActorIdFunction<T> {
	if (typeof keyFn !== "function") {
		throw new Error("A key function (actor => id) is required when saving state");
	}

	const byActor = new Map<T, ActorId>();
	const byId = new Map<ActorId, T>();

	return (actor: T) => {
		const previous = byActor.get(actor);
		if (previous !== undefined) { return previous; }

		const id = validateActorId(keyFn(actor));
		const existingActor = byId.get(id);
		if (existingActor !== undefined && existingActor !== actor) {
			throw new Error(`Duplicate actor id ${JSON.stringify(id)}; actor ids must be unique`);
		}

		byActor.set(actor, id);
		byId.set(id, actor);
		return id;
	};
}
