/* RunwayLab simulation core — deterministic, dependency-free.
   Works in the browser (window.RunwaySim) and in Node (module.exports).
   Model: two Poisson streams (arrivals, departures) feeding c runways.
   Each runway is a single server; the minimum gap between successive
   movements ("headway") depends on the pair of movement types, the
   separation minimum, runway occupancy time and a weather factor.
   This is a discrete-event simulation; an M/D/c-style analytic
   approximation (Allen–Cunneen) is provided for the delay curve. */
(function (global) {
  'use strict';

  // mulberry32: small, fast, seedable PRNG -> reproducible runs.
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DEFAULTS = {
    arrivalRate: 22,      // arrivals per hour (lambda_arr)
    depShare: 0.45,       // departures as share of all movements, 0..0.9
    separationSec: 75,    // separation minimum between movements
    occupancySec: 55,     // runway occupancy time (ROT)
    weather: 1.0,         // 1 = good; >1 fog/wind stretches every headway
    runways: 1,           // 1 or 2
    hours: 4,             // simulated horizon
    seed: 42,
  };

  function clampParams(p) {
    const q = Object.assign({}, DEFAULTS, p || {});
    q.arrivalRate = Math.min(60, Math.max(1, +q.arrivalRate || DEFAULTS.arrivalRate));
    q.depShare = Math.min(0.9, Math.max(0, +q.depShare || 0));
    q.separationSec = Math.min(240, Math.max(30, +q.separationSec || DEFAULTS.separationSec));
    q.occupancySec = Math.min(180, Math.max(20, +q.occupancySec || DEFAULTS.occupancySec));
    q.weather = Math.min(2.2, Math.max(0.8, +q.weather || 1));
    q.runways = q.runways >= 2 ? 2 : 1;
    q.hours = Math.min(12, Math.max(0.5, +q.hours || DEFAULTS.hours));
    q.seed = (q.seed >>> 0) || 42;
    return q;
  }

  /* Headway (s) before `next` may start, given previous movement type.
     ARR->ARR: separation (wake/radar). DEP->DEP: slightly tighter.
     ARR->DEP: must wait for the arrival to vacate (occupancy).
     DEP->ARR: separation + wake allowance behind a departing jet. */
  function headwaySec(prev, next, p) {
    let h;
    if (!prev) h = 0;
    else if (prev === 'ARR' && next === 'ARR') h = p.separationSec;
    else if (prev === 'DEP' && next === 'DEP') h = 0.9 * p.separationSec;
    else if (prev === 'ARR' && next === 'DEP') h = Math.max(p.occupancySec, 0.8 * p.separationSec);
    else h = 1.15 * p.separationSec; // DEP -> ARR
    return h * p.weather;
  }

  // Expected headway over random type pairs (depShare = P(DEP)).
  function expectedHeadwaySec(p) {
    const d = p.depShare, a = 1 - d;
    return a * a * headwaySec('ARR', 'ARR', p)
         + d * d * headwaySec('DEP', 'DEP', p)
         + a * d * headwaySec('ARR', 'DEP', p)
         + d * a * headwaySec('DEP', 'ARR', p);
  }

  // Saturation capacity: movements/hour the runway system can sustain.
  function capacityPerHour(p) {
    p = clampParams(p);
    return p.runways * 3600 / expectedHeadwaySec(p);
  }

  function demandPerHour(p) {
    p = clampParams(p);
    return p.arrivalRate / (1 - p.depShare); // arrivals + implied departures
  }

  /* Analytic mean queueing delay (minutes) via Allen–Cunneen M/G/c
     approximation with near-deterministic service (Cs^2 ~ 0.1):
       Wq ≈ (Ca^2 + Cs^2)/2 * ErlangC(c, rho) / (c*mu*(1-rho))
     Returns Infinity at/above saturation (rho >= 1): the queue
     grows without bound, which is exactly the lesson of the curve. */
  function erlangC(c, rho) {
    const a = c * rho;
    let sum = 0, term = 1;
    for (let k = 0; k < c; k++) { if (k > 0) term *= a / k; sum += term; }
    const last = term * (a / c) / (1 - rho);
    return last / (sum + last);
  }
  function analyticDelayMin(p, arrivalRateOverride) {
    p = clampParams(p);
    if (arrivalRateOverride != null) p = Object.assign({}, p, { arrivalRate: arrivalRateOverride });
    const mu = 3600 / expectedHeadwaySec(p);          // per-runway service rate /h
    const lambda = p.arrivalRate / (1 - p.depShare);  // total movements /h
    const rho = lambda / (p.runways * mu);
    if (rho >= 1) return Infinity;
    const wqHours = ((1 + 0.1) / 2) * erlangC(p.runways, rho) / (p.runways * mu * (1 - rho));
    return wqHours * 60;
  }

  function percentile(sorted, q) {
    if (!sorted.length) return 0;
    const i = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
    return sorted[i];
  }

  /* Discrete-event simulation.
     Returns movements [{id,type,sched,start,delayMin,runway}],
     a per-minute queue series, and summary statistics. */
  function simulate(rawParams) {
    const p = clampParams(rawParams);
    const rng = mulberry32(p.seed);
    const horizonSec = p.hours * 3600;
    const depRate = p.arrivalRate * p.depShare / (1 - p.depShare);

    // Generate Poisson streams (exponential inter-arrival times).
    const events = [];
    function stream(ratePerHour, type) {
      if (ratePerHour <= 0) return;
      let t = 0;
      for (;;) {
        t += -Math.log(1 - rng()) / (ratePerHour / 3600);
        if (t >= horizonSec) break;
        events.push({ type, sched: t });
      }
    }
    stream(p.arrivalRate, 'ARR');
    stream(depRate, 'DEP');
    events.sort((x, y) => x.sched - y.sched);

    // Assign each movement to the runway that can take it earliest (FCFS).
    const runways = Array.from({ length: p.runways }, () => ({ freeAt: 0, prev: null }));
    const movements = events.map((e, i) => {
      let best = 0, bestStart = Infinity;
      for (let r = 0; r < runways.length; r++) {
        const rw = runways[r];
        const start = Math.max(e.sched, rw.freeAt + headwaySec(rw.prev, e.type, p));
        if (start < bestStart) { bestStart = start; best = r; }
      }
      runways[best].freeAt = bestStart;
      runways[best].prev = e.type;
      return {
        id: i + 1, type: e.type, sched: e.sched, start: bestStart,
        delayMin: (bestStart - e.sched) / 60, runway: best + 1,
      };
    });

    // Queue length sampled every simulated minute.
    const minutes = Math.floor(p.hours * 60);
    const queueSeries = new Array(minutes + 1).fill(0);
    for (const m of movements) {
      const from = Math.ceil(m.sched / 60), to = Math.floor(m.start / 60);
      for (let t = Math.max(0, from); t <= Math.min(minutes, to); t++) queueSeries[t]++;
    }

    const delays = movements.map(m => m.delayMin).sort((x, y) => x - y);
    const cap = capacityPerHour(p), demand = demandPerHour(p);
    const completed = movements.filter(m => m.start <= horizonSec).length;
    const stats = {
      movements: movements.length,
      arrivals: movements.filter(m => m.type === 'ARR').length,
      departures: movements.filter(m => m.type === 'DEP').length,
      completed,
      capacityPerHour: cap,
      demandPerHour: demand,
      utilization: demand / cap, // rho
      meanDelayMin: delays.length ? delays.reduce((s, x) => s + x, 0) / delays.length : 0,
      p50DelayMin: percentile(delays, 0.5),
      p95DelayMin: percentile(delays, 0.95),
      maxDelayMin: delays.length ? delays[delays.length - 1] : 0,
      maxQueue: Math.max(0, ...queueSeries),
      analyticDelayMin: analyticDelayMin(p),
      saturated: demand >= cap,
    };
    return { params: p, movements, queueSeries, stats };
  }

  // Delay-vs-demand curve points (analytic), arrival rate swept 2..60/h.
  function delayCurve(rawParams) {
    const p = clampParams(rawParams);
    const pts = [];
    for (let arr = 2; arr <= 60; arr += 1) {
      const d = analyticDelayMin(p, arr);
      pts.push({ arrivalRate: arr, delayMin: d === Infinity ? null : d });
    }
    return pts;
  }

  function toCSV(result) {
    const s = result.stats, p = result.params;
    const head = [
      '# RunwayLab export',
      `# arrivalRate=${p.arrivalRate}/h depShare=${p.depShare} separation=${p.separationSec}s occupancy=${p.occupancySec}s weather=${p.weather} runways=${p.runways} hours=${p.hours} seed=${p.seed}`,
      `# capacity=${s.capacityPerHour.toFixed(1)}/h demand=${s.demandPerHour.toFixed(1)}/h rho=${s.utilization.toFixed(3)} meanDelayMin=${s.meanDelayMin.toFixed(2)} p95DelayMin=${s.p95DelayMin.toFixed(2)} maxQueue=${s.maxQueue}`,
      'id,type,scheduled_min,start_min,delay_min,runway',
    ];
    const rows = result.movements.map(m =>
      [m.id, m.type, (m.sched / 60).toFixed(2), (m.start / 60).toFixed(2),
       m.delayMin.toFixed(2), m.runway].join(','));
    return head.concat(rows).join('\n') + '\n';
  }

  const api = { DEFAULTS, clampParams, mulberry32, headwaySec, expectedHeadwaySec,
    capacityPerHour, demandPerHour, analyticDelayMin, simulate, delayCurve, toCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.RunwaySim = api;
})(typeof window !== 'undefined' ? window : globalThis);
