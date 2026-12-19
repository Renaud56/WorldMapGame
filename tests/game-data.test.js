import test from "node:test";
import assert from "node:assert/strict";
import {
  continentLabels,
  continentMapFocus,
  getContinentKey,
  oceanZones,
  shuffle,
  shuffleWithoutRepeating,
  zoomPanAroundPoint,
} from "../src/game-data.js";
import { franceDepartmentCapitals, franceRegionCapitals } from "../src/france-data.js";

test("maps countries from the Americas and Antarctica into playable continents", () => {
  assert.equal(getContinentKey({ region: "Americas", subregion: "South America" }), "South America");
  assert.equal(getContinentKey({ region: "Americas", subregion: "Central America" }), "North America");
  assert.equal(getContinentKey({ region: "Antarctic" }), "Antarctica");
});

test("offers every region and ocean expected by the world mode", () => {
  assert.equal(Object.keys(continentLabels).length, 7);
  assert.equal(oceanZones.length, 5);
  assert.equal(new Set(oceanZones.map((zone) => zone.id)).size, oceanZones.length);
});

test("defines a map focus for every playable continent", () => {
  assert.deepEqual(Object.keys(continentMapFocus), Object.keys(continentLabels));
  for (const focus of Object.values(continentMapFocus)) {
    assert.equal(focus.center.length, 2);
    assert.equal(focus.bounds.length, 4);
  }
});

test("shuffle preserves all items without mutating its source", () => {
  const source = [1, 2, 3, 4];
  const result = shuffle(source);
  assert.deepEqual([...result].sort(), source);
  assert.deepEqual(source, [1, 2, 3, 4]);
});

test("does not repeat the exact previous question order", () => {
  const items = [{ id: "A" }, { id: "B" }];
  const previous = ["A", "B"];
  const first = shuffleWithoutRepeating(items, previous);
  const second = shuffleWithoutRepeating(items, first.map((item) => item.id));
  assert.notDeepEqual(first.map((item) => item.id), previous);
  assert.notDeepEqual(second.map((item) => item.id), first.map((item) => item.id));
  assert.equal(first.length, items.length);
});

test("chooses a different target for consecutive single-question games", () => {
  const result = shuffleWithoutRepeating([{ id: "A" }, { id: "B" }], ["A"], 1);
  assert.equal(result.length, 1);
  assert.notEqual(result[0].id, "A");
});

test("keeps the focal point stable while zooming and moves it with the gesture", () => {
  const from = zoomPanAroundPoint([0, 0], [120, 90], [120, 90], 2, [100, 100]);
  assert.deepEqual(from, [-20, 10]);

  const moved = zoomPanAroundPoint([0, 0], [120, 90], [140, 80], 2, [100, 100]);
  assert.deepEqual(moved, [0, 0]);
});

test("provides a visible capital for every metropolitan French zone", () => {
  assert.equal(Object.keys(franceRegionCapitals).length, 13);
  assert.equal(Object.keys(franceDepartmentCapitals).length, 96);
  assert.ok(Object.values(franceDepartmentCapitals).every(Boolean));
});
