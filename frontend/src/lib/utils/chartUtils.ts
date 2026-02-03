export interface TimePoint {
  time: number;
  x: number;
  y: number;
}

export interface ChartSegment {
  points: TimePoint[];
  linePath: string;
  areaPath: string;
}

export interface TimeGridLine {
  x: number;
  label: string;
  time: number;
}

export interface GapRegion {
  startX: number;
  endX: number;
  startTime: number;
  endTime: number;
}

export interface TimeBasedLayout {
  segments: ChartSegment[];
  gridLines: TimeGridLine[];
  allPoints: TimePoint[];
  gaps: GapRegion[];
}

export function computeTimeX(
  time: number,
  minTime: number,
  maxTime: number,
  paddingLeft: number,
  chartWidth: number,
): number {
  const timeRange = maxTime - minTime;
  if (timeRange === 0) return paddingLeft + chartWidth / 2;
  return paddingLeft + ((time - minTime) / timeRange) * chartWidth;
}

export function detectGaps(
  timestamps: number[],
  thresholdMultiplier: number = 1.5,
): Set<number> {
  const gaps = new Set<number>();
  if (timestamps.length < 3) return gaps;

  const intervals: number[] = [];
  for (let i = 1; i < timestamps.length; i++) {
    intervals.push(timestamps[i] - timestamps[i - 1]);
  }

  const sorted = [...intervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  const threshold = median * thresholdMultiplier;

  for (let i = 0; i < intervals.length; i++) {
    if (intervals[i] > threshold) {
      gaps.add(i);
    }
  }

  return gaps;
}

function buildSegment(points: TimePoint[], baselineY: number): ChartSegment {
  const linePath = points.map((p) => `${p.x},${p.y}`).join(" ");
  const firstX = points[0].x;
  const lastX = points[points.length - 1].x;
  const areaPath = `${firstX},${baselineY} ${linePath} ${lastX},${baselineY}`;
  return { points, linePath, areaPath };
}

const NICE_INTERVALS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  30 * 60_000,
  60 * 60_000,
  3 * 60 * 60_000,
  6 * 60 * 60_000,
  12 * 60 * 60_000,
  24 * 60 * 60_000,
];

function formatGridTime(timestamp: number, interval: number): string {
  const date = new Date(timestamp);
  if (interval >= 24 * 60 * 60_000) {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function computeTimeGrid(
  minTime: number,
  maxTime: number,
  paddingLeft: number,
  chartWidth: number,
  targetLines: number = 4,
): TimeGridLine[] {
  const totalRange = maxTime - minTime;
  if (totalRange <= 0) return [];

  const idealInterval = totalRange / targetLines;
  let bestInterval = NICE_INTERVALS[0];
  let bestDist = Math.abs(idealInterval - bestInterval);
  for (const ni of NICE_INTERVALS) {
    const dist = Math.abs(idealInterval - ni);
    if (dist < bestDist) {
      bestDist = dist;
      bestInterval = ni;
    }
  }

  const firstTick = Math.ceil(minTime / bestInterval) * bestInterval;
  const lines: TimeGridLine[] = [];
  for (let t = firstTick; t <= maxTime; t += bestInterval) {
    const x = computeTimeX(t, minTime, maxTime, paddingLeft, chartWidth);
    lines.push({ x, label: formatGridTime(t, bestInterval), time: t });
  }

  return lines;
}

export function buildTimeBasedLayout(
  points: { time: number; y: number }[],
  paddingLeft: number,
  chartWidth: number,
  baselineY: number,
  gapThreshold: number = 1.5,
  targetGridLines: number = 4,
): TimeBasedLayout {
  if (points.length === 0) {
    return { segments: [], gridLines: [], allPoints: [], gaps: [] };
  }

  const times = points.map((p) => p.time);
  const minTime = times[0];
  const maxTime = times[times.length - 1];

  const allPoints: TimePoint[] = points.map((p) => ({
    time: p.time,
    x: computeTimeX(p.time, minTime, maxTime, paddingLeft, chartWidth),
    y: p.y,
  }));

  const detectedGaps =
    gapThreshold === Infinity
      ? new Set<number>()
      : detectGaps(times, gapThreshold);

  const segments: ChartSegment[] = [];
  const gapRegions: GapRegion[] = [];
  let currentSegment: TimePoint[] = [allPoints[0]];

  for (let i = 1; i < allPoints.length; i++) {
    if (detectedGaps.has(i - 1)) {
      if (currentSegment.length > 0) {
        segments.push(buildSegment(currentSegment, baselineY));
      }
      gapRegions.push({
        startX: allPoints[i - 1].x,
        endX: allPoints[i].x,
        startTime: allPoints[i - 1].time,
        endTime: allPoints[i].time,
      });
      currentSegment = [allPoints[i]];
    } else {
      currentSegment.push(allPoints[i]);
    }
  }
  if (currentSegment.length > 0) {
    segments.push(buildSegment(currentSegment, baselineY));
  }

  const gridLines = computeTimeGrid(
    minTime,
    maxTime,
    paddingLeft,
    chartWidth,
    targetGridLines,
  );

  return { segments, gridLines, allPoints, gaps: gapRegions };
}

export function findClosestPoint<T extends TimePoint>(
  allPoints: T[],
  mouseX: number,
  maxDistance: number,
): { index: number; point: T } | null {
  if (allPoints.length === 0) return null;

  let lo = 0;
  let hi = allPoints.length - 1;

  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (allPoints[mid].x < mouseX) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let bestIdx = lo;
  let bestDist = Math.abs(allPoints[lo].x - mouseX);

  if (lo > 0) {
    const prevDist = Math.abs(allPoints[lo - 1].x - mouseX);
    if (prevDist < bestDist) {
      bestIdx = lo - 1;
      bestDist = prevDist;
    }
  }

  if (bestDist > maxDistance) return null;

  return { index: bestIdx, point: allPoints[bestIdx] };
}
