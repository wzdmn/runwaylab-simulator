/* RunwayLab logic tests — run: node test.js */
'use strict';
const assert = require('assert');
const S = require('./sim.js');
let n = 0;
function check(name, fn) { fn(); n++; console.log('  ok -', name); }

console.log('RunwayLab simulation tests');

check('capacity sanity: 75s separation, good weather, 1 runway ≈ 40-55 mov/h', () => {
  const cap = S.capacityPerHour({ separationSec: 75, occupancySec: 55, weather: 1, depShare: 0.45, runways: 1 });
  console.log('    capacity =', cap.toFixed(1), 'mov/h');
  assert(cap > 40 && cap < 55, cap);
});

check('dual runway doubles capacity; fog (weather 1.6) cuts it ~37%', () => {
  const one = S.capacityPerHour({ runways: 1 });
  const two = S.capacityPerHour({ runways: 2 });
  const fog = S.capacityPerHour({ runways: 1, weather: 1.6 });
  console.log(`    1 rwy=${one.toFixed(1)}  2 rwy=${two.toFixed(1)}  fog=${fog.toFixed(1)}`);
  assert(Math.abs(two - 2 * one) < 1e-9);
  assert(Math.abs(fog - one / 1.6) < 1e-9);
});

check('headway rules: ARR->DEP waits for occupancy; weather stretches all', () => {
  const p = S.clampParams({ separationSec: 60, occupancySec: 90, weather: 1 });
  assert.strictEqual(S.headwaySec('ARR', 'DEP', p), 90);
  assert.strictEqual(S.headwaySec('ARR', 'ARR', p), 60);
  const fog = S.clampParams({ separationSec: 60, occupancySec: 90, weather: 1.5 });
  assert.strictEqual(S.headwaySec('ARR', 'ARR', fog), 90);
});

check('delay explodes near saturation (analytic M/D/c curve)', () => {
  const d = r => S.analyticDelayMin({ depShare: 0.45, runways: 1 }, r);
  console.log(`    delay @12 arr/h=${d(12).toFixed(2)}min  @20=${d(20).toFixed(2)}  @24=${d(24).toFixed(2)}  @40=${d(40)}`);
  assert(d(12) < d(20) && d(20) < d(24));
  assert(d(24) > 4 * d(12), 'nonlinear blow-up');
  assert.strictEqual(d(40), Infinity, 'above capacity delay is unbounded');
});

check('DES: mean delay grows with demand and queue builds when saturated', () => {
  const light = S.simulate({ arrivalRate: 10, seed: 7 });
  const busy = S.simulate({ arrivalRate: 22, seed: 7 });
  const over = S.simulate({ arrivalRate: 34, seed: 7 });
  for (const [k, r] of [['light', light], ['busy', busy], ['over', over]])
    console.log(`    ${k}: rho=${r.stats.utilization.toFixed(2)} meanDelay=${r.stats.meanDelayMin.toFixed(2)}min p95=${r.stats.p95DelayMin.toFixed(1)} maxQueue=${r.stats.maxQueue} mov=${r.stats.movements}`);
  assert(light.stats.meanDelayMin < busy.stats.meanDelayMin);
  assert(busy.stats.meanDelayMin < over.stats.meanDelayMin);
  assert(over.stats.saturated && over.stats.maxQueue > busy.stats.maxQueue);
  assert(!light.stats.saturated);
});

check('seeded reproducibility: same seed -> identical run; new seed -> different', () => {
  const a = S.simulate({ seed: 42 }), b = S.simulate({ seed: 42 }), c = S.simulate({ seed: 43 });
  assert.strictEqual(JSON.stringify(a.movements), JSON.stringify(b.movements));
  assert.notStrictEqual(JSON.stringify(a.movements), JSON.stringify(c.movements));
  console.log(`    seed42 meanDelay=${a.stats.meanDelayMin.toFixed(3)}min (identical on rerun), seed43=${c.stats.meanDelayMin.toFixed(3)}min`);
});

check('no movement starts before scheduled; runway gaps respect headway', () => {
  const r = S.simulate({ arrivalRate: 26, runways: 2, seed: 99 });
  for (const m of r.movements) assert(m.start >= m.sched - 1e-9 && m.delayMin >= 0);
  for (let rw = 1; rw <= 2; rw++) {
    const ms = r.movements.filter(m => m.runway === rw).sort((x, y) => x.start - y.start);
    for (let i = 1; i < ms.length; i++)
      assert(ms[i].start - ms[i - 1].start >= S.headwaySec(ms[i - 1].type, ms[i].type, r.params) - 1e-9,
        `gap violated on runway ${rw}`);
  }
  console.log(`    ${r.stats.movements} movements, all gaps legal on both runways`);
});

check('throughput never exceeds capacity over the horizon', () => {
  const r = S.simulate({ arrivalRate: 40, hours: 4, seed: 5 });
  const maxPossible = r.stats.capacityPerHour * 4 * 1.15; // +15% boundary slack
  console.log(`    completed=${r.stats.completed} <= cap*hours*1.15=${maxPossible.toFixed(0)}`);
  assert(r.stats.completed <= maxPossible);
});

check('CSV export has header, summary and one row per movement', () => {
  const r = S.simulate({ seed: 3 });
  const csv = S.toCSV(r);
  const lines = csv.trim().split('\n');
  assert(lines[3].startsWith('id,type,'));
  assert.strictEqual(lines.length, 4 + r.stats.movements);
});

check('delay curve is monotone and saturates (null beyond capacity)', () => {
  const pts = S.delayCurve({});
  let prev = -1, sawNull = false;
  for (const pt of pts) {
    if (pt.delayMin === null) { sawNull = true; continue; }
    assert(!sawNull && pt.delayMin >= prev - 1e-9);
    prev = pt.delayMin;
  }
  assert(sawNull);
});

console.log(`\nAll ${n} tests passed.`);
