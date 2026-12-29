export interface PoolStats {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
}

export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1)
  );
  return Math.round(sortedValues[idx] * 100) / 100;
}

export function metricsSnapshot(poolStats?: () => PoolStats) {
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.round(process.uptime()),
    memoryRssMb: Math.round((mem.rss / 1_048_576) * 10) / 10,
    heapUsedMb: Math.round((mem.heapUsed / 1_048_576) * 10) / 10,
    ...(poolStats ? { pool: poolStats() } : {}),
  };
}
