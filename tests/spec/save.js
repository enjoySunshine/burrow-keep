describe("Save/Load", function() {
	describe("RNG", function() {
		it("should round-trip a complete state through JSON", function() {
			ROT.RNG.setSeed(424242);
			ROT.RNG.getUniform();
			var saved = JSON.parse(JSON.stringify(ROT.RNG.getSaveState()));
			var expected = ROT.RNG.getUniform();
			ROT.RNG.setSaveState(saved);
			expect(ROT.RNG.getUniform()).toEqual(expected);
			expect(ROT.RNG.getSeed()).toEqual(424242);
		});

		it("should keep non-finite seeds", function() {
			ROT.RNG.setSeed(0); /* getSeed() becomes Infinity */
			var saved = JSON.parse(JSON.stringify(ROT.RNG.getSaveState()));
			ROT.RNG.setSeed(1);
			ROT.RNG.setSaveState(saved);
			expect(ROT.RNG.getSeed()).toBe(Infinity);
		});

		it("should keep the old getState/setState behavior", function() {
			ROT.RNG.setSeed(1);
			ROT.RNG.getUniform();
			var state = ROT.RNG.getState();
			expect(state.length).toEqual(4);
			var val = ROT.RNG.getUniform();
			ROT.RNG.setState(state);
			expect(ROT.RNG.getUniform()).toEqual(val);
		});
	});

	describe("Scheduler and Engine", function() {
		var keyFn = function(actor) { return actor.id; };

		function makeActors(scheduler, act) {
			var actors = {};
			["A","B","C"].forEach(function(id) {
				actors[id] = {id: id, getSpeed: function() { return 100; }, act: act || function() {}};
				scheduler.add(actors[id], true);
			});
			return actors;
		}

		it("should round-trip an engine between actions", function() {
			var S1 = new ROT.Scheduler.Speed();
			var actors1 = makeActors(S1);
			/* complete two full rounds, then save between actions */
			for (var i = 0; i < 6; i++) { S1.next(); }
			var saved = JSON.parse(JSON.stringify(S1.getState(keyFn)));

			var S2 = new ROT.Scheduler.Speed();
			S2.setState(saved, actors1);

			/* both continue with identical actors and elapsed time */
			for (var j = 0; j < 6; j++) {
				var a = S1.next(), b = S2.next();
				expect(a && a.id).toEqual(b && b.id);
			}
			expect(S1.getTime()).toEqual(S2.getTime());

			/* and an engine built on top of the restored scheduler resumes */
			var E = new ROT.Engine(S2);
			var E0 = new ROT.Engine(S1);
			expect(E._lock).toEqual(E0._lock);
		});

		it("should restore a pending promise as a locked engine", function() {
			var S = new ROT.Scheduler.Speed();
			var E = new ROT.Engine(S);
			var log = [];
			var actors = makeActors(S, function() { log.push(this.id); });
			actors.A.act = function() { log.push("A"); return new Promise(function() {}); };

			E.start();
			expect(log.join("")).toEqual("A");
			expect(E._lock).toEqual(1);

			var saved = JSON.parse(JSON.stringify(E.getState(keyFn)));

			var S2 = new ROT.Scheduler.Speed();
			var E2 = new ROT.Engine(S2);
			var log2 = [];
			var actors2 = makeActors(S2, function() { log2.push(this.id); return new Promise(function() {}); });
			E2.setState(saved, actors2);

			/* the loaded engine is paused exactly like the saved one */
			expect(E2._lock).toEqual(1);
			/* releasing the input continues with B, as the saved game would */
			E2.unlock();
			expect(log2.join("")).toEqual("B");
		});

		it("should throw when a saved actor is missing", function() {
			var S = new ROT.Scheduler.Speed();
			var E = new ROT.Engine(S);
			var actors = makeActors(S);
			var saved = E.getState(keyFn);
			expect(function() {
				var S2 = new ROT.Scheduler.Speed();
				var E2 = new ROT.Engine(S2);
				E2.setState(saved, {A: actors.A, B: actors.B});
			}).toThrowError(/C/);
		});

		it("should reject an incompatible engine save state", function() {
			var S = new ROT.Scheduler.Speed();
			var E = new ROT.Engine(S);
			var actors = makeActors(S);
			var saved = E.getState(keyFn);
			var S2 = new ROT.Scheduler.Action();
			var E2 = new ROT.Engine(S2);
			expect(function() { E2.setState(saved, actors); }).toThrowError(/Action/);
		});
	});

	describe("GameSaveState", function() {
		it("should combine engine and RNG state", function() {
			ROT.RNG.setSeed(7);
			var S = new ROT.Scheduler.Speed();
			var E = new ROT.Engine(S);
			var A = {id: "A", getSpeed: function() { return 100; }, act: function() {}};
			S.add(A, true);
			S.next(); /* one actor acts; the engine is then between actions */

			var saved = JSON.parse(JSON.stringify(ROT.getSaveState(E, function(a) { return a.id; })));
			var expectedRng = ROT.RNG.getUniform();

			var S2 = new ROT.Scheduler.Speed();
			var E2 = new ROT.Engine(S2);
			ROT.setSaveState(E2, saved, {A: A});
			expect(ROT.RNG.getUniform()).toEqual(expectedRng);
			expect(S2.next()).toBe(A);
		});
	});
});
