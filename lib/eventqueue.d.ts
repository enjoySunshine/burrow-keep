import { MinHeap, MinHeapSaveState } from "./MinHeap.js";
import { ActorId, ActorIdFunction, ActorResolver } from "./serializer.js";
export interface EventQueueSaveState {
    time: number;
    events: MinHeapSaveState<ActorId>;
}
export default class EventQueue<T = any> {
    _time: number;
    _events: MinHeap<T>;
    /**
     * @class Generic event queue: stores events and retrieves them based on their time
     */
    constructor();
    /**
     * @returns {number} Elapsed time
     */
    getTime(): number;
    /**
     * Clear all scheduled events
     */
    clear(): this;
    /**
     * @param {?} event
     * @param {number} time
     */
    add(event: T, time: number): void;
    /**
     * Locates the nearest event, advances time if necessary. Returns that event and removes it from the queue.
     * @returns {? || null} The event previously added by addEvent, null if no event available
     */
    get(): T | null;
    /**
     * Get the time associated with the given event
     * @param {?} event
     * @returns {number} time
     */
    getEventTime(event: T): number | undefined;
    /**
     * Remove an event from the queue
     * @param {?} event
     * @returns {bool} success?
     */
    remove(event: T): boolean;
    /**
     * Export the queue state as a plain, JSON-serializable object. Every queued
     * item is stored through the supplied key function, so no references to
     * game objects leak into the result.
     *
     * The heap layout, the insertion counter and the elapsed time are all
     * preserved, which keeps the ordering of items scheduled for the same
     * moment identical after loading.
     */
    getState(keyFn: ActorIdFunction<T>): EventQueueSaveState;
    /**
     * Restore a state previously returned by getState.
     *
     * Items are looked up by their saved ids via the resolver (a function or an
     * object map). A missing item is an error: silently dropping a scheduled
     * item would change the turn order.
     */
    setState(state: EventQueueSaveState, resolver: ActorResolver<T>): this;
}
