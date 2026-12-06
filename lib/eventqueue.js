import { MinHeap } from "./MinHeap.js";
import { createIdSerializer, resolveActor } from "./serializer.js";
export default class EventQueue {
    /**
     * @class Generic event queue: stores events and retrieves them based on their time
     */
    constructor() {
        this._time = 0;
        this._events = new MinHeap();
    }
    /**
     * @returns {number} Elapsed time
     */
    getTime() { return this._time; }
    /**
     * Clear all scheduled events
     */
    clear() {
        this._events = new MinHeap();
        return this;
    }
    /**
     * @param {?} event
     * @param {number} time
     */
    add(event, time) {
        this._events.push(event, time);
    }
    /**
     * Locates the nearest event, advances time if necessary. Returns that event and removes it from the queue.
     * @returns {? || null} The event previously added by addEvent, null if no event available
     */
    get() {
        if (!this._events.len()) {
            return null;
        }
        let { key: time, value: event } = this._events.pop();
        if (time > 0) { /* advance */
            this._time += time;
            this._events.shift(-time);
        }
        return event;
    }
    /**
     * Get the time associated with the given event
     * @param {?} event
     * @returns {number} time
     */
    getEventTime(event) {
        const r = this._events.find(event);
        if (r) {
            const { key } = r;
            return key;
        }
        return undefined;
    }
    /**
     * Remove an event from the queue
     * @param {?} event
     * @returns {bool} success?
     */
    remove(event) {
        return this._events.remove(event);
    }
    ;
    /**
     * Export the queue state as a plain, JSON-serializable object. Every queued
     * item is stored through the supplied key function, so no references to
     * game objects leak into the result.
     *
     * The heap layout, the insertion counter and the elapsed time are all
     * preserved, which keeps the ordering of items scheduled for the same
     * moment identical after loading.
     */
    getState(keyFn) {
        const idOf = createIdSerializer(keyFn);
        const events = this._events.getState();
        return {
            time: this._time,
            events: {
                timestamp: events.timestamp,
                heap: events.heap.map(({ key, timestamp, value }) => ({ key, timestamp, value: idOf(value) }))
            }
        };
    }
    /**
     * Restore a state previously returned by getState.
     *
     * Items are looked up by their saved ids via the resolver (a function or an
     * object map). A missing item is an error: silently dropping a scheduled
     * item would change the turn order.
     */
    setState(state, resolver) {
        if (!state || typeof state.time !== "number" || !state.events) {
            throw new Error("Invalid event queue state");
        }
        if (typeof state.events.timestamp !== "number" || !Array.isArray(state.events.heap)) {
            throw new Error("Invalid event queue heap state");
        }
        const heap = state.events.heap.map(({ key, timestamp, value }) => {
            if (typeof key !== "number" || typeof timestamp !== "number") {
                throw new Error("Invalid event queue entry");
            }
            return { key, timestamp, value: resolveActor(resolver, value) };
        });
        this._time = state.time;
        this._events.setState({ timestamp: state.events.timestamp, heap });
        return this;
    }
}
