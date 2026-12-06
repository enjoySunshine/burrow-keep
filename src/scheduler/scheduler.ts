import EventQueue, {EventQueueSaveState} from "../eventqueue.js";
import {ActorId, ActorIdFunction, ActorResolver, createIdSerializer, resolveActor} from "../serializer.js";

export interface SchedulerSaveState {
	/** Scheduler implementation this state belongs to */
	type: string;
	/** The underlying event queue */
	queue: EventQueueSaveState;
	/** Ids of items that are re-scheduled automatically */
	repeat: ActorId[];
	/** Id of the item that was scheduled last, or null */
	current: ActorId | null;
	/** Implementation-specific state, if any */
	extra?: any;
}

export default class Scheduler<T = any> {
	_queue: EventQueue<T>;
	_repeat: T[];
	_current: any;

	/**
	 * @class Abstract scheduler
	 */
	constructor() {
		this._queue = new EventQueue<T>();
		this._repeat = [];
		this._current = null;
	}

	/**
	 * Identifier used in save states to verify that the scheduler is restored
	 * by the same implementation.
	 */
	getType() { return "Scheduler"; }

	/**
	 * Implementation-specific state to include in a save. Pure data only.
	 */
	protected _getExtraState(): any { return undefined; }

	/**
	 * Restore implementation-specific state. Called after the queue has been
	 * restored.
	 */
	protected _setExtraState(_state: any) {}

	/**
	 * @see ROT.EventQueue#getTime
	 */
	getTime() { return this._queue.getTime(); }

	/**
	 * @param {?} item
	 * @param {bool} repeat
	 */
	add(item:T, repeat:boolean) {
		if (repeat) { this._repeat.push(item); }
		return this;
	}

	/**
	 * Get the time the given item is scheduled for
	 * @param {?} item
	 * @returns {number} time
	 */
	getTimeOf(item: T) {
		return this._queue.getEventTime(item);
	}

	/**
	 * Clear all items
	 */
	clear() {
		this._queue.clear();
		this._repeat = [];
		this._current = null;
		return this;
	}

	/**
	 * Remove a previously added item
	 * @param {?} item
	 * @returns {bool} successful?
	 */
	remove(item: any) {
		let result = this._queue.remove(item);

		let index = this._repeat.indexOf(item);
		if (index != -1) { this._repeat.splice(index, 1); }

		if (this._current == item) { this._current = null; }

		return result;
	}

	/**
	 * Schedule next item
	 * @returns {?}
	 */
	next() {
		this._current = this._queue.get();
		return this._current;
	}

	/**
	 * Export the complete scheduler state as a plain, JSON-serializable
	 * object. Items are represented by ids produced by the supplied key
	 * function; no game object references are stored.
	 *
	 * The queue is exported verbatim (heap layout, insertion counter, elapsed
	 * time), and the pending repeat/current bookkeeping is included, so a
	 * restored scheduler continues with exactly the same ordering.
	 */
	getState(keyFn: ActorIdFunction<T>): SchedulerSaveState {
		const idOf = createIdSerializer(keyFn);
		const extra = this._getExtraState();
		const state: SchedulerSaveState = {
			type: this.getType(),
			queue: this._queue.getState(idOf),
			repeat: this._repeat.map(item => idOf(item)),
			current: this._current === null ? null : idOf(this._current)
		};
		if (extra !== undefined) { state.extra = extra; }
		return state;
	}

	/**
	 * Restore a state previously returned by getState.
	 *
	 * @param state The saved state
	 * @param resolver A function or an object map translating saved ids back to items
	 */
	setState(state: SchedulerSaveState, resolver: ActorResolver<T>) {
		if (!state || typeof state.type !== "string" || !state.queue) {
			throw new Error("Invalid scheduler state");
		}
		if (state.type !== this.getType()) {
			throw new Error(`Cannot load ${JSON.stringify(state.type)} scheduler state into a ${this.getType()} scheduler`);
		}
		if (!Array.isArray(state.repeat)) {
			throw new Error("Invalid scheduler repeat state");
		}
		if (state.current === undefined) {
			throw new Error("Invalid scheduler current state");
		}

		const repeat = state.repeat.map(id => resolveActor(resolver, id));
		const current = state.current === null ? null : resolveActor(resolver, state.current);

		this._queue.setState(state.queue, resolver);
		this._repeat = repeat;
		this._current = current;
		this._setExtraState(state.extra);

		return this;
	}
}
