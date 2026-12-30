import type {
  ChartTimeRange,
  ServerDataPoint,
  ServerHistories,
} from "../types";

export interface ChartTimeRangeConfig {
  value: ChartTimeRange;
  label: string;
  ms: number;
  xAxisFormat: string;
  tooltipFormat: string;
}

export const CHART_TIME_RANGES: ChartTimeRangeConfig[] = [
  {
    value: "5m",
    label: "5p",
    ms: 5 * 60 * 1000,
    xAxisFormat: "{value:%H:%M:%S}",
    tooltipFormat: "%H:%M:%S",
  },
  {
    value: "15m",
    label: "15p",
    ms: 15 * 60 * 1000,
    xAxisFormat: "{value:%H:%M:%S}",
    tooltipFormat: "%H:%M:%S",
  },
  {
    value: "30m",
    label: "30p",
    ms: 30 * 60 * 1000,
    xAxisFormat: "{value:%H:%M}",
    tooltipFormat: "%H:%M:%S",
  },
  {
    value: "1h",
    label: "1g",
    ms: 60 * 60 * 1000,
    xAxisFormat: "{value:%H:%M}",
    tooltipFormat: "%H:%M:%S",
  },
  {
    value: "3h",
    label: "3g",
    ms: 3 * 60 * 60 * 1000,
    xAxisFormat: "{value:%H:%M}",
    tooltipFormat: "%H:%M",
  },
  {
    value: "6h",
    label: "6g",
    ms: 6 * 60 * 60 * 1000,
    xAxisFormat: "{value:%H:%M}",
    tooltipFormat: "%H:%M",
  },
  {
    value: "24h",
    label: "24g",
    ms: 24 * 60 * 60 * 1000,
    xAxisFormat: "{value:%d/%m %H:%M}",
    tooltipFormat: "%d/%m %H:%M",
  },
];

export function getChartTimeRangeConfig(
  range: ChartTimeRange,
): ChartTimeRangeConfig {
  return (
    CHART_TIME_RANGES.find((item) => item.value === range) ??
    CHART_TIME_RANGES[1]
  );
}

export const MAX_RETENTION_MS = 24 * 60 * 60 * 1000;
export const TIER1_RAW_MS = 30 * 60 * 1000;
export const TIER2_1M_MS = 6 * 60 * 60 * 1000;
export const TIER2_BUCKET_MS = 60 * 1000;
export const TIER3_BUCKET_MS = 5 * 60 * 1000;
export const MAX_RENDER_POINTS = 180;

export type CompactPointTuple = [
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
];

