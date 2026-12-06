import EventQueue, { EventQueueSaveState } from "../eventqueue.js";
import { ActorId, ActorIdFunction, ActorResolver } from "../serializer.js";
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
    constructor();
    /**
     * Identifier used in save states to verify that the scheduler is restored
     * by the same implementation.
     */
    getType(): string;
    /**
     * Implementation-specific state to include in a save. Pure data only.
     */
    protected _getExtraState(): any;
    /**
     * Restore implementation-specific state. Called after the queue has been
     * restored.
     */
    protected _setExtraState(_state: any): void;
    /**
     * @see ROT.EventQueue#getTime
     */
    getTime(): number;
    /**
     * @param {?} item
     * @param {bool} repeat
     */
    add(item: T, repeat: boolean): this;
    /**
     * Get the time the given item is scheduled for
     * @param {?} item
     * @returns {number} time
     */
    getTimeOf(item: T): number | undefined;
    /**
     * Clear all items
     */
    clear(): this;
    /**
     * Remove a previously added item
     * @param {?} item
     * @returns {bool} successful?
     */
    remove(item: any): boolean;
    /**
     * Schedule next item
     * @returns {?}
     */
    next(): any;
    /**
     * Export the complete scheduler state as a plain, JSON-serializable
     * object. Items are represented by ids produced by the supplied key
     * function; no game object references are stored.
     *
     * The queue is exported verbatim (heap layout, insertion counter, elapsed
     * time), and the pending repeat/current bookkeeping is included, so a
     * restored scheduler continues with exactly the same ordering.
     */
    getState(keyFn: ActorIdFunction<T>): SchedulerSaveState;
    /**
     * Restore a state previously returned by getState.
     *
     * @param state The saved state
     * @param resolver A function or an object map translating saved ids back to items
     */
    setState(state: SchedulerSaveState, resolver: ActorResolver<T>): this;
}
