import type { EmaPoint, GpsPoint } from '../types/agritrace';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance in meters between two lat/lng coordinates. */
export function haversineDistanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function headingDeltaDeg(a?: number | null, b?: number | null): number {
  if (a == null || b == null) return 0;
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Adaptive Exponential Moving Average (EMA) with optional Sensor Fusion:
 * - Adapts smoothing factor alpha based on GPS accuracy, step jump, and speed.
 * - Uses compass heading delta to detect sharp corner turns (raises alpha to preserve corners).
 * - Uses accelerometer motion state to dampen drift when stationary.
 * - Flags outlier spikes for inspection instead of silently warping the polygon.
 */
export function applyAdaptiveEma(
  rawPoints: GpsPoint[],
  sensitivity: 'balanced' | 'high_smooth' | 'raw_strict' = 'balanced'
): EmaPoint[] {
  if (rawPoints.length === 0) return [];

  const baseAlpha =
    sensitivity === 'high_smooth' ? 0.25 : sensitivity === 'raw_strict' ? 0.65 : 0.4;

  const result: EmaPoint[] = [];

  for (let i = 0; i < rawPoints.length; i++) {
    const p = rawPoints[i];
    if (i === 0) {
      result.push({
        ...p,
        rawLat: p.lat,
        rawLng: p.lng,
        alpha: 1,
        isOutlier: false,
        distanceFromPrevM: 0,
      });
      continue;
    }

    const prev = result[i - 1];
    const distM = haversineDistanceM(prev.lat, prev.lng, p.lat, p.lng);
    const dtSec = Math.max((p.timestamp - prev.timestamp) / 1000, 0.5);
    const impliedSpeed = distM / dtSec;

    const isOutlier =
      (impliedSpeed > 22 && distM > 20) ||
      (p.accuracy > 45 && distM > 30);

    const accFactor = Math.min(1, Math.max(0.15, 8 / Math.max(p.accuracy, 4)));
    let alpha = baseAlpha * accFactor;

    // Compass turn detection: sharp turn (> 35 deg) -> raise alpha so corner isn't cut
    const turnDeg = headingDeltaDeg(prev.headingDeg, p.headingDeg);
    if (turnDeg > 35 && !isOutlier) {
      alpha = Math.min(0.85, alpha * 1.65);
    }

    // Accelerometer stationary damping: if user is standing still, hold position steady
    if (p.isMoving === false && distM < 8) {
      alpha = Math.min(alpha, 0.12);
    }

    if (isOutlier) {
      alpha = 0.08;
    }

    const smoothedLat = alpha * p.lat + (1 - alpha) * prev.lat;
    const smoothedLng = alpha * p.lng + (1 - alpha) * prev.lng;

    result.push({
      lat: smoothedLat,
      lng: smoothedLng,
      rawLat: p.lat,
      rawLng: p.lng,
      accuracy: p.accuracy,
      timestamp: p.timestamp,
      speed: p.speed,
      headingDeg: p.headingDeg,
      isMoving: p.isMoving,
      alpha: Number(alpha.toFixed(3)),
      isOutlier,
      distanceFromPrevM: Number(distM.toFixed(2)),
    });
  }

  return result;
}

/**
 * Inverse-variance weighted averaging (weight = 1 / accuracy^2) for Stop-and-Go Corner Averaging.
 */
export function averageGpsPoints(points: GpsPoint[]): GpsPoint | null {
  if (points.length === 0) return null;
  let sumW = 0;
  let sumLat = 0;
  let sumLng = 0;
  let sumAcc = 0;

  for (const p of points) {
    const acc = Math.max(p.accuracy, 1.5);
    const w = 1 / (acc * acc);
    sumW += w;
    sumLat += p.lat * w;
    sumLng += p.lng * w;
    sumAcc += acc;
  }

  const last = points[points.length - 1];
  return {
    lat: sumLat / sumW,
    lng: sumLng / sumW,
    accuracy: Number((sumAcc / points.length).toFixed(1)),
    timestamp: Date.now(),
    headingDeg: last.headingDeg,
    isMoving: false,
  };
}

/**
 * Computes polygon area in Hectares (Ha) using local equirectangular projection
 * around the polygon centroid + Shoelace formula.
 */
export function computePolygonAreaHa(coords: [number, number][]): number {
  if (coords.length < 3) return 0;

  const avgLat = coords.reduce((sum, c) => sum + c[0], 0) / coords.length;
  const cosLat = Math.cos(toRad(avgLat));

  const meters = coords.map(([lat, lng]) => {
    const x = toRad(lng) * EARTH_RADIUS_M * cosLat;
    const y = toRad(lat) * EARTH_RADIUS_M;
    return [x, y] as [number, number];
  });

  let areaM2 = 0;
  for (let i = 0; i < meters.length; i++) {
    const [x1, y1] = meters[i];
    const [x2, y2] = meters[(i + 1) % meters.length];
    areaM2 += x1 * y2 - x2 * y1;
  }

  return Math.abs(areaM2 / 2) / 10000;
}

/** Computes closed polygon perimeter in meters. */
export function computePerimeterM(coords: [number, number][]): number {
  if (coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length; i++) {
    const [lat1, lng1] = coords[i];
    const [lat2, lng2] = coords[(i + 1) % coords.length];
    if (coords.length === 2 && i === 1) break;
    total += haversineDistanceM(lat1, lng1, lat2, lng2);
  }
  return total;
}

/** Filters consecutive points that are closer than minDistanceM for cleaner vertices. */
export function simplifyVertices(
  points: { lat: number; lng: number }[],
  minDistanceM = 2
): [number, number][] {
  if (points.length === 0) return [];
  const vertices: [number, number][] = [[points[0].lat, points[0].lng]];
  for (let i = 1; i < points.length; i++) {
    const last = vertices[vertices.length - 1];
    const d = haversineDistanceM(last[0], last[1], points[i].lat, points[i].lng);
    if (d >= minDistanceM) {
      vertices.push([points[i].lat, points[i].lng]);
    }
  }
  return vertices;
}

function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number]
): boolean {
  const ccw = (p1: [number, number], p2: [number, number], p3: [number, number]) =>
    (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

/** Checks if any non-adjacent polygon edges cross each other. */
export function hasPolygonSelfIntersection(coords: [number, number][]): boolean {
  const n = coords.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = coords[i];
    const b = coords[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = coords[j];
      const d = coords[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}
