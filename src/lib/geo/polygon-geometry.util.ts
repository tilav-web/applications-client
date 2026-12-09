/** [latitude, longitude] — Yandex Maps coordinate order */
export type LatLon = [number, number];

/** RFC 7946 GeoJSON Polygon ([longitude, latitude]) */
export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface SnapTargetRing {
  id: string;
  name: string;
  ring: LatLon[];
}

export interface SnapResult {
  snapped: boolean;
  kind: 'vertex' | 'edge' | 'none';
  point: LatLon;
  targetId?: string;
  targetName?: string;
  /** Index of the snapped vertex (for 'vertex') or start vertex of the snapped edge (for 'edge') */
  edgeIndex?: number;
  distanceMeters?: number;
}

export interface OverlapConflict {
  id: string;
  name: string;
}

const METERS_PER_DEG_LAT = 111_320;
const KM_PER_DEG_LAT = 111.32;
const OVERLAP_BOUNDARY_TOLERANCE_M = 2.0;

export function roundCoord(val: number): number {
  return Math.round(val * 1_000_000) / 1_000_000;
}

function metersPerDegLon(refLat: number): number {
  return METERS_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
}

export function distanceMeters(a: LatLon, b: LatLon): number {
  const avgLat = (a[0] + b[0]) / 2;
  const dy = (b[0] - a[0]) * METERS_PER_DEG_LAT;
  const dx = (b[1] - a[1]) * metersPerDegLon(avgLat);
  return Math.hypot(dx, dy);
}

/** GeoJSON Polygon ([lon, lat]) -> Yandex open ring ([lat, lon], oxirgi takroriy nuqtasiz) */
export function geoJsonToYmapsRing(geojson?: GeoJsonPolygon | null): LatLon[] {
  if (!geojson || geojson.type !== 'Polygon' || !Array.isArray(geojson.coordinates?.[0])) {
    return [];
  }
  const raw = geojson.coordinates[0];
  const ring: LatLon[] = [];
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    ring.push([roundCoord(lat), roundCoord(lon)]);
  }
  if (ring.length >= 2) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (Math.abs(first[0] - last[0]) < 1e-7 && Math.abs(first[1] - last[1]) < 1e-7) {
      ring.pop();
    }
  }
  return ring;
}

/** Yandex open ring ([lat, lon]) -> yopiq RFC 7946 GeoJSON Polygon ([lon, lat]) */
export function ymapsRingToGeoJson(ring: LatLon[]): GeoJsonPolygon | null {
  const cleaned: [number, number][] = [];
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lat = roundCoord(pt[0]);
    const lon = roundCoord(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const prev = cleaned[cleaned.length - 1];
    if (!prev || prev[0] !== lon || prev[1] !== lat) {
      cleaned.push([lon, lat]);
    }
  }
  if (cleaned.length < 3) return null;
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    cleaned.push([first[0], first[1]]);
  }
  if (cleaned.length < 4) return null;
  return {
    type: 'Polygon',
    coordinates: [cleaned],
  };
}

export function ringBounds(ring: LatLon[]): [LatLon, LatLon] | null {
  if (ring.length === 0) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lat, lon] of ring) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  if (!Number.isFinite(minLat)) return null;
  return [
    [minLat, minLon],
    [maxLat, maxLon],
  ];
}

export function isPointInPolygon(point: LatLon, ring: LatLon[]): boolean {
  const n = ring.length;
  if (n < 3) return false;
  const [py, px] = point;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonAreaKm2(ring: LatLon[]): number {
  const n = ring.length;
  if (n < 3) return 0;
  let sumLat = 0;
  let sumLon = 0;
  for (const [lat, lon] of ring) {
    sumLat += lat;
    sumLon += lon;
  }
  const avgLat = sumLat / n;
  const avgLon = sumLon / n;
  const kmPerDegLon = KM_PER_DEG_LAT * Math.cos((avgLat * Math.PI) / 180);

  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const next = ring[(i + 1) % n];
    const x1 = (ring[i][1] - avgLon) * kmPerDegLon;
    const y1 = (ring[i][0] - avgLat) * KM_PER_DEG_LAT;
    const x2 = (next[1] - avgLon) * kmPerDegLon;
    const y2 = (next[0] - avgLat) * KM_PER_DEG_LAT;
    area2 += x1 * y2 - x2 * y1;
  }
  return Math.round((Math.abs(area2) / 2) * 1000) / 1000;
}

