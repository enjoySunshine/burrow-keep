import Scheduler, { SchedulerSaveState } from "./scheduler/scheduler.js";
import { ActorResolver } from "./serializer.js";
/**
 * @class Asynchronous main loop
 * @param {ROT.Scheduler} scheduler
 */
export interface EngineSaveState {
    /** The scheduler state, verbatim */
    scheduler: SchedulerSaveState;
    /**
     * The lock counter. Zero means the loop was running (between actions, or
     * inside an actor); a positive value means the loop was stopped.
     */
    lock: number;
    /**
     * True when an actor had returned a promise that had not settled at the
     * time of saving.
     */
    waitingForPromise: boolean;
}
export default class Engine {
    _scheduler: Scheduler;
    _lock: number;
    _waitingForPromise: boolean;
    constructor(scheduler: Scheduler);
    /**
     * Start the main loop. When this call returns, the loop is locked.
     */
    start(): this;
    /**
     * Interrupt the engine by an asynchronous action
     */
    lock(): this;
    /**
     * Resume execution (paused by a previous lock)
     */
    unlock(): this;
    /**
     * Export the complete engine state (including the scheduler) as a plain,
     * JSON-serializable object. Actors are represented by ids supplied by
     * keyFn.
     */
    getState(keyFn: (actor: any) => string | number): EngineSaveState;
    /**
     * Restore a state previously returned by getState. The scheduler must be
     * the same implementation and type as the one that produced the state.
     *
     * The restored engine is paused immediately before the next action, so
     * start() (or unlock()) continues exactly where the saved game stopped:
     *
     * - a promise that was pending at save time cannot be transferred; it is
     *   treated as having completed;
     * - a game saved while the loop was running (lock count zero) resumes with
     *   the next actor;
     * - any extra locks taken by the game are preserved.
     *
     * @param state Saved engine state
     * @param resolver Function or object map translating saved ids back to actors
     */
    setState(state: EngineSaveState, resolver: ActorResolver<any>): this;
}
