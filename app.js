'use strict';
const S = window.RunwaySim;
const $ = id => document.getElementById(id);
const FIELDS = ['arrivalRate', 'depShare', 'separationSec', 'occupancySec', 'weather'];
let params = Object.assign({}, S.DEFAULTS);
let result = S.simulate(params);
let simTime = 0, playing = true, lastTs = null;

const SCENARIOS = {
  normal: { arrivalRate: 22, depShare: 0.45, separationSec: 75, occupancySec: 55, weather: 1.0, runways: 1 },
  fog:    { arrivalRate: 22, depShare: 0.45, separationSec: 110, occupancySec: 70, weather: 1.55, runways: 1 },
  peak:   { arrivalRate: 30, depShare: 0.5, separationSec: 75, occupancySec: 55, weather: 1.05, runways: 1 },
  dual:   { arrivalRate: 30, depShare: 0.5, separationSec: 75, occupancySec: 55, weather: 1.05, runways: 2 },
  tight:  { arrivalRate: 26, depShare: 0.4, separationSec: 55, occupancySec: 45, weather: 0.95, runways: 1 },
};

function fmtField(k, v) {
  return { arrivalRate: v + ' /h', depShare: Math.round(v * 100) + '% dep',
    separationSec: v + ' s', occupancySec: v + ' s',
    weather: '×' + (+v).toFixed(2) }[k];
}
function syncControls() {
  for (const k of FIELDS) { $('c-' + k).value = params[k]; $('o-' + k).textContent = fmtField(k, params[k]); }
  $('c-seed').value = params.seed;
  $('rwy1').classList.toggle('on', params.runways === 1);
  $('rwy2').classList.toggle('on', params.runways === 2);
}
function recompute(keepTime) {
  const frac = keepTime ? simTime / (params.hours * 3600) : 0;
  result = S.simulate(params);
  simTime = frac * params.hours * 3600;
  renderKPIs(); drawDelay(); drawQueue(); renderInsight();
}
for (const k of FIELDS) $('c-' + k).addEventListener('input', e => {
  params[k] = +e.target.value; $('o-' + k).textContent = fmtField(k, params[k]); recompute(true);
});
$('rwy1').onclick = () => { params.runways = 1; syncControls(); recompute(true); };
$('rwy2').onclick = () => { params.runways = 2; syncControls(); recompute(true); };
$('c-seed').addEventListener('change', e => { params.seed = Math.max(1, +e.target.value || 42); recompute(false); });
$('btn-seed').onclick = () => { params.seed = 1 + Math.floor(Math.random() * 99999); syncControls(); recompute(false); };
document.querySelectorAll('[data-scenario]').forEach(b => b.onclick = () => {
  Object.assign(params, SCENARIOS[b.dataset.scenario]); syncControls(); recompute(false); simTime = 0; playing = true; $('btn-play').textContent = '⏸ Pause';
});
$('btn-csv').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([S.toCSV(result)], { type: 'text/csv' }));
  a.download = `runwaylab-seed${params.seed}.csv`; a.click(); URL.revokeObjectURL(a.href);
};
$('btn-copy').onclick = async e => {
  const s = result.stats;
  const txt = `RunwayLab: demand ${s.demandPerHour.toFixed(1)}/h vs capacity ${s.capacityPerHour.toFixed(1)}/h ` +
    `(ρ=${s.utilization.toFixed(2)}, ${params.runways} runway(s), weather ×${params.weather}, seed ${params.seed}) — ` +
    `mean delay ${s.meanDelayMin.toFixed(1)} min, p95 ${s.p95DelayMin.toFixed(1)} min, max queue ${s.maxQueue}.`;
  try { await navigator.clipboard.writeText(txt); e.target.textContent = '✅ Copied!'; }
  catch { e.target.textContent = txt; }
  setTimeout(() => e.target.textContent = '📋 Copy results summary', 2500);
};

function renderKPIs() {
  const s = result.stats, rho = s.utilization;
  const cls = rho >= 1 ? 'bad' : rho >= 0.85 ? 'warn' : 'ok';
  const cards = [
    ['Capacity', s.capacityPerHour.toFixed(0) + '/h', ''],
    ['Demand', s.demandPerHour.toFixed(0) + '/h', ''],
    ['Utilization ρ', rho.toFixed(2), cls],
    ['Mean delay', s.meanDelayMin.toFixed(1) + ' min', s.meanDelayMin > 10 ? 'bad' : s.meanDelayMin > 4 ? 'warn' : 'ok'],
    ['p95 delay', s.p95DelayMin.toFixed(1) + ' min', ''],
    ['Max queue', s.maxQueue, s.maxQueue > 15 ? 'bad' : ''],
    ['Movements', s.movements, ''],
  ];
  $('kpis').innerHTML = cards.map(([k, v, c]) =>
    `<div class="kpi ${c}"><span>${k}</span><b>${v}</b></div>`).join('');
}

