import { describe, expect, it } from 'vitest';

import {
  computePolygonAreaKm2,
  computeVisualInteriorCenter,
  distributePointsInPolygon,
  findOverlappingNeighbors,
  geoJsonToYmapsRing,
  hasSelfIntersection,
  isPointInPolygon,
  type LatLon,
  simplifyRingDouglasPeucker,
  snapPointToTargets,
  traceSharedBorderSegment,
  ymapsRingToGeoJson,
} from './polygon-geometry.util';

// Qashqadaryo / Qarshi atrofida ~1km x 1km kvadrat poligon
const SQUARE_A: LatLon[] = [
  [38.84, 65.78],
  [38.84, 65.79],
  [38.85, 65.79],
  [38.85, 65.78],
];

// A bilan o'ng qirrada (lon = 65.79) toza tutashgan qo'shni B
const SQUARE_B_ADJACENT: LatLon[] = [
  [38.84, 65.79],
  [38.84, 65.8],
  [38.85, 65.8],
  [38.85, 65.79],
];

// A ning ichiga kirib kesishgan C
const SQUARE_C_OVERLAP: LatLon[] = [
  [38.845, 65.785],
  [38.845, 65.795],
  [38.855, 65.795],
  [38.855, 65.785],
];

describe('polygon-geometry.util', () => {
  it('converts cleanly between Yandex [lat,lon] rings and closed GeoJSON [lon,lat] polygons', () => {
    const gj = ymapsRingToGeoJson(SQUARE_A);
    expect(gj).not.toBeNull();
    expect(gj!.type).toBe('Polygon');
    expect(gj!.coordinates[0]).toHaveLength(5);
    expect(gj!.coordinates[0][0]).toEqual([65.78, 38.84]);
    expect(gj!.coordinates[0][4]).toEqual([65.78, 38.84]);

    const back = geoJsonToYmapsRing(gj);
    expect(back).toEqual(SQUARE_A);
  });

  it('computes realistic area in km² for Qarshi coordinates', () => {
    // 0.01 deg lat (~1.113 km) x 0.01 deg lon at 38.845° (~0.867 km) ≈ 0.965 km²
    const area = computePolygonAreaKm2(SQUARE_A);
    expect(area).toBeGreaterThan(0.9);
    expect(area).toBeLessThan(1.05);
  });

  it('places visual interior center strictly inside a concave L-shaped polygon', () => {
    const lShape: LatLon[] = [
      [38.84, 65.78],
      [38.84, 65.795],
      [38.843, 65.795],
      [38.843, 65.783],
      [38.855, 65.783],
      [38.855, 65.78],
    ];
    const center = computeVisualInteriorCenter(lShape);
    expect(center).not.toBeNull();
    expect(isPointInPolygon(center!, lShape)).toBe(true);
  });

  it('detects self-intersecting bowtie polygons while accepting valid polygons', () => {
    expect(hasSelfIntersection(SQUARE_A)).toBe(false);
    const bowtie: LatLon[] = [
      [38.84, 65.78],
      [38.85, 65.79],
      [38.84, 65.79],
      [38.85, 65.78],
    ];
    expect(hasSelfIntersection(bowtie)).toBe(true);
  });

  it('allows clean shared-border neighbors without false positive and catches real overlaps', () => {
    const conflictsClean = findOverlappingNeighbors(SQUARE_A, [
      { id: 'b', name: 'Qo‘shni B', ring: SQUARE_B_ADJACENT },
    ]);
    expect(conflictsClean).toEqual([]);

    const conflictsOverlap = findOverlappingNeighbors(SQUARE_A, [
      { id: 'b', name: 'Qo‘shni B', ring: SQUARE_B_ADJACENT },
      { id: 'c', name: 'Kesishgan C', ring: SQUARE_C_OVERLAP },
    ]);
    expect(conflictsOverlap).toEqual([{ id: 'c', name: 'Kesishgan C' }]);
  });

  it('snaps preferentially to neighbor vertices and falls back to orthogonal edge projection', () => {
    const targets = [{ id: 'a', name: 'Mahalla A', ring: SQUARE_A }];

    // Near vertex [38.84, 65.79] (~11m away)
    const vSnap = snapPointToTargets([38.84008, 65.79005], targets, 15);
    expect(vSnap.snapped).toBe(true);
    expect(vSnap.kind).toBe('vertex');
    expect(vSnap.point).toEqual([38.84, 65.79]);

    // Near middle of right edge (lon=65.79, lat=38.845), ~10m east
    const eSnap = snapPointToTargets([38.845, 65.7901], targets, 15);
    expect(eSnap.snapped).toBe(true);
    expect(eSnap.kind).toBe('edge');
    expect(eSnap.point[1]).toBeCloseTo(65.79, 5);
    expect(eSnap.point[0]).toBeCloseTo(38.845, 4);
  });

  it('traces intermediate vertices along the shorter shared border of a curved neighbor', () => {
    const curvedNeighbor: LatLon[] = [
      [38.84, 65.78],
      [38.843, 65.785],
      [38.846, 65.788],
      [38.85, 65.79],
      [38.85, 65.77],
      [38.84, 65.77],
    ];
    const targets = [{ id: 'n1', name: 'Egri MFY', ring: curvedNeighbor }];

    const s1 = snapPointToTargets([38.84, 65.78], targets, 15);
    const s2 = snapPointToTargets([38.85, 65.79], targets, 15);
    const traced = traceSharedBorderSegment(s1, s2, targets);

    expect(traced).toEqual([
      [38.843, 65.785],
      [38.846, 65.788],
    ]);
  });

  it('simplifies dense collinear points while keeping corner vertices', () => {
    const dense: LatLon[] = [
      [38.84, 65.78],
      [38.84, 65.785],
      [38.84, 65.79],
      [38.845, 65.79],
      [38.85, 65.79],
      [38.85, 65.78],
    ];
    const simplified = simplifyRingDouglasPeucker(dense, 5);
    expect(simplified.length).toBe(4);
  });

  it('distributes multiple application pins strictly inside a drawn polygon', () => {
    const center: LatLon = [38.845, 65.785];
    const pts = distributePointsInPolygon(6, center, SQUARE_A, 15);
    expect(pts).toHaveLength(6);
    for (const pt of pts) {
      expect(isPointInPolygon(pt, SQUARE_A)).toBe(true);
    }
    // Also works without polygon (spiderfy fallback)
    const fallbackPts = distributePointsInPolygon(5, center, null, 15);
    expect(fallbackPts).toHaveLength(5);
  });
});
