// Compare counted geometry with the recorded baseline. Growth past the limit
// names the scene, the metric, its budget and what the renderer now submits.
export const limit = 1.25
// A quarter of a tiny number is noise. Allow this much growth in any case.
const slack = { triangles: 5000, calls: 8, instances: 400 }

export function record({ results, resources }) {
  return {
    scenes: Object.fromEntries(Object.entries(results).map(([name, r]) => [name, {
      triangles: { median: r.triangles.median, peak: r.triangles.peak },
      calls: r.calls.peak,
      fallbackCalls: r.fallbackCalls.peak,
      treeInstances: r.treeInstances.peak,
      passes: Object.fromEntries(Object.entries(r.passPeaks).map(([pass, p]) => [pass, p.triangles])),
    }])),
    resources: Object.fromEntries(Object.entries(resources).map(([key, r]) => [key, { bufferMB: Math.round(r.bufferBytes / 2 ** 20 * 10) / 10 }])),
  }
}

export function overBudget(baseline, now) {
  const failures = []
  function check(scene, metric, budget, actual, spare) {
    if (!Number.isFinite(budget) || !Number.isFinite(actual)) {
      failures.push({ scene, metric, message: `${scene}: missing ${metric} baseline or measurement` })
      return
    }
    const most = Math.max(budget * limit, budget + spare)
    if (actual > most) failures.push({ scene, metric, baseline: budget, budget: Math.floor(most), actual,
      message: `${scene}: ${metric} is ${actual.toLocaleString('en-US')}, over its budget of ${Math.floor(most).toLocaleString('en-US')} (baseline ${budget.toLocaleString('en-US')})` })
  }
  for (const [scene, r] of Object.entries(now.scenes)) {
    const b = baseline.scenes[scene]
    if (!b) {
      failures.push({ scene, metric: 'baseline', message: `${scene}: no recorded baseline` })
      continue
    }
    check(scene, 'median triangles', b.triangles.median, r.triangles.median, 0)
    check(scene, 'peak triangles', b.triangles.peak, r.triangles.peak, 0)
    check(scene, 'draw calls', b.calls, r.calls, slack.calls)
    check(scene, 'fallback draw calls', b.fallbackCalls, r.fallbackCalls, slack.calls)
    check(scene, 'tree instances', b.treeInstances, r.treeInstances, slack.instances)
    // Name the pass as well, so a doubled shadow map cannot hide in the total.
    for (const [pass, triangles] of Object.entries(r.passes))
      check(scene, pass + ' triangles', b.passes[pass] ?? 0, triangles, slack.triangles)
  }
  for (const scene of Object.keys(baseline.scenes)) if (!now.scenes[scene])
    failures.push({ scene, metric: 'baseline', message: `${scene}: recorded but no longer measured` })
  for (const [key, r] of Object.entries(now.resources))
    check(key + ' renderer', 'buffer memory in MB', baseline.resources[key]?.bufferMB ?? 0, r.bufferMB, 0)
  return failures
}
