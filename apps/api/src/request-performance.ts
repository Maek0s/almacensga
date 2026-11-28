type RequestSample = {
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  completedAt: string;
  requestId: string;
};
type RouteStats = { count: number; errors: number; slow: number; totalMs: number; maxMs: number };
type InstallationMetrics = { routes: Map<string, RouteStats>; recent: RequestSample[]; slow: RequestSample[] };

const recentLimit = 100;
const slowLimit = 20;

export function createRequestPerformance(slowThresholdMs: number) {
  const installations = new Map<string, InstallationMetrics>();

  function record(installationId: string, sample: RequestSample) {
    let metrics = installations.get(installationId);
    if (!metrics) {
      metrics = { routes: new Map(), recent: [], slow: [] };
      installations.set(installationId, metrics);
    }
    const route = `${sample.method} ${sample.path}`;
    const stats = metrics.routes.get(route) ?? { count: 0, errors: 0, slow: 0, totalMs: 0, maxMs: 0 };
    stats.count += 1;
    stats.errors += Number(sample.statusCode >= 500);
    stats.totalMs += sample.durationMs;
    stats.maxMs = Math.max(stats.maxMs, sample.durationMs);
    metrics.routes.set(route, stats);

    metrics.recent.unshift(sample);
    if (metrics.recent.length > recentLimit) metrics.recent.pop();
    if (sample.durationMs >= slowThresholdMs) {
      stats.slow += 1;
      metrics.slow.unshift(sample);
      if (metrics.slow.length > slowLimit) metrics.slow.pop();
    }
  }

  function snapshot(installationId: string) {
    const metrics = installations.get(installationId);
    const routes = Object.fromEntries(Array.from(metrics?.routes ?? [], ([route, stats]) => [
      route, { ...stats, averageMs: Math.round(stats.totalMs / stats.count) },
    ]));
    return {
      routes,
      recentRequests: metrics?.recent.slice() ?? [],
      slowRequests: metrics?.slow.slice() ?? [],
      slowRequestThresholdMs: slowThresholdMs,
    };
  }

  return { record, snapshot };
}
