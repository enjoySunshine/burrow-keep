import Scheduler, {SchedulerSaveState} from "./scheduler/scheduler.js";
import {ActorResolver} from "./serializer.js";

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

	constructor(scheduler: Scheduler) {
		this._scheduler = scheduler;
		this._lock = 1;
		this._waitingForPromise = false;
	}

	/**
	 * Start the main loop. When this call returns, the loop is locked.
	 */
	start() { return this.unlock(); }

	/**
	 * Interrupt the engine by an asynchronous action
	 */
	lock() {
		this._lock++;
		return this;
	}

	/**
	 * Resume execution (paused by a previous lock)
	 */
	unlock() {
		if (!this._lock) { throw new Error("Cannot unlock unlocked engine"); }
		this._lock--;
		this._waitingForPromise = false;

		while (!this._lock) {
			let actor = this._scheduler.next();
			if (!actor) { return this.lock(); } /* no actors */
			let result = actor.act();
			if (result && result.then) { /* actor returned a "thenable", looks like a Promise */
				this.lock();
				this._waitingForPromise = true;
				result.then(this.unlock.bind(this));
			}
		}

		return this;
	}

	/**
	 * Export the complete engine state (including the scheduler) as a plain,
	 * JSON-serializable object. Actors are represented by ids supplied by
	 * keyFn.
	 */
	getState(keyFn: (actor: any) => string | number): EngineSaveState {
		return {
			scheduler: this._scheduler.getState(keyFn),
			lock: this._lock,
			waitingForPromise: this._waitingForPromise
		};
	}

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
	setState(state: EngineSaveState, resolver: ActorResolver<any>) {
		if (!state || !state.scheduler) { throw new Error("Invalid engine state"); }
		if (typeof state.lock !== "number" || !isFinite(state.lock) || state.lock < 0) {
			throw new Error("Invalid engine state: lock");
		}

		this._scheduler.setState(state.scheduler, resolver);

		/*
		 * A lock count of zero means the loop was running. Recreate the same
		 * "paused right before the next action" state that a locked engine has,
		 * so that start()/unlock() continues with scheduler.next().
		 *
		 * When a promise was pending at save time, the current actor has
		 * already acted; the engine is simply locked. The caller resolves
		 * whatever input/action the promise represented and unlocks, exactly
		 * as the promise's completion would have done. The scheduler then
		 * advances (and re-schedules the current actor) as usual.
		 */
		this._waitingForPromise = !!state.waitingForPromise;
		this._lock = state.lock === 0 ? 1 : state.lock;

		return this;
	}
}
