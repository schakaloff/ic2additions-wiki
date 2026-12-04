/* Small SVG line charts for the Reactor Planner: one y axis, crosshair with tooltip, optional marker line. */
const NS = 'http://www.w3.org/2000/svg';
const W = 640, H = 230, M = { left: 56, right: 14, top: 12, bottom: 38 };
const node = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
  if (parent) parent.append(e);
  return e;
};
const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) * p;
};
const short = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : `${+v.toFixed(1)}`);

/* opts: { label, series: [{name, color, values: [[x, y]]}], xMax, xTitle, xFmt, yFmt, limit: {value, label}, onPick(x) }
 * Returns { mark(x) } to move the marker line. */
export function lineChart(host, opts) {
  host.replaceChildren();
  const xMax = opts.xMax || 1;
  const top = niceMax(Math.max(...opts.series.flatMap((s) => s.values.map((v) => v[1])), opts.limit ? opts.limit.value : 0));
  const px = (x) => M.left + (x / xMax) * (W - M.left - M.right);
  const py = (y) => H - M.bottom - (y / top) * (H - M.top - M.bottom);

  const cap = document.createElement('figcaption'); cap.textContent = opts.label; host.append(cap);
  if (opts.series.length > 1) {
    const legend = document.createElement('ul'); legend.className = 'legend-line';
    opts.series.forEach((s) => {
      const li = document.createElement('li'); const key = document.createElement('i'); key.style.background = s.color;
      li.append(key, document.createTextNode(s.name)); legend.append(li);
    });
    host.append(legend);
  }
  const box = document.createElement('div'); box.className = 'plot'; host.append(box);
  const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.label }, box);
  for (let i = 0; i <= 4; i++) {
    const v = (top * i) / 4;
    node('line', { x1: M.left, x2: W - M.right, y1: py(v), y2: py(v), class: i ? 'grid-line' : 'axis-line' }, svg);
    node('text', { x: M.left - 8, y: py(v) + 4, 'text-anchor': 'end' }, svg).textContent = short(v);
  }
  for (let i = 0; i <= 4; i++) {
    const v = (xMax * i) / 4;
    node('text', { x: px(v), y: H - M.bottom + 17, 'text-anchor': i === 0 ? 'start' : i === 4 ? 'end' : 'middle' }, svg).textContent = opts.xFmt(v);
  }
  node('text', { x: (M.left + W - M.right) / 2, y: H - 4, 'text-anchor': 'middle' }, svg).textContent = opts.xTitle;
  if (opts.limit) {
    node('line', { x1: M.left, x2: W - M.right, y1: py(opts.limit.value), y2: py(opts.limit.value), class: 'limit-line' }, svg);
    node('text', { x: W - M.right, y: py(opts.limit.value) + 14, 'text-anchor': 'end', class: 'limit-text' }, svg).textContent = opts.limit.label;
  }
  opts.series.forEach((s) => node('path', {
    d: s.values.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join(''),
    fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round',
  }, svg));

  const marker = node('line', { y1: M.top, y2: H - M.bottom, class: 'marker-line', visibility: 'hidden' }, svg);
  const cross = node('line', { y1: M.top, y2: H - M.bottom, class: 'cross-line', visibility: 'hidden' }, svg);
  const dots = opts.series.map((s) => node('circle', { r: 4.5, fill: s.color, class: 'dot', visibility: 'hidden' }, svg));
  const tip = document.createElement('div'); tip.className = 'chart-tip'; tip.hidden = true; box.append(tip);

  const nearest = (values, x) => {
    let lo = 0, hi = values.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (values[mid][0] < x) lo = mid; else hi = mid; }
    return Math.abs(values[lo][0] - x) <= Math.abs(values[hi][0] - x) ? values[lo] : values[hi];
  };
  const xAt = (e) => {
    const r = svg.getBoundingClientRect();
    const x = (((e.clientX - r.left) / r.width) * W - M.left) / (W - M.left - M.right) * xMax;
    return Math.min(xMax, Math.max(0, x));
  };
  svg.addEventListener('pointermove', (e) => {
    const x = xAt(e);
    const points = opts.series.map((s) => nearest(s.values, x));
    const at = points[0][0];
    cross.setAttribute('x1', px(at)); cross.setAttribute('x2', px(at)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren();
    const head = document.createElement('small'); head.textContent = opts.xFmt(at); tip.append(head);
    points.forEach(([vx, vy], i) => {
      dots[i].setAttribute('cx', px(vx)); dots[i].setAttribute('cy', py(vy)); dots[i].setAttribute('visibility', 'visible');
      const line = document.createElement('span'); const key = document.createElement('i'); key.style.background = opts.series[i].color;
      line.append(key, document.createTextNode(`${opts.series[i].name}: ${opts.yFmt(vy)}`)); tip.append(line);
    });
    tip.hidden = false;
    const frac = px(at) / W;
    tip.style.left = `${frac * 100}%`;
    tip.style.transform = frac > 0.6 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)';
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; [cross, ...dots].forEach((e) => e.setAttribute('visibility', 'hidden')); });
  if (opts.onPick) { svg.classList.add('pickable'); svg.addEventListener('click', (e) => opts.onPick(xAt(e))); }

  return {
    mark(x) {
      if (x == null) { marker.setAttribute('visibility', 'hidden'); return; }
      marker.setAttribute('x1', px(x)); marker.setAttribute('x2', px(x)); marker.setAttribute('visibility', 'visible');
    },
  };
}
