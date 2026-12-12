# ✈ RunwayLab — Interactive Runway Capacity & Delay Simulator

**Why does a 10% busier airport feel twice as delayed?** RunwayLab lets you
find out by flying the queueing theory yourself: set the arrival rate,
separation minimum, runway occupancy time, weather and arrival/departure
mix, then watch the holding stack and departure queue respond — live.

Built for **STEM For Tomorrow** (Engineering & Infrastructure / Math &
Physics) by an air-traffic-control undergraduate.

*No build step, no dependencies, fully offline.*

## Run it

Open `index.html` in any browser. That's it — no server, no build, no
network, no external assets. Or serve the folder:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## What you can do

- **Live runway animation** — holding stack, departure queue, landings and
  take-offs on 1 or 2 runways, with play/pause, speed and time scrubbing.
- **Five controls** — arrival rate λ, mixed-operations departure share,
  separation minimum, runway occupancy time (ROT), wind/weather factor.
- **What-if scenarios** — Normal day · Fog bank · Peak bank · Second
  runway · Tight separation.
- **Delay-vs-demand "hockey stick"** chart with the capacity envelope and
  your operating point; **queue-length-over-time** chart.
- **Plain-language insight panel** that names the bottleneck gap
  (e.g. DEP→ARR wake) and whether separation or occupancy binds.
- **CSV export** of every movement (scheduled/start/delay/runway) and a
  copyable results summary.
- **Reproducible**: a seed fully determines the traffic, so experiments
  are fair comparisons.

## The model

Two independent Poisson streams (arrivals at rate λ_arr; departures implied
by the mix) feed c ∈ {1, 2} runways, first-come-first-served. The minimum
gap ("headway") before a movement depends on the previous movement type:

| Pair | Headway |
|---|---|
| ARR → ARR | separation |
| DEP → DEP | 0.9 × separation |
| ARR → DEP | max(occupancy, 0.8 × separation) |
| DEP → ARR | 1.15 × separation (wake) |

all multiplied by the weather factor. With expected headway E[h]
(weighted by the mix):

- **Capacity** μ = c · 3600 / E[h] movements/hour
- **Utilization** ρ = λ / μ, λ = λ_arr / (1 − departure share)
- **Analytic mean delay** (Allen–Cunneen M/G/c, near-deterministic service):
  W_q ≈ 0.55 · ErlangC(c, ρ) / (c·μ·(1−ρ)) — note the 1/(1−ρ) blow-up.

The animation is a seeded **discrete-event simulation**; the curve is the
**analytic** approximation. Cross-checking the two is part of the lesson.

Default settings give capacity ≈ 49.6 movements/h; at 22 arrivals/h with a
45% departure share (ρ ≈ 0.81) mean delay is a few minutes — push demand
past capacity and the queue grows without bound, exactly as the math says.

## Assumptions & limitations

- Single aircraft class; no wake categories, no sequencing optimization,
  FCFS only.
- Poisson (memoryless) demand; real scheduled banks can peak harder.
- No taxiway/gate/airspace constraints; weather is one multiplier.
- Educational, order-of-magnitude model — **not** for operational planning.

## Tests

```bash
node test.js
```

10 tests: capacity sanity, dual-runway/fog scaling, headway rules, delay
blow-up near saturation, DES delay/queue growth, seeded reproducibility,
headway legality on both runways, throughput ≤ capacity, CSV shape,
delay-curve monotonicity. All passing (see `test.js` output values).

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure + plain-language math section |
| `styles.css` | Aviation-dark theme, responsive |
| `sim.js` | Simulation core (browser + Node, dependency-free) |
| `app.js` | Controls, canvas animation, charts, export |
| `test.js` | Node test harness for the simulation logic |
| `SUBMIT.md` | Devpost submission copy + demo-video script |

## AI-use disclosure

This project was built with AI assistance (Muse): the author specified the
concept, model and scenarios from air-traffic-control coursework knowledge;
AI helped write and test the code and documentation. All simulation logic
is original, dependency-free, and verified by the included test suite.
No third-party data, images or code are used.

## License

MIT — see `LICENSE`.