function projectPointToSegment(
  point: LatLon,
  a: LatLon,
  b: LatLon,
): { projected: LatLon; distMeters: number; t: number } {
  const refLat = (a[0] + b[0]) / 2;
  const mLon = metersPerDegLon(refLat);

  const ax = a[1] * mLon;
  const ay = a[0] * METERS_PER_DEG_LAT;
  const bx = b[1] * mLon;
  const by = b[0] * METERS_PER_DEG_LAT;
  const px = point[1] * mLon;
  const py = point[0] * METERS_PER_DEG_LAT;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-9) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const distMeters = Math.hypot(px - projX, py - projY);
  const projected: LatLon = [roundCoord(projY / METERS_PER_DEG_LAT), roundCoord(projX / mLon)];
  return { projected, distMeters, t };
}

export function distanceToRingMeters(point: LatLon, ring: LatLon[]): number {
  const n = ring.length;
  if (n < 2) return Infinity;
  let minD = Infinity;
  for (let i = 0; i < n; i++) {
    const { distMeters } = projectPointToSegment(point, ring[i], ring[(i + 1) % n]);
    if (distMeters < minD) minD = distMeters;
  }
  return minD;
}

/**
 * L-shakl / botiq poligonlarda ham markaz qat'iyan poligon ichida chiqishini kafolatlaydi.
 */
export function computeVisualInteriorCenter(ring: LatLon[]): LatLon | null {
  const n = ring.length;
  if (n < 3) return null;

  let sumLat = 0;
  let sumLon = 0;
  for (const [lat, lon] of ring) {
    sumLat += lat;
    sumLon += lon;
  }
  const avgLat = sumLat / n;
  const avgLon = sumLon / n;
  const kmPerDegLon = KM_PER_DEG_LAT * Math.cos((avgLat * Math.PI) / 180);

  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const next = ring[(i + 1) % n];
    const x1 = (ring[i][1] - avgLon) * kmPerDegLon;
    const y1 = (ring[i][0] - avgLat) * KM_PER_DEG_LAT;
    const x2 = (next[1] - avgLon) * kmPerDegLon;
    const y2 = (next[0] - avgLat) * KM_PER_DEG_LAT;
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  let center: LatLon = [roundCoord(avgLat), roundCoord(avgLon)];
  if (Math.abs(area2) > 1e-10) {
    center = [
      roundCoord(avgLat + cy / (3 * area2) / KM_PER_DEG_LAT),
      roundCoord(avgLon + cx / (3 * area2) / kmPerDegLon),
    ];
  }

  if (isPointInPolygon(center, ring) && distanceToRingMeters(center, ring) > 5) {
    return center;
  }

  const bounds = ringBounds(ring);
  if (!bounds) return center;
  const [[minLat, minLon], [maxLat, maxLon]] = bounds;
  let bestPoint: LatLon = center;
  let bestDist = -1;
  const steps = 12;

  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const candidate: LatLon = [
        minLat + ((maxLat - minLat) * i) / steps,
        minLon + ((maxLon - minLon) * j) / steps,
      ];
      if (!isPointInPolygon(candidate, ring)) continue;
      const d = distanceToRingMeters(candidate, ring);
      if (d > bestDist) {
        bestDist = d;
        bestPoint = [roundCoord(candidate[0]), roundCoord(candidate[1])];
      }
    }
  }

  return bestPoint;
}

function orientation(a: LatLon, b: LatLon, c: LatLon): number {
  return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
}

/** Qat'iy kesishish (faqat ichki kesishish — tutashgan uchlarni hisobga olmaydi) */
function segmentsStrictlyIntersect(a1: LatLon, a2: LatLon, b1: LatLon, b2: LatLon): boolean {
  const eps = 1e-11;
  const o1 = orientation(a1, a2, b1);
  const o2 = orientation(a1, a2, b2);
  const o3 = orientation(b1, b2, a1);
  const o4 = orientation(b1, b2, a2);

  return (
    ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
    ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
  );
}

