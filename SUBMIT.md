# STEM For Tomorrow — Devpost submission pack (copy-paste)

Deadline: Dec 18 2026 23:59 PST (= Dec 19 15:59 CST) · free · solo
Official: https://stem-for-tomorrow.devpost.com/
Suggested track: **Engineering & Infrastructure** (also fits Math & Physics)

## Project name
RunwayLab — Interactive Runway Capacity & Delay Simulator

## Tagline (≤ ~140 chars)
Why does a 10% busier airport feel twice as delayed? Fly the queueing theory: arrivals, separation, weather, and the delay hockey stick.

## Description (paste into "About the project")

### Inspiration
As an air-traffic-control undergraduate, I kept meeting the same surprising
fact in class: runway delay doesn't grow proportionally with traffic — it
explodes. A runway at 80% of capacity feels fine; at 95% it melts down.
I wanted a tool where anyone could *feel* that nonlinearity instead of just
reading the formula, so I built RunwayLab.

### What it does
RunwayLab is a fully offline, dependency-free web app that simulates a
runway as what it mathematically is: a queueing system. You control arrival
rate, arrival/departure mix, separation minimum, runway occupancy time,
wind/weather factor, and 1 vs 2 runways. A seeded discrete-event simulation
animates the holding stack, departure queue, landings and take-offs, while
live charts show the analytic delay-vs-demand "hockey stick" (with capacity
envelope and your operating point) and queue length over time. One-click
what-if scenarios (fog bank, peak bank, second runway, tight separation),
a plain-language insight panel that names the bottleneck, and CSV export of
every movement make it usable for teaching and experiments. Same seed +
same settings = identical traffic, so comparisons are reproducible.

### How I built it
Vanilla HTML/CSS/JS, canvas rendering, zero external assets. The core
(`sim.js`) models two Poisson streams feeding c runways FCFS, with
pair-dependent headways (ARR→ARR separation, ARR→DEP occupancy, DEP→ARR
wake, DEP→DEP), all stretched by a weather factor. Capacity μ = c·3600/E[h];
utilization ρ = λ/μ; analytic mean delay via the Allen–Cunneen M/G/c
approximation, Wq ≈ 0.55·ErlangC(c,ρ)/(c·μ·(1−ρ)). The DES animation and the
analytic curve cross-check each other. A Node test suite (10 tests) verifies
capacity sanity, delay blow-up near saturation, seeded reproducibility,
headway legality and throughput ≤ capacity.

### Challenges
Making the model honest but legible: pair-dependent headways and mixed
operations matter (a departure behind an arrival waits for occupancy, not
separation), yet every number on screen had to be explainable in one
sentence. Balancing the analytic curve against the stochastic simulation —
and showing where each is trustworthy — was the main design problem.

### Accomplishments
A working simulator where the 1/(1−ρ) blow-up is something you discover by
dragging one slider; reproducible seeded experiments; fog cutting capacity
~37% and a second runway restoring it, both in one click; everything
verified by automated tests and exportable to CSV for classroom analysis.

### What I learned
Queueing intuition beats formulas alone: utilization, not demand, is the
variable that decides delay — and capacity is a *time gap*, not a place.
I also learned to validate a stochastic model against its analytic
approximation instead of trusting either one alone.

### What's next
Wake-turbulence aircraft categories, scheduled bank waves instead of pure
Poisson demand, sequencing optimization vs FCFS, and a ground-delay-program
mode that meters arrivals to protect the runway.

## Built with
javascript, html5, css3, canvas, queueing-theory, discrete-event-simulation

## Try it / GitHub
https://github.com/wzdmn/runwaylab-simulator
(Open `index.html` — no install. `node test.js` runs the test suite.)

## Screenshots to upload (take these, 3–5)
1. Normal day: runway animation + KPI cards.
2. Fog bank scenario: capacity dropped, queue building, insight panel.
3. Peak bank saturated: red ρ, hockey-stick dot past capacity line.
4. Delay-vs-demand + queue charts close-up.
5. The math section.

## AI-use disclosure (paste where asked)
Built with AI assistance (Muse): I specified the concept, queueing model
and scenarios from my air-traffic-control studies; AI helped write and test
the code and docs. All logic is original and dependency-free, verified by
the included test suite. No third-party data or assets.

---

# Demo video script (2–5 min; target ~2:45, screen-record the app)

**0:00–0:20 Hook.** "This airport is at 81% of runway capacity and delay is
only a few minutes. Watch what happens when I add just a few more flights."
(Drag arrival rate up slowly; queue starts forming.)
**0:20–0:50 The idea.** "A runway is a queue. Capacity is 3600 divided by
the average gap between movements. The number that matters is utilization,
ρ — demand over capacity." (Point at KPI cards + capacity line on chart.)
**0:50–1:20 Hockey stick.** "Delay follows 1/(1−ρ). That's why it explodes
here…" (dot crosses capacity, mean delay jumps, holding stack grows)
"…and past capacity the queue never clears. That's a ground-delay program
in real life."
**1:20–1:50 Fog.** Click Fog bank. "Same demand, but weather stretches
every gap — capacity falls by over a third and delay multiplies. Nothing
about the planes changed; the gaps did."
**1:50–2:15 Fixes.** Click Second runway: "A second runway doubles
capacity and delay collapses." Then Tight separation: "Or shrink the gaps
— better surveillance and faster runway exits buy capacity without concrete."
**2:15–2:35 Trust.** "Every run is seeded and reproducible, the simulation
is cross-checked against the analytic M/D/c curve, 10 automated tests pass,
and you can export every movement to CSV." (Show export + insight panel.)
**2:35–2:45 Close.** "RunwayLab turns queueing theory into something you
can fly. Link in the description — open index.html and try to break the
airport yourself."

Recording tips: 1080p, browser zoom ~110%, hide bookmarks bar, narrate over
screen capture (OBS / built-in recorder), upload unlisted/public to YouTube
and paste the link in Devpost. Keep under 5:00, ideally ~2:45.

# Remaining manual steps (user)
1. Take 3–5 screenshots (list above).
2. Record + upload the demo video (script above).
3. Devpost: join hackathon, create project, paste fields above, add
   screenshots, video link, GitHub link, AI disclosure, submit before
   Dec 19 15:59 CST. (Muse does not log in / submit.)