function renderInsight() {
  const s = result.stats, p = params, rho = s.utilization;
  const lines = [];
  if (rho >= 1) lines.push(`🚨 <strong>Saturated.</strong> Demand (${s.demandPerHour.toFixed(0)}/h) exceeds capacity (${s.capacityPerHour.toFixed(0)}/h), so the queue cannot clear — mean delay ${s.meanDelayMin.toFixed(1)} min and still growing at the end of the window. In real life this is where ground-delay programs and cancellations appear.`);
  else if (rho >= 0.85) lines.push(`⚠️ <strong>On the hockey stick.</strong> At ρ=${rho.toFixed(2)} there is almost no slack: a few extra movements per hour would multiply delay, not add to it. Mean delay ${s.meanDelayMin.toFixed(1)} min, worst 5% wait ${s.p95DelayMin.toFixed(1)}+ min.`);
  else lines.push(`✅ <strong>Comfortable.</strong> At ρ=${rho.toFixed(2)} the runway regularly catches up, so random bunching dissolves: mean delay only ${s.meanDelayMin.toFixed(1)} min. Try raising the arrival rate until ρ passes ~0.85 and watch what happens.`);
  const pair = [['ARR→ARR', S.headwaySec('ARR', 'ARR', p)], ['ARR→DEP', S.headwaySec('ARR', 'DEP', p)],
                ['DEP→ARR', S.headwaySec('DEP', 'ARR', p)], ['DEP→DEP', S.headwaySec('DEP', 'DEP', p)]]
               .sort((a, b) => b[1] - a[1])[0];
  lines.push(`Bottleneck gap: <strong>${pair[0]}</strong> at ${pair[1].toFixed(0)} s. ` +
    (p.occupancySec >= p.separationSec
      ? 'Runway occupancy is binding — faster runway exits (high-speed taxiways) would buy capacity.'
      : 'Separation is binding — better surveillance / wake recategorization would buy capacity.') +
    (p.weather > 1.2 ? ` Weather (×${p.weather.toFixed(2)}) alone has cut capacity to ${s.capacityPerHour.toFixed(0)}/h.` : ''));
  if (p.runways === 1 && rho > 0.8)
    lines.push(`💡 A second runway would roughly double capacity to ~${(2 * s.capacityPerHour).toFixed(0)}/h and drop ρ to ${(rho / 2).toFixed(2)} — try the “Second runway” scenario. Compare that cost with trimming peak demand by the same ρ.`);
  $('insight').innerHTML = lines.map(l => `<p>${l}</p>`).join('');
}