/** O'zini-o'zi kesuvchi ("sakkizlik") poligonni aniqlash */
export function hasSelfIntersection(ring: LatLon[]): boolean {
  const n = ring.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1 = ring[i];
    const a2 = ring[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      // Birinchi va oxirgi qirra qo'shni (0-tugunda tutashadi)
      if (i === 0 && j === n - 1) continue;
      const b1 = ring[j];
      const b2 = ring[(j + 1) % n];
      if (segmentsStrictlyIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

function bboxesOverlap(a: [LatLon, LatLon], b: [LatLon, LatLon]): boolean {
  return !(a[1][0] <= b[0][0] || b[1][0] <= a[0][0] || a[1][1] <= b[0][1] || b[1][1] <= a[0][1]);
}

function ringsStrictlyOverlap(ringA: LatLon[], ringB: LatLon[]): boolean {
  if (ringA.length < 3 || ringB.length < 3) return false;
  const boxA = ringBounds(ringA);
  const boxB = ringBounds(ringB);
  if (!boxA || !boxB || !bboxesOverlap(boxA, boxB)) return false;

  // 1. Qirralar qat'iy kesishsa -> kesishish bor
  for (let i = 0; i < ringA.length; i++) {
    const a1 = ringA[i];
    const a2 = ringA[(i + 1) % ringA.length];
    for (let j = 0; j < ringB.length; j++) {
      const b1 = ringB[j];
      const b2 = ringB[(j + 1) % ringB.length];
      if (segmentsStrictlyIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }

  // 2. A ning biron tuguni yoki qirra o'rtasi B ning qat'iy ichida (> 2m) bo'lsa -> overlap
  for (let i = 0; i < ringA.length; i++) {
    const v = ringA[i];
    if (
      isPointInPolygon(v, ringB) &&
      distanceToRingMeters(v, ringB) > OVERLAP_BOUNDARY_TOLERANCE_M
    ) {
      return true;
    }
    const next = ringA[(i + 1) % ringA.length];
    const mid: LatLon = [(v[0] + next[0]) / 2, (v[1] + next[1]) / 2];
    if (
      isPointInPolygon(mid, ringB) &&
      distanceToRingMeters(mid, ringB) > OVERLAP_BOUNDARY_TOLERANCE_M
    ) {
      return true;
    }
  }

  // 3. B ning biron tuguni yoki qirra o'rtasi A ning qat'iy ichida (> 2m) bo'lsa -> overlap
  for (let j = 0; j < ringB.length; j++) {
    const v = ringB[j];
    if (
      isPointInPolygon(v, ringA) &&
      distanceToRingMeters(v, ringA) > OVERLAP_BOUNDARY_TOLERANCE_M
    ) {
      return true;
    }
    const next = ringB[(j + 1) % ringB.length];
    const mid: LatLon = [(v[0] + next[0]) / 2, (v[1] + next[1]) / 2];
    if (
      isPointInPolygon(mid, ringA) &&
      distanceToRingMeters(mid, ringA) > OVERLAP_BOUNDARY_TOLERANCE_M
    ) {
      return true;
    }
  }

  // 4. Markazlari bir-birining ichida bo'lsa (to'liq ustma-ust tushgan poligonlar)
  const centerA = computeVisualInteriorCenter(ringA);
  if (
    centerA &&
    isPointInPolygon(centerA, ringB) &&
    distanceToRingMeters(centerA, ringB) > OVERLAP_BOUNDARY_TOLERANCE_M
  ) {
    return true;
  }

  return false;
}

/**
 * Qo'shni mahallalar bilan kesishishni aniqlaydi.
 * Chegarasi magnit bilan toza tutashgan (faqat umumiy qirra/tugun) qo'shnilar XATO BERMAYDI.
 */
export function findOverlappingNeighbors(
  ring: LatLon[],
  neighbors: SnapTargetRing[],
): OverlapConflict[] {
  if (ring.length < 3) return [];
  const conflicts: OverlapConflict[] = [];
  for (const neighbor of neighbors) {
    if (ringsStrictlyOverlap(ring, neighbor.ring)) {
      conflicts.push({ id: neighbor.id, name: neighbor.name });
    }
  }
  return conflicts;
}

/**
 * Magnit tutashtirish (Vertex Snap ustuvor, keyin Edge Snap).
 * Zoom darajasiga mos piksel masofasi metrga o'tkaziladi.
 */
export function snapPointToTargets(
  point: LatLon,
  targets: SnapTargetRing[],
  zoom = 14,
): SnapResult {
  const metersPerPx = (156_543.03392 * Math.cos((point[0] * Math.PI) / 180)) / Math.pow(2, zoom);
  const vertexThresholdM = Math.max(8, Math.min(260, 18 * metersPerPx));
  const edgeThresholdM = Math.max(5, Math.min(180, 12 * metersPerPx));

  let bestVertex: SnapResult | null = null;
  let bestVertexDist = vertexThresholdM;

  for (const target of targets) {
    for (let i = 0; i < target.ring.length; i++) {
      const d = distanceMeters(point, target.ring[i]);
      if (d <= bestVertexDist) {
        bestVertexDist = d;
        bestVertex = {
          snapped: true,
          kind: 'vertex',
          point: [roundCoord(target.ring[i][0]), roundCoord(target.ring[i][1])],
          targetId: target.id,
          targetName: target.name,
          edgeIndex: i,
          distanceMeters: d,
        };
      }
    }
  }

  if (bestVertex) {
    return bestVertex;
  }

  let bestEdge: SnapResult | null = null;
  let bestEdgeDist = edgeThresholdM;

  for (const target of targets) {
    const n = target.ring.length;
    if (n < 2) continue;
    for (let i = 0; i < n; i++) {
      const { projected, distMeters } = projectPointToSegment(
        point,
        target.ring[i],
        target.ring[(i + 1) % n],
      );
      if (distMeters <= bestEdgeDist) {
        bestEdgeDist = distMeters;
        bestEdge = {
          snapped: true,
          kind: 'edge',
          point: projected,
          targetId: target.id,
          targetName: target.name,
          edgeIndex: i,
          distanceMeters: distMeters,
        };
      }
    }
  }

  if (bestEdge) {
    return bestEdge;
  }

  return {
    snapped: false,
    kind: 'none',
    point: [roundCoord(point[0]), roundCoord(point[1])],
  };
}

/**
 * Ikki ketma-ket tugun bitta qo'shni chegara ustiga yopishganda,
 * qisqaroq yo'l bo'ylab oraliq tugunlarni nusxalab beradi (Shared-Border Auto-Trace).
 */
export function traceSharedBorderSegment(
  fromSnap: SnapResult,
  toSnap: SnapResult,
  targets: SnapTargetRing[],
): LatLon[] {
  if (
    !fromSnap.snapped ||
    !toSnap.snapped ||
    !fromSnap.targetId ||
    fromSnap.targetId !== toSnap.targetId ||
    fromSnap.edgeIndex === undefined ||
    toSnap.edgeIndex === undefined
  ) {
    return [];
  }

  const target = targets.find((t) => t.id === fromSnap.targetId);
  if (!target || target.ring.length < 3) return [];

  const ring = target.ring;
  const n = ring.length;
  const startIdx = fromSnap.edgeIndex;
  const endIdx = toSnap.edgeIndex;
  if (startIdx === endIdx) return [];

  // Soat strelkasi bo'yicha oraliq tugunlar
  const cw: LatLon[] = [];
  let cwLen = 0;
  let prevPt = fromSnap.point;
  let idx = (startIdx + 1) % n;
  while (idx !== endIdx) {
    cw.push(ring[idx]);
    cwLen += distanceMeters(prevPt, ring[idx]);
    prevPt = ring[idx];
    idx = (idx + 1) % n;
  }
  if (toSnap.kind === 'edge') {
    cw.push(ring[endIdx]);
    cwLen += distanceMeters(prevPt, ring[endIdx]);
    prevPt = ring[endIdx];
  }
  cwLen += distanceMeters(prevPt, toSnap.point);

  // Soat strelkasiga qarshi oraliq tugunlar
  const ccw: LatLon[] = [];
  let ccwLen = 0;
  prevPt = fromSnap.point;
  if (fromSnap.kind === 'edge') {
    ccw.push(ring[startIdx]);
    ccwLen += distanceMeters(prevPt, ring[startIdx]);
    prevPt = ring[startIdx];
  }
  idx = (startIdx - 1 + n) % n;
  while (idx !== endIdx) {
    ccw.push(ring[idx]);
    ccwLen += distanceMeters(prevPt, ring[idx]);
    prevPt = ring[idx];
    idx = (idx - 1 + n) % n;
  }
  ccwLen += distanceMeters(prevPt, toSnap.point);

  const chosen = cwLen <= ccwLen ? cw : ccw;
  // Boshi/oxiri bilan bir xil bo'lib qolgan takroriy nuqtalarni filtrlaymiz
  return chosen.filter(
    (pt) => distanceMeters(pt, fromSnap.point) > 1.5 && distanceMeters(pt, toSnap.point) > 1.5,
  );
}

/** Douglas-Peucker algoritmi bilan ortiqcha zich tugunlarni soddalashtirish */
export function simplifyRingDouglasPeucker(ring: LatLon[], toleranceMeters = 5): LatLon[] {
  if (ring.length <= 4) return ring;

  const simplifyOpen = (pts: LatLon[]): LatLon[] => {
    if (pts.length <= 2) return pts;
    let maxDist = 0;
    let maxIdx = 0;
    const first = pts[0];
    const last = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) {
      const { distMeters } = projectPointToSegment(pts[i], first, last);
      if (distMeters > maxDist) {
        maxDist = distMeters;
        maxIdx = i;
      }
    }
    if (maxDist > toleranceMeters) {
      const left = simplifyOpen(pts.slice(0, maxIdx + 1));
      const right = simplifyOpen(pts.slice(maxIdx));
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };

  const closed: LatLon[] = [...ring, ring[0]];
  const simplified = simplifyOpen(closed);
  simplified.pop();
  return simplified.length >= 3 ? simplified : ring;
}

/**
 * Dashboard xaritasida 1 tadan ko'p arizali mahalla ustiga bosilganda,
 * N ta ariza pinini mahalla poligoni ichida (yoki poligonsiz spiderfy aylanada)
 * bir-biriga tegmaydigan qilib chiroyli taqsimlaydi.
 */
export function distributePointsInPolygon(
  count: number,
  center: LatLon,
  ring?: LatLon[] | null,
  zoom = 14,
): LatLon[] {
  if (count <= 0) return [];
  if (count === 1) return [center];

  // 1. Agar mahallaning chizilgan poligoni bo'lsa, nuqtalarni poligon ichida taqsimlaymiz
  if (ring && ring.length >= 3) {
    const bounds = ringBounds(ring);
    if (bounds) {
      const [[minLat, minLon], [maxLat, maxLon]] = bounds;
      const gridSteps = Math.max(8, Math.min(18, Math.ceil(Math.sqrt(count) * 3.5)));
      const interiorCandidates: Array<{ pt: LatLon; edgeDist: number }> = [];

      for (let i = 1; i < gridSteps; i++) {
        for (let j = 1; j < gridSteps; j++) {
          const pt: LatLon = [
            minLat + ((maxLat - minLat) * i) / gridSteps,
            minLon + ((maxLon - minLon) * j) / gridSteps,
          ];
          if (isPointInPolygon(pt, ring)) {
            interiorCandidates.push({ pt, edgeDist: distanceToRingMeters(pt, ring) });
          }
        }
      }

      if (interiorCandidates.length >= count) {
        // Chegaradan biroz ichkarida turuvchi nuqtalarga ustuvorlik + greedy eng uzoq masofali tanlov
        interiorCandidates.sort((a, b) => b.edgeDist - a.edgeDist);
        const selected: LatLon[] = [interiorCandidates[0].pt];
        const remaining = interiorCandidates.slice(1);

        while (selected.length < count && remaining.length > 0) {
          let bestIdx = 0;
          let bestScore = -1;
          for (let i = 0; i < remaining.length; i++) {
            const cand = remaining[i];
            let minToSelected = Infinity;
            for (const s of selected) {
              const d = distanceMeters(cand.pt, s);
              if (d < minToSelected) minToSelected = d;
            }
            // Chegaraga juda yopishib qolmaslik uchun edgeDist bilan muvozanat
            const score = minToSelected * 0.85 + Math.min(cand.edgeDist, minToSelected) * 0.15;
            if (score > bestScore) {
              bestScore = score;
              bestIdx = i;
            }
          }
          selected.push(remaining[bestIdx].pt);
          remaining.splice(bestIdx, 1);
        }

        if (selected.length === count) {
          return selected.map(([lat, lon]) => [roundCoord(lat), roundCoord(lon)]);
        }
      }
    }
  }

  // 2. Fallback (poligon hali chizilmagan yoki juda kichik): markaz atrofida chiroyli spiderfy aylana
  const metersPerPx = (156_543.03392 * Math.cos((center[0] * Math.PI) / 180)) / Math.pow(2, zoom);
  const mLon = metersPerDegLon(center[0]);
  const result: LatLon[] = [];

  const innerMax = Math.min(count, 8);
  const innerRadiusM = Math.max(45, 52 * metersPerPx);
  for (let i = 0; i < innerMax; i++) {
    const angle = (2 * Math.PI * i) / innerMax - Math.PI / 2;
    result.push([
      roundCoord(center[0] + (Math.sin(angle) * innerRadiusM) / METERS_PER_DEG_LAT),
      roundCoord(center[1] + (Math.cos(angle) * innerRadiusM) / mLon),
    ]);
  }

  const outerCount = count - innerMax;
  if (outerCount > 0) {
    const outerRadiusM = innerRadiusM * 1.85;
    for (let i = 0; i < outerCount; i++) {
      const angle = (2 * Math.PI * i) / outerCount - Math.PI / 2 + Math.PI / outerCount;
      result.push([
        roundCoord(center[0] + (Math.sin(angle) * outerRadiusM) / METERS_PER_DEG_LAT),
        roundCoord(center[1] + (Math.cos(angle) * outerRadiusM) / mLon),
      ]);
    }
  }

  return result;
}
