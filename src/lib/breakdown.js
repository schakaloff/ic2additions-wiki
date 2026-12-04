/* Totals every craft and raw material for `wanted` (key -> count). Each item is expanded only after everything that
 * needs it, so batch recipes (one craft making several) are rounded up once. `recipeFor(key)` gives
 * { output: { count }, inputs: [{ key, count } | null], fluidInputs? } or nothing for a raw material. No DOM. */
export function breakDown(wanted, recipeFor) {
  const order = [], seen = new Set();
  const visit = (k) => {
    if (seen.has(k)) return; seen.add(k);
    const r = recipeFor(k);
    if (r) r.inputs.forEach((i) => i && visit(i.key));
    order.push(k);
  };
  Object.keys(wanted).forEach(visit);
  const need = { ...wanted }, raw = {}, fluids = {}, steps = [];
  for (const k of order.reverse()) {
    const n = need[k]; if (!n) continue;
    const r = recipeFor(k);
    if (!r) { raw[k] = n; continue; }
    const crafts = Math.ceil(n / r.output.count);
    const uses = {};
    r.inputs.forEach((i) => { if (i) uses[i.key] = (uses[i.key] || 0) + i.count * crafts; });
    Object.entries(uses).forEach(([key, c]) => { need[key] = (need[key] || 0) + c; });
    (r.fluidInputs || []).forEach((f) => { fluids[f.fluid] = (fluids[f.fluid] || 0) + f.amount * crafts; });
    steps.push({ key: k, need: n, made: crafts * r.output.count, uses, recipe: r, crafts });
  }
  return { raw, fluids, steps: steps.reverse() };    // simplest items first: the order you would craft them in
}