function round2(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

function isOfflinePoint(pt: ServerDataPoint): boolean {
  return (
    pt.cpu === null &&
    pt.ram === null &&
    pt.latency === null &&
    pt.rps === null
  );
}

function maxNonNull(values: Array<number | null>): number | null {
  let max: number | null = null;
  for (const v of values) {
    if (v !== null && Number.isFinite(v)) {
      if (max === null || v > max) {
        max = v;
      }
    }
  }
  return round2(max);
}

function avgNonNull(values: Array<number | null>): number | null {
  let sum = 0;
  let count = 0;
  for (const v of values) {
    if (v !== null && Number.isFinite(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? round2(sum / count) : null;
}

function aggregateBuckets(
  points: ServerDataPoint[],
  bucketMs: number,
): ServerDataPoint[] {
  if (points.length === 0) return [];

  const buckets = new Map<number, ServerDataPoint[]>();
  for (const pt of points) {
    const bucketKey = Math.floor(pt.timestamp / bucketMs) * bucketMs;
    const list = buckets.get(bucketKey);
    if (list) {
      list.push(pt);
    } else {
      buckets.set(bucketKey, [pt]);
    }
  }

  const orderedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  const aggregated: ServerDataPoint[] = [];

  for (const key of orderedKeys) {
    const group = buckets.get(key)!;
    const lastTimestamp = group[group.length - 1].timestamp;

    if (group.every(isOfflinePoint)) {
      aggregated.push({
        timestamp: lastTimestamp,
        cpu: null,
        ram: null,
        latency: null,
        rps: null,
        totalRequest: null,
      });
      continue;
    }

    aggregated.push({
      timestamp: lastTimestamp,
      cpu: maxNonNull(group.map((p) => p.cpu)),
      latency: maxNonNull(group.map((p) => p.latency)),
      totalRequest: maxNonNull(group.map((p) => p.totalRequest)),
      ram: avgNonNull(group.map((p) => p.ram)),
      rps: avgNonNull(group.map((p) => p.rps)),
    });
  }

  return aggregated;
}

/**
 * Nen & phan tang du lieu lich su theo 3 tang (RRD):
 * - Tier 1 (0 -> 30p): giu nguyen raw
 * - Tier 2 (30p -> 6g): gop bucket 1 phut (max CPU/Latency/TotalReq, avg RAM/RPS)
 * - Tier 3 (6g -> 24g): gop bucket 5 phut (max CPU/Latency/TotalReq, avg RAM/RPS)
 * - Loai bo diem qua 24g
 */
export function compactServerHistory(
  points: ServerDataPoint[],
  now = Date.now(),
): ServerDataPoint[] {
  if (!points || points.length === 0) return [];

  const minTs = now - MAX_RETENTION_MS;
  const tier2Start = now - TIER2_1M_MS;
  const tier1Start = now - TIER1_RAW_MS;

  const valid = points.filter(
    (pt) => pt && Number.isFinite(pt.timestamp) && pt.timestamp >= minTs,
  );
  if (valid.length === 0) return [];

  let isSorted = true;
  for (let i = 1; i < valid.length; i++) {
    if (valid[i].timestamp < valid[i - 1].timestamp) {
      isSorted = false;
      break;
    }
  }
  const sorted = isSorted
    ? valid
    : [...valid].sort((a, b) => a.timestamp - b.timestamp);

  const tier3Raw: ServerDataPoint[] = [];
  const tier2Raw: ServerDataPoint[] = [];
  const tier1Raw: ServerDataPoint[] = [];

  for (const pt of sorted) {
    if (pt.timestamp < tier2Start) {
      tier3Raw.push(pt);
    } else if (pt.timestamp < tier1Start) {
      tier2Raw.push(pt);
    } else {
      tier1Raw.push({
        timestamp: pt.timestamp,
        cpu: round2(pt.cpu),
        ram: round2(pt.ram),
        latency: round2(pt.latency),
        rps: round2(pt.rps),
        totalRequest: round2(pt.totalRequest),
      });
    }
  }

  return [
    ...aggregateBuckets(tier3Raw, TIER3_BUCKET_MS),
    ...aggregateBuckets(tier2Raw, TIER2_BUCKET_MS),
    ...tier1Raw,
  ];
}

export function serializeHistories(
  histories: ServerHistories,
): Record<string, CompactPointTuple[]> {
  const result: Record<string, CompactPointTuple[]> = {};
  for (const [serverId, points] of Object.entries(histories)) {
    if (!points || points.length === 0) continue;
    result[serverId] = points.map((pt) => [
      pt.timestamp,
      round2(pt.cpu),
      round2(pt.ram),
      round2(pt.latency),
      round2(pt.rps),
      round2(pt.totalRequest),
    ]);
  }
  return result;
}

export function deserializeHistories(
  raw: Record<string, CompactPointTuple[]> | null | undefined,
  now = Date.now(),
): ServerHistories {
  const result: ServerHistories = {};
  if (!raw || typeof raw !== "object") return result;

  for (const [serverId, tuples] of Object.entries(raw)) {
    if (!Array.isArray(tuples) || tuples.length === 0) continue;
    const points: ServerDataPoint[] = [];
    for (const tuple of tuples) {
      if (!Array.isArray(tuple) || tuple.length < 5) continue;
      const [timestamp, cpu, ram, latency, rps, totalRequest = null] = tuple;
      if (!Number.isFinite(timestamp)) continue;
      points.push({
        timestamp,
        cpu: round2(cpu),
        ram: round2(ram),
        latency: round2(latency),
        rps: round2(rps),
        totalRequest: round2(totalRequest),
      });
    }
    const compacted = compactServerHistory(points, now);
    if (compacted.length > 0) {
      result[serverId] = compacted;
    }
  }

  return result;
}

function lttb(
  data: Array<[number, number]>,
  threshold: number,
): Array<[number, number]> {
  const dataLength = data.length;
  if (threshold >= dataLength || threshold <= 0) {
    return threshold <= 0 ? [] : data;
  }
  if (threshold === 1) {
    return [data[0]];
  }
  if (threshold === 2) {
    return [data[0], data[dataLength - 1]];
  }

  const sampled: Array<[number, number]> = [data[0]];
  const every = (dataLength - 2) / (threshold - 2);
  let a = 0;

  for (let i = 0; i < threshold - 2; i++) {
    let avgX = 0;
    let avgY = 0;
    let avgRangeStart = Math.floor((i + 1) * every) + 1;
    let avgRangeEnd = Math.floor((i + 2) * every) + 1;
    avgRangeStart = Math.min(avgRangeStart, dataLength - 1);
    avgRangeEnd = Math.min(avgRangeEnd, dataLength);

    const avgRangeLength = avgRangeEnd - avgRangeStart;
    if (avgRangeLength > 0) {
      for (let j = avgRangeStart; j < avgRangeEnd; j++) {
        avgX += data[j][0];
        avgY += data[j][1];
      }
      avgX /= avgRangeLength;
      avgY /= avgRangeLength;
    } else {
      avgX = data[dataLength - 1][0];
      avgY = data[dataLength - 1][1];
    }

    const rangeOffs = Math.min(Math.floor(i * every) + 1, dataLength - 2);
    const rangeTo = Math.min(
      Math.max(rangeOffs + 1, Math.floor((i + 1) * every) + 1),
      dataLength - 1,
    );

    const pointAX = data[a][0];
    const pointAY = data[a][1];

    let maxArea = -1;
    let nextA = rangeOffs;

    for (let j = rangeOffs; j < rangeTo; j++) {
      const area = Math.abs(
        (pointAX - avgX) * (data[j][1] - pointAY) -
          (pointAX - data[j][0]) * (avgY - pointAY),
      );
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }

    sampled.push(data[nextA]);
    a = nextA;
  }

  sampled.push(data[dataLength - 1]);
  return sampled;
}

type Segment =
  | { kind: "data"; points: Array<[number, number]> }
  | { kind: "null"; points: Array<[number, null]> };

/**
 * Downsampling LTTB theo tung doan lien tuc non-null, giu nguyen cac khoang
 * dut doan null (offline) va bao toan dinh spike.
 */
export function downsampleSeries(
  points: Array<[number, number | null]>,
  maxPoints = MAX_RENDER_POINTS,
): Array<[number, number | null]> {
  if (points.length <= maxPoints) return points;

  const segments: Segment[] = [];
  for (const [ts, val] of points) {
    if (val === null || !Number.isFinite(val)) {
      const last = segments[segments.length - 1];
      if (last && last.kind === "null") {
        last.points.push([ts, null]);
      } else {
        segments.push({ kind: "null", points: [[ts, null]] });
      }
    } else {
      const last = segments[segments.length - 1];
      if (last && last.kind === "data") {
        last.points.push([ts, val]);
      } else {
        segments.push({ kind: "data", points: [[ts, val]] });
      }
    }
  }

  const nullSegments = segments.filter((s) => s.kind === "null");
  const dataSegments = segments.filter((s) => s.kind === "data");

  // Giu 1 diem cho null run don, toi da 2 diem (dau/cuoi) cho null run dai
  const keepTwoPerNull =
    nullSegments.reduce((sum, s) => sum + Math.min(2, s.points.length), 0) <=
    Math.floor(maxPoints / 2);

  const keptNulls = new Map<Segment, Array<[number, null]>>();
  let usedNullPoints = 0;
  for (const seg of nullSegments) {
    const keep =
      seg.points.length >= 2 && keepTwoPerNull
        ? [seg.points[0], seg.points[seg.points.length - 1]]
        : [seg.points[0]];
    keptNulls.set(seg, keep);
    usedNullPoints += keep.length;
  }

  const dataBudget = Math.max(0, maxPoints - usedNullPoints);
  const totalDataLength = dataSegments.reduce(
    (sum, s) => sum + s.points.length,
    0,
  );

  const budgets = new Map<Segment, number>();
  if (totalDataLength > 0 && dataBudget > 0) {
    let allocated = 0;
    for (const seg of dataSegments) {
      const rawShare = Math.floor(
        (seg.points.length / totalDataLength) * dataBudget,
      );
      const minShare = Math.min(2, seg.points.length);
      const budget = Math.min(seg.points.length, Math.max(minShare, rawShare));
      budgets.set(seg, budget);
      allocated += budget;
    }

    // Can bang neu vuot qua dataBudget
    while (allocated > dataBudget) {
      let reduced = false;
      const ordered = [...dataSegments].sort(
        (a, b) => (budgets.get(b) ?? 0) - (budgets.get(a) ?? 0),
      );
      for (const seg of ordered) {
        const current = budgets.get(seg) ?? 0;
        if (current > 1 && allocated > dataBudget) {
          budgets.set(seg, current - 1);
          allocated -= 1;
          reduced = true;
        }
      }
      if (!reduced) break;
    }

    // Phan bo phan du cho cac doan chua dung het diem
    while (allocated < dataBudget) {
      let expanded = false;
      for (const seg of dataSegments) {
        const current = budgets.get(seg) ?? 0;
        if (current < seg.points.length && allocated < dataBudget) {
          budgets.set(seg, current + 1);
          allocated += 1;
          expanded = true;
        }
      }
      if (!expanded) break;
    }
  }

  const output: Array<[number, number | null]> = [];
  for (const seg of segments) {
    if (seg.kind === "null") {
      const keep = keptNulls.get(seg) ?? [];
      output.push(...keep);
    } else {
      const budget = budgets.get(seg) ?? 0;
      if (budget > 0) {
        output.push(...lttb(seg.points, budget));
      }
    }
  }

  return output.length > maxPoints ? output.slice(0, maxPoints) : output;
}