/* ---------- charts ---------- */
function axes(ctx, W, H, pad, xLab, yLab) {
  ctx.strokeStyle = '#35507e'; ctx.fillStyle = '#93a5c0'; ctx.font = '12px system-ui';
  ctx.beginPath(); ctx.moveTo(pad, 10); ctx.lineTo(pad, H - pad); ctx.lineTo(W - 10, H - pad); ctx.stroke();
  ctx.fillText(xLab, W / 2 - 40, H - 8); ctx.save(); ctx.translate(14, H / 2 + 30); ctx.rotate(-Math.PI / 2); ctx.fillText(yLab, 0, 0); ctx.restore();
}
function drawDelay() {
  const cv = $('chart-delay'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 44, yMax = 30;
  ctx.clearRect(0, 0, W, H); axes(ctx, W, H, pad, 'arrival rate /h', 'mean delay (min)');
  const pts = S.delayCurve(params);
  const X = a => pad + (a / 60) * (W - pad - 14), Y = d => (H - pad) - (Math.min(d, yMax) / yMax) * (H - pad - 16);
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.beginPath(); let started = false;
  for (const pt of pts) {
    if (pt.delayMin === null) break;
    const x = X(pt.arrivalRate), y = Y(pt.delayMin);
    started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
    if (pt.delayMin >= yMax) break;
  }
  ctx.stroke(); ctx.lineWidth = 1;
  // capacity envelope: arrival rate at which rho = 1
  const capArr = result.stats.capacityPerHour * (1 - params.depShare);
  ctx.strokeStyle = '#f87171'; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(X(capArr), 12); ctx.lineTo(X(capArr), H - pad); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#f87171'; ctx.fillText('capacity ≈ ' + capArr.toFixed(0) + ' arr/h', Math.min(X(capArr) + 5, W - 130), 24);
  const d = S.analyticDelayMin(params);
  ctx.fillStyle = '#fbbf24'; ctx.beginPath();
  ctx.arc(X(params.arrivalRate), Y(d === Infinity ? yMax : d), 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8eef8'; ctx.fillText('you: ' + params.arrivalRate + '/h', X(params.arrivalRate) + 9, Y(d === Infinity ? yMax : d) + 4);
}
function drawQueue() {
  const cv = $('chart-queue'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 44;
  ctx.clearRect(0, 0, W, H); axes(ctx, W, H, pad, 'simulated time (h)', 'aircraft waiting');
  const q = result.queueSeries, yMax = Math.max(4, result.stats.maxQueue);
  ctx.beginPath();
  q.forEach((v, i) => {
    const x = pad + (i / (q.length - 1)) * (W - pad - 14);
    const y = (H - pad) - (v / yMax) * (H - pad - 16);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineTo(W - 14, H - pad); ctx.lineTo(pad, H - pad); ctx.closePath();
  ctx.fillStyle = 'rgba(251,146,60,.18)'; ctx.fill();
  ctx.fillStyle = '#93a5c0'; ctx.fillText('peak ' + result.stats.maxQueue, pad + 6, 24);
}

/* ---------- runway animation ---------- */
function plane(ctx, x, y, s, color, flip) {
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); ctx.fillStyle = color;
  ctx.beginPath(); // simple top-view jet: fuselage + swept wings + tail
  ctx.moveTo(16 * s, 0); ctx.lineTo(2 * s, 3 * s); ctx.lineTo(-4 * s, 13 * s); ctx.lineTo(-7 * s, 13 * s);
  ctx.lineTo(-6 * s, 3 * s); ctx.lineTo(-12 * s, 3 * s); ctx.lineTo(-14 * s, 8 * s); ctx.lineTo(-16 * s, 8 * s);
  ctx.lineTo(-15 * s, 0); ctx.lineTo(-16 * s, -8 * s); ctx.lineTo(-14 * s, -8 * s); ctx.lineTo(-12 * s, -3 * s);
  ctx.lineTo(-6 * s, -3 * s); ctx.lineTo(-7 * s, -13 * s); ctx.lineTo(-4 * s, -13 * s); ctx.lineTo(2 * s, -3 * s);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawViz() {
  const cv = $('viz'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const horizon = params.hours * 3600;
  const waiting = result.movements.filter(m => m.sched <= simTime && simTime < m.start);
  const arrQ = waiting.filter(m => m.type === 'ARR'), depQ = waiting.filter(m => m.type === 'DEP');
  ctx.font = '13px system-ui'; ctx.fillStyle = '#93a5c0';
  ctx.fillText(`Holding stack (${arrQ.length})`, 24, 26);
  arrQ.slice(0, 18).forEach((m, i) => {
    const ang = simTime / 90 + i * 0.85, r = 34 + (i % 3) * 17;
    plane(ctx, 130 + Math.cos(ang) * r, 105 + Math.sin(ang) * r * 0.45, 0.8, '#38bdf8', Math.cos(ang) > 0);
  });
  const rwyY = params.runways === 2 ? [185, 265] : [225];
  rwyY.forEach((y, ri) => {
    ctx.fillStyle = '#1d2c47'; ctx.fillRect(230, y - 26, W - 270, 52);
    ctx.strokeStyle = '#e8eef8'; ctx.setLineDash([26, 20]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(245, y); ctx.lineTo(W - 55, y); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
    ctx.fillStyle = '#e8eef8'; ctx.font = 'bold 15px system-ui';
    ctx.fillText('RWY ' + (ri + 1), 238, y - 34);
    // active movement on this runway
    const active = result.movements.find(m => m.runway === ri + 1 && simTime >= m.start && simTime < m.start + params.occupancySec);
    if (active) {
      const f = (simTime - active.start) / params.occupancySec;
      const x = active.type === 'ARR' ? 260 + (W - 360) * (1 - Math.pow(1 - f, 2))
                                      : 280 + (W - 380) * f * f;
      plane(ctx, x, y, 1.25, active.type === 'ARR' ? '#38bdf8' : '#fb923c', false);
      ctx.fillStyle = '#e8eef8'; ctx.font = '12px system-ui';
      ctx.fillText(active.type + ' #' + active.id + (active.delayMin > 0.5 ? `  (+${active.delayMin.toFixed(0)} min)` : ''), x - 30, y - 34);
    }
  });
  ctx.fillStyle = '#93a5c0'; ctx.font = '13px system-ui';
  ctx.fillText(`Departure queue (${depQ.length})`, 24, H - 58);
  depQ.slice(0, 16).forEach((m, i) => plane(ctx, 70 + i * 52, H - 30, 0.9, '#fb923c', false));
  const done = result.movements.filter(m => m.start <= simTime).length;
  $('queue-now').textContent = `waiting ${waiting.length} · completed ${done}/${result.stats.movements}`;
  const hh = Math.floor(simTime / 3600), mm = Math.floor(simTime % 3600 / 60);
  $('clock').textContent = `T+${hh}:${String(mm).padStart(2, '0')} / ${params.hours}h`;
  if (document.activeElement !== $('scrub')) $('scrub').value = Math.round(simTime / horizon * 1000);
}
function tick(ts) {
  if (lastTs != null && playing) {
    simTime += (ts - lastTs) / 1000 * (+$('sel-speed').value);
    if (simTime >= params.hours * 3600) { simTime = params.hours * 3600; playing = false; $('btn-play').textContent = '↻ Replay'; }
  }
  lastTs = ts; drawViz(); requestAnimationFrame(tick);
}
$('btn-play').onclick = e => {
  if (simTime >= params.hours * 3600) simTime = 0;
  playing = !playing; e.target.textContent = playing ? '⏸ Pause' : '▶ Play';
};
$('scrub').addEventListener('input', e => { simTime = e.target.value / 1000 * params.hours * 3600; });

syncControls(); recompute(false); requestAnimationFrame(tick);
