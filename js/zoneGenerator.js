import { flattenCurvePoints } from './renderer.js?v=26';

export const AUTO_BUILDING_ZONE_TYPES = new Set([
  'zone_apartment',
  'zone_housing',
  'zone_commercial'
]);

const ROAD_HALF_WIDTHS = {
  road_expressway: 7.5,
  road_expressway_oneway: 4.5,
  road_national: 6,
  road_local: 4.8,
  road_major: 3.6
};

const DENSITY_PROFILES = {
  sparse: {
    roadMul: 1.24,
    gapMul: 1.6,
    roadPadMul: 1.2,
    edgeMul: 1.2,
    skipProb: 0.24,
    capMul: 0.6
  },
  normal: {
    roadMul: 1.0,
    gapMul: 0.95,
    roadPadMul: 0.85,
    edgeMul: 0.85,
    skipProb: 0.08,
    capMul: 1.0
  },
  dense: {
    roadMul: 0.98,
    gapMul: 0.26,
    roadPadMul: 0.42,
    edgeMul: 0.45,
    skipProb: 0.02,
    capMul: 3.5
  },
  overdense: {
    roadMul: 0.96,
    gapMul: 0.12,
    roadPadMul: 0.22,
    edgeMul: 0.25,
    skipProb: 0,
    capMul: 6.5
  }
};

function createRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  if (s === 0) s = 123456789;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function minDistToPolygonEdges(x, y, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
    if (d < best) best = d;
  }
  return best;
}

function getPolyArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function getPolyBBox(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
}

function getPolygonDominantAngle(poly) {
  let bestLen = 0;
  let bestAng = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(dy, dx);
    }
  }
  return bestAng;
}

function getOBBCorners(cx, cy, w, h, rotDeg) {
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const hw = w * 0.5;
  const hh = h * 0.5;
  return [
    { x: cx + (-hw * c - -hh * s), y: cy + (-hw * s + -hh * c) },
    { x: cx + (hw * c - -hh * s), y: cy + (hw * s + -hh * c) },
    { x: cx + (hw * c - hh * s), y: cy + (hw * s + hh * c) },
    { x: cx + (-hw * c - hh * s), y: cy + (-hw * s + hh * c) }
  ];
}

function obbsOverlap(a, b, gap = 2) {
  const rA = Math.hypot(a.w, a.h) * 0.5 + gap;
  const rB = Math.hypot(b.w, b.h) * 0.5;
  if (Math.hypot(a.x - b.x, a.y - b.y) > rA + rB) return false;

  const cornersA = getOBBCorners(a.x, a.y, a.w + gap * 2, a.h + gap * 2, a.rot);
  const cornersB = getOBBCorners(b.x, b.y, b.w, b.h, b.rot);
  const polys = [cornersA, cornersB];
  for (const poly of polys) {
    for (let i = 0; i < 2; i++) {
      const p1 = poly[i];
      const p2 = poly[i + 1];
      const ax = -(p2.y - p1.y);
      const ay = p2.x - p1.x;
      let minA = Infinity, maxA = -Infinity;
      for (const p of cornersA) {
        const proj = ax * p.x + ay * p.y;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }
      let minB = Infinity, maxB = -Infinity;
      for (const p of cornersB) {
        const proj = ax * p.x + ay * p.y;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}

function buildingFitsInPolygon(cx, cy, w, h, rotDeg, poly, edgeMargin = 2) {
  if (!pointInPolygon(cx, cy, poly)) return false;
  if (minDistToPolygonEdges(cx, cy, poly) < edgeMargin) return false;
  const corners = getOBBCorners(cx, cy, w, h, rotDeg);
  for (const pt of corners) {
    if (!pointInPolygon(pt.x, pt.y, poly)) return false;
    if (minDistToPolygonEdges(pt.x, pt.y, poly) < edgeMargin * 0.45) return false;
  }
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    if (!pointInPolygon((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, poly)) return false;
  }
  return true;
}

function clipLineToPolygon(ax, ay, bx, by, poly, minLen = 18) {
  const dx = bx - ax;
  const dy = by - ay;
  const totalLen = Math.hypot(dx, dy);
  if (totalLen < 1e-4) return [];

  const ts = [0, 1];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const sx = p2.x - p1.x;
    const sy = p2.y - p1.y;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-7) continue;
    const qpx = p1.x - ax;
    const qpy = p1.y - ay;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      ts.push(t);
    }
  }
  ts.sort((a, b) => a - b);

  const uniq = [];
  for (const t of ts) {
    if (uniq.length === 0 || Math.abs(t - uniq[uniq.length - 1]) > 1e-4) {
      uniq.push(t);
    }
  }

  const out = [];
  for (let i = 0; i < uniq.length - 1; i++) {
    const t0 = uniq[i];
    const t1 = uniq[i + 1];
    const segLen = (t1 - t0) * totalLen;
    if (segLen < minLen) continue;
    const tm = (t0 + t1) * 0.5;
    const mx = ax + dx * tm;
    const my = ay + dy * tm;
    if (!pointInPolygon(mx, my, poly)) continue;
    out.push([
      { x: Math.round(ax + dx * t0), y: Math.round(ay + dy * t0) },
      { x: Math.round(ax + dx * t1), y: Math.round(ay + dy * t1) }
    ]);
  }
  return out;
}

function collectNearbyRoads(bbox, features, maxPad, excludeZoneId = null) {
  const segs = [];
  for (const f of features) {
    if (f.kind !== 'line' || !f.type?.startsWith('road_') || !f.points || f.points.length < 2) continue;
    if (f.props?.tunnel) continue;
    if (excludeZoneId && f.props?.zoneId === excludeZoneId) continue;
    const dense = flattenCurvePoints(f.points, f.props?.smooth !== false, 12);
    const halfW = ROAD_HALF_WIDTHS[f.type] || 4;
    for (let i = 0; i < dense.length - 1; i++) {
      const a = dense[i];
      const b = dense[i + 1];
      const minX = Math.min(a.x, b.x) - maxPad;
      const maxX = Math.max(a.x, b.x) + maxPad;
      const minY = Math.min(a.y, b.y) - maxPad;
      const maxY = Math.max(a.y, b.y) + maxPad;
      if (maxX < bbox.minX || minX > bbox.maxX || maxY < bbox.minY || minY > bbox.maxY) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 2) continue;
      segs.push({
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        len,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        halfW,
        isMajor: f.type === 'road_major' || f.type === 'road_local' || f.type === 'road_national'
      });
    }
  }
  return segs;
}

function collidesWithRoads(cx, cy, w, h, rotDeg, roadSegs, pad = 2) {
  if (!roadSegs.length) return false;
  const corners = getOBBCorners(cx, cy, w, h, rotDeg);
  const pts = [{ x: cx, y: cy }, ...corners];
  for (const seg of roadSegs) {
    const limit = seg.halfW + pad;
    for (const pt of pts) {
      if (distToSegment(pt.x, pt.y, seg.ax, seg.ay, seg.bx, seg.by) < limit) {
        return true;
      }
    }
  }
  return false;
}

function findNearestRoadAngle(x, y, roadSegs, fallbackAng) {
  let bestD = Infinity;
  let bestAng = fallbackAng;
  for (const seg of roadSegs) {
    const d = distToSegment(x, y, seg.ax, seg.ay, seg.bx, seg.by);
    if (d < bestD) {
      bestD = d;
      bestAng = seg.angle;
    }
  }
  return { angle: bestAng, dist: bestD };
}

function normDeg(deg) {
  let d = Math.round(deg) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function shuffleInPlace(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateInternalZoneRoads(zone, poly, bbox, baseAngle, pxPerM, userScale, roadMul, rand, createId) {
  const roads = [];
  const unitScale = pxPerM * userScale;
  const diag = Math.hypot(bbox.w, bbox.h);
  const minRoadLen = Math.max(24, 36 * unitScale);

  if (zone.type === 'zone_apartment') {
    const spineAng = baseAngle + (rand() - 0.5) * 0.35;
    const tx = Math.cos(spineAng);
    const ty = Math.sin(spineAng);
    const nx = -ty;
    const ny = tx;

    const spineSegs = clipLineToPolygon(
      bbox.cx - tx * diag * 0.6,
      bbox.cy - ty * diag * 0.6,
      bbox.cx + tx * diag * 0.6,
      bbox.cy + ty * diag * 0.6,
      poly,
      minRoadLen
    );

    if (spineSegs.length > 0) {
      const [p0, p1] = spineSegs[0];
      const inset = 0.08;
      const sx = p0.x + (p1.x - p0.x) * inset;
      const sy = p0.y + (p1.y - p0.y) * inset;
      const ex = p0.x + (p1.x - p0.x) * (1 - inset);
      const ey = p0.y + (p1.y - p0.y) * (1 - inset);
      const segLen = Math.hypot(ex - sx, ey - sy);
      const curveOff = (rand() < 0.5 ? 1 : -1) * Math.min(segLen * 0.18, Math.max(12, 32 * unitScale));
      const pts = [
        { x: Math.round(sx), y: Math.round(sy) },
        {
          x: Math.round(sx + (ex - sx) * 0.33 + nx * curveOff),
          y: Math.round(sy + (ey - sy) * 0.33 + ny * curveOff)
        },
        {
          x: Math.round(sx + (ex - sx) * 0.67 - nx * curveOff * 0.6),
          y: Math.round(sy + (ey - sy) * 0.67 - ny * curveOff * 0.6)
        },
        { x: Math.round(ex), y: Math.round(ey) }
      ];
      roads.push({
        id: createId(),
        kind: 'line',
        type: 'road_major',
        points: pts,
        props: { smooth: true, zLevel: 0, zoneId: zone.id, autoGeneratedRoad: true }
      });

      if (diag > Math.max(90, 180 * unitScale)) {
        const crossAng = spineAng + Math.PI / 2 + (rand() - 0.5) * 0.25;
        const cx = Math.cos(crossAng);
        const cy = Math.sin(crossAng);
        const shift = (rand() - 0.5) * segLen * 0.24;
        const ox = (sx + ex) * 0.5 + tx * shift;
        const oy = (sy + ey) * 0.5 + ty * shift;
        const crossSegs = clipLineToPolygon(
          ox - cx * diag * 0.55,
          oy - cy * diag * 0.55,
          ox + cx * diag * 0.55,
          oy + cy * diag * 0.55,
          poly,
          minRoadLen
        );
        for (const [ca, cb] of crossSegs) {
          const csx = ca.x + (cb.x - ca.x) * 0.08;
          const csy = ca.y + (cb.y - ca.y) * 0.08;
          const cex = ca.x + (cb.x - ca.x) * 0.92;
          const cey = ca.y + (cb.y - ca.y) * 0.92;
          const midX = (csx + cex) * 0.5 + (-cy) * curveOff * 0.45;
          const midY = (csy + cey) * 0.5 + cx * curveOff * 0.45;
          roads.push({
            id: createId(),
            kind: 'line',
            type: 'road_major',
            points: [
              { x: Math.round(csx), y: Math.round(csy) },
              { x: Math.round(midX), y: Math.round(midY) },
              { x: Math.round(cex), y: Math.round(cey) }
            ],
            props: { smooth: true, zLevel: 0, zoneId: zone.id, autoGeneratedRoad: true }
          });
        }
      }
    }
    return roads;
  }

  // Keep road block widths comfortable so dense/overdense packs buildings INSIDE blocks rather than shrinking blocks
  const isHousing = zone.type === 'zone_housing';
  const gridAng = baseAngle + (rand() - 0.5) * 0.08;
  const tx = Math.cos(gridAng);
  const ty = Math.sin(gridAng);
  const nx = -ty;
  const ny = tx;

  const spacingU = (isHousing ? Math.max(30, (60 + rand() * 18) * unitScale) : Math.max(42, (82 + rand() * 22) * unitScale)) * roadMul;
  const spacingV = (isHousing ? Math.max(26, (48 + rand() * 14) * unitScale) : Math.max(38, (74 + rand() * 20) * unitScale)) * roadMul;

  const halfDiag = diag * 0.56;
  const maxLinesPerAxis = 16;
  const effSpacingU = Math.max(spacingU, (halfDiag * 2) / maxLinesPerAxis);
  const effSpacingV = Math.max(spacingV, (halfDiag * 2) / maxLinesPerAxis);
  const phaseU = (rand() - 0.5) * effSpacingU * 0.35;
  const phaseV = (rand() - 0.5) * effSpacingV * 0.35;

  let countV = 0;
  for (let v = -halfDiag + effSpacingV * 0.5 + phaseV; v <= halfDiag - effSpacingV * 0.35; v += effSpacingV) {
    if (countV >= maxLinesPerAxis) break;
    const ox = bbox.cx + nx * v;
    const oy = bbox.cy + ny * v;
    const segs = clipLineToPolygon(ox - tx * halfDiag, oy - ty * halfDiag, ox + tx * halfDiag, oy + ty * halfDiag, poly, minRoadLen);
    if (segs.length > 0) {
      for (const pts of segs) {
        roads.push({
          id: createId(),
          kind: 'line',
          type: 'road_major',
          points: pts,
          props: { smooth: false, zLevel: 0, zoneId: zone.id, autoGeneratedRoad: true }
        });
      }
      countV++;
    }
  }

  let countU = 0;
  for (let u = -halfDiag + effSpacingU * 0.5 + phaseU; u <= halfDiag - effSpacingU * 0.35; u += effSpacingU) {
    if (countU >= maxLinesPerAxis) break;
    const ox = bbox.cx + tx * u;
    const oy = bbox.cy + ty * u;
    const segs = clipLineToPolygon(ox - nx * halfDiag, oy - ny * halfDiag, ox + nx * halfDiag, oy + ny * halfDiag, poly, minRoadLen);
    if (segs.length > 0) {
      for (const pts of segs) {
        roads.push({
          id: createId(),
          kind: 'line',
          type: 'road_major',
          points: pts,
          props: { smooth: false, zLevel: 0, zoneId: zone.id, autoGeneratedRoad: true }
        });
      }
      countU++;
    }
  }

  return roads;
}

/**
 * Generate optional internal roads + scale-aware procedural buildings inside a zone polygon.
 */
export function generateZoneContent(zone, terrain, allFeatures, createId) {
  const poly = zone?.points;
  if (!poly || poly.length < 3 || !AUTO_BUILDING_ZONE_TYPES.has(zone.type)) {
    return { roads: [], buildings: [] };
  }

  const pxPerKm = Math.max(20, Number(terrain?.pxPerKm) || 200);
  const pxPerM = pxPerKm / 1000;
  const userScale = Math.max(0.5, Math.min(2.4, Number(zone.props?.buildingScale) || 1));
  const densityMode = zone.props?.density || 'normal';
  const prof = DENSITY_PROFILES[densityMode] || DENSITY_PROFILES.normal;

  const seed = Number(zone.props?.genSeed) || Math.floor(Math.random() * 1e9);
  const rand = createRng(seed);
  const bbox = getPolyBBox(poly);
  const polyDominantAng = getPolygonDominantAngle(poly);
  const roadSearchPad = Math.max(80, 180 * pxPerM);
  const existingRoadSegs = collectNearbyRoads(bbox, allFeatures || [], roadSearchPad, zone.id);
  const centerRoad = findNearestRoadAngle(bbox.cx, bbox.cy, existingRoadSegs, polyDominantAng);
  const baseAngle = centerRoad.dist < roadSearchPad ? centerRoad.angle : polyDominantAng;

  const generatedRoads = zone.props?.autoRoads
    ? generateInternalZoneRoads(zone, poly, bbox, baseAngle, pxPerM, userScale, prof.roadMul, rand, createId)
    : [];

  const roadSegs =
    generatedRoads.length > 0
      ? [...existingRoadSegs, ...collectNearbyRoads(bbox, generatedRoads, roadSearchPad)]
      : existingRoadSegs;

  const placed = [];
  const baseCap = zone.type === 'zone_housing' ? 950 : zone.type === 'zone_commercial' ? 850 : 350;
  const maxBuildings = Math.round(baseCap * prof.capMul);
  const pass1Cap = Math.floor(maxBuildings * 0.5);

  // Adaptive footprint fit factor for gigantic polygons so all blocks fill edge-to-edge without mid-zone cap cutoff
  const polyArea = getPolyArea(poly);
  const rawUnitScale = pxPerM * userScale;
  const targetFill = densityMode === 'overdense' ? 0.9 : densityMode === 'dense' ? 0.74 : densityMode === 'normal' ? 0.45 : 0.28;
  const buildableFrac = roadSegs.length > 0 ? 0.68 : 0.92;
  let fitMul = 1.0;
  if (zone.type === 'zone_housing' || zone.type === 'zone_commercial') {
    const nomW = zone.type === 'zone_housing' ? Math.max(3.4, 12.5 * rawUnitScale) : Math.max(4.2, 18 * rawUnitScale);
    const nomH = zone.type === 'zone_housing' ? Math.max(2.6, 8.8 * rawUnitScale) : Math.max(3.4, 14 * rawUnitScale);
    const nomGap = zone.type === 'zone_housing' ? Math.max(0.55, 3.6 * rawUnitScale * prof.gapMul) : Math.max(0.55, 5.6 * rawUnitScale * prof.gapMul);
    const estNeed = (polyArea * buildableFrac * targetFill) / ((nomW + nomGap) * (nomH + nomGap));
    if (estNeed > maxBuildings * 0.85) {
      fitMul = Math.min(3.5, Math.sqrt(estNeed / (maxBuildings * 0.85)));
    }
  }

  // Fast O(1) spatial hash grid for OBB collision queries
  const hashCell = 24;
  const buckets = new Map();
  const insertBucket = (item) => {
    const r = Math.hypot(item.w, item.h) * 0.5 + 8;
    const minGx = Math.floor((item.x - r) / hashCell);
    const maxGx = Math.floor((item.x + r) / hashCell);
    const minGy = Math.floor((item.y - r) / hashCell);
    const maxGy = Math.floor((item.y + r) / hashCell);
    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const key = `${gx},${gy}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      }
    }
  };

  const existingObstacles = (allFeatures || [])
    .filter((f) => f.kind === 'building' && f.props?.zoneId !== zone.id)
    .filter((f) => f.x >= bbox.minX - 60 && f.x <= bbox.maxX + 60 && f.y >= bbox.minY - 60 && f.y <= bbox.maxY + 60)
    .map((f) => ({ x: f.x, y: f.y, w: f.w || 24, h: f.h || 14, rot: Number(f.props?.rotation) || 0 }));
  for (const ex of existingObstacles) insertBucket(ex);

  const tryPlace = (cx, cy, w, h, rotDeg, shape, edgeMargin, roadPad, bldGap) => {
    if (placed.length >= maxBuildings) return false;
    if (!buildingFitsInPolygon(cx, cy, w, h, rotDeg, poly, edgeMargin)) return false;
    if (collidesWithRoads(cx, cy, w, h, rotDeg, roadSegs, roadPad)) return false;

    const cand = { x: cx, y: cy, w, h, rot: rotDeg };
    const r = Math.hypot(w, h) * 0.5 + bldGap + 2;
    const minGx = Math.floor((cx - r) / hashCell);
    const maxGx = Math.floor((cx + r) / hashCell);
    const minGy = Math.floor((cy - r) / hashCell);
    const maxGy = Math.floor((cy + r) / hashCell);
    const checked = new Set();

    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const list = buckets.get(`${gx},${gy}`);
        if (!list) continue;
        for (const other of list) {
          if (checked.has(other)) continue;
          checked.add(other);
          if (obbsOverlap(cand, other, bldGap)) return false;
        }
      }
    }

    const stored = { ...cand, shape };
    placed.push(stored);
    insertBucket(stored);
    return true;
  };

  if (zone.type === 'zone_apartment') {
    const minLong = 9.0;
    const minDeep = 3.2;
    const unitScale = pxPerM * userScale;

    const sampleAptSpec = (compact = false) => {
      const r = rand();
      if (compact) {
        return {
          w: Math.max(6.0, (24 + rand() * 14) * unitScale),
          h: Math.max(3.0, (10.5 + rand() * 3.5) * unitScale),
          shape: r < 0.72 ? 'rect' : 'l_shape'
        };
      }
      if (r < 0.54) {
        return {
          w: Math.max(minLong, (44 + rand() * 26) * unitScale),
          h: Math.max(minDeep, (12.5 + rand() * 3.5) * unitScale),
          shape: 'rect'
        };
      }
      if (r < 0.80) {
        return {
          w: Math.max(8.0, (36 + rand() * 16) * unitScale),
          h: Math.max(6.8, (28 + rand() * 14) * unitScale),
          shape: 'l_shape'
        };
      }
      if (r < 0.91) {
        const s = Math.max(6.0, (22 + rand() * 7) * unitScale);
        return { w: s, h: s * (0.9 + rand() * 0.2), shape: 'cross' };
      }
      return {
        w: Math.max(8.5, (40 + rand() * 14) * unitScale),
        h: Math.max(6.5, (26 + rand() * 12) * unitScale),
        shape: 'u_shape'
      };
    };

    const typicalW = Math.max(minLong, 54 * unitScale);
    const typicalH = Math.max(minDeep, 15.5 * unitScale);
    const gapAlong = Math.max(1.8, 20 * unitScale * prof.gapMul);
    const gapRow = Math.max(3.2, 30 * unitScale * prof.gapMul);
    const bldGap = Math.max(1.2, 8.5 * unitScale * prof.gapMul);
    const edgeMargin = Math.max(1.4, 9 * unitScale * prof.edgeMul);
    const roadPad = Math.max(1.6, 9 * unitScale * prof.roadPadMul);

    const clusterOffsets = [0, 0, Math.PI / 2, (rand() < 0.5 ? 1 : -1) * (Math.PI / 5)];
    const gridAngle = baseAngle + (rand() - 0.5) * 0.25;
    const stepU = typicalW + gapAlong;
    const stepV = typicalH + gapRow;
    const diag = Math.hypot(bbox.w, bbox.h);
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);

    const aptCells = [];
    for (let u = -diag * 0.6; u <= diag * 0.6; u += stepU) {
      for (let v = -diag * 0.6; v <= diag * 0.6; v += stepV) {
        if (rand() < prof.skipProb) continue;
        const jU = (rand() - 0.5) * stepU * 0.25;
        const jV = (rand() - 0.5) * stepV * 0.22;
        aptCells.push({
          wx: bbox.cx + (u + jU) * cosG - (v + jV) * sinG,
          wy: bbox.cy + (u + jU) * sinG + (v + jV) * cosG
        });
      }
    }
    shuffleInPlace(aptCells, rand);

    for (const { wx, wy } of aptCells) {
      if (placed.length >= maxBuildings) break;
      const qIdx = (wx > bbox.cx ? 1 : 0) + (wy > bbox.cy ? 2 : 0);
      const clusterAng = gridAngle + clusterOffsets[qIdx % clusterOffsets.length];
      const rotDeg = normDeg((clusterAng * 180) / Math.PI + (rand() < 0.25 ? 90 : 0));

      const spec = sampleAptSpec(false);
      if (!tryPlace(wx, wy, spec.w, spec.h, rotDeg, spec.shape, edgeMargin, roadPad, bldGap)) {
        const altRot = normDeg(rotDeg + 90);
        if (!tryPlace(wx, wy, spec.w, spec.h, altRot, spec.shape, edgeMargin, roadPad, bldGap)) {
          const smallSpec = sampleAptSpec(true);
          tryPlace(wx, wy, smallSpec.w, smallSpec.h, rotDeg, smallSpec.shape, edgeMargin * 0.8, roadPad * 0.8, bldGap * 0.8);
        }
      }
    }

    if (placed.length >= 3 && roadSegs.length > 0) {
      const seg = roadSegs[Math.floor(rand() * roadSegs.length)];
      const nx = -Math.sin(seg.angle);
      const ny = Math.cos(seg.angle);
      const shopW = Math.max(5.5, 24 * unitScale);
      const shopH = Math.max(2.8, 9.5 * unitScale);
      for (const side of [-1, 1]) {
        const sx = (seg.ax + seg.bx) * 0.5 + nx * side * (seg.halfW + roadPad + shopH * 0.6);
        const sy = (seg.ay + seg.by) * 0.5 + ny * side * (seg.halfW + roadPad + shopH * 0.6);
        if (tryPlace(sx, sy, shopW, shopH, normDeg((seg.angle * 180) / Math.PI), 'rect', edgeMargin * 0.6, roadPad * 0.7, bldGap * 0.6)) {
          break;
        }
      }
    }

    if (placed.length === 0) {
      const fallback = sampleAptSpec(true);
      tryPlace(bbox.cx, bbox.cy, Math.min(fallback.w, bbox.w * 0.65), Math.min(fallback.h, bbox.h * 0.45), normDeg((baseAngle * 180) / Math.PI), 'rect', 1.2, 1.5, 1.0);
    }
  } else if (zone.type === 'zone_housing') {
    const unitScale = pxPerM * userScale * fitMul;
    const minW = 3.4 * fitMul;
    const minD = 2.6 * fitMul;
    const villaDBase = Math.max(minD, 9.5 * unitScale);
    const alleyGap = Math.max(0.55, 3.6 * unitScale * prof.gapMul);
    const backAlley = Math.max(0.7, 4.4 * unitScale * prof.gapMul);
    const roadSetback = Math.max(0.6, 3.6 * pxPerM * userScale * prof.roadPadMul);
    const edgeMargin = Math.max(0.6, 2.8 * pxPerM * userScale * prof.edgeMul);

    // Pass 1: Continuous single street-frontage row along every adjacent & interior street
    for (const seg of roadSegs) {
      if (placed.length >= pass1Cap) break;
      const tx = Math.cos(seg.angle);
      const ty = Math.sin(seg.angle);
      const nx = -ty;
      const ny = tx;
      const deg = normDeg((seg.angle * 180) / Math.PI);

      for (const side of [-1, 1]) {
        const offset = seg.halfW + roadSetback + villaDBase * 0.5;
        let s = 1;
        while (s < seg.len - 1) {
          if (placed.length >= pass1Cap) break;
          if (rand() < prof.skipProb) {
            s += minW * 0.9 + alleyGap;
            continue;
          }
          const vw = Math.max(minW, (10.5 + rand() * 5.5) * unitScale);
          const vd = Math.max(minD, (7.6 + rand() * 3.0) * unitScale);
          const cx = seg.ax + tx * (s + vw * 0.5) + nx * side * offset;
          const cy = seg.ay + ty * (s + vw * 0.5) + ny * side * offset;
          const shape = rand() < 0.85 ? 'rect' : 'l_shape';
          const bDeg = rand() < 0.14 ? normDeg(deg + 90) : deg;
          if (tryPlace(cx, cy, vw, vd, bDeg, shape, edgeMargin, roadSetback * 0.85, alleyGap)) {
            s += vw + alleyGap;
          } else {
            const smW = Math.max(minW, vw * 0.72);
            const smD = Math.max(minD, vd * 0.78);
            if (tryPlace(seg.ax + tx * (s + smW * 0.5) + nx * side * offset, seg.ay + ty * (s + smW * 0.5) + ny * side * offset, smW, smD, bDeg, 'rect', edgeMargin * 0.8, roadSetback * 0.8, alleyGap * 0.8)) {
              s += smW + alleyGap;
            } else {
              s += Math.max(1.8, minW * 0.55);
            }
          }
        }
      }
    }

    // Pass 2: Cursor-packed interior rows aligned to primary block streets (eliminates shuffle jamming)
    const diag = Math.hypot(bbox.w, bbox.h);
    const sweepAng = generatedRoads.length > 0 && roadSegs.length > 0
      ? roadSegs[roadSegs.length - 1].angle
      : baseAngle;
    const cosB = Math.cos(sweepAng);
    const sinB = Math.sin(sweepAng);
    const rowStepV = villaDBase + backAlley * (densityMode === 'overdense' ? 0.78 : densityMode === 'dense' ? 0.95 : 1.35);
    const probeStepU = Math.max(1.5, minW * 0.45);

    for (let v = -diag * 0.56; v <= diag * 0.56; v += rowStepV) {
      if (placed.length >= maxBuildings) break;
      let u = -diag * 0.56 + (rand() - 0.5) * alleyGap;
      while (u <= diag * 0.56) {
        if (placed.length >= maxBuildings) break;
        const jV = (rand() - 0.5) * backAlley * 0.2;
        const probeX = bbox.cx + (u + minW * 0.5) * cosB - (v + jV) * sinB;
        const probeY = bbox.cy + (u + minW * 0.5) * sinB + (v + jV) * cosB;
        if (!pointInPolygon(probeX, probeY, poly)) {
          u += probeStepU;
          continue;
        }
        if (rand() < prof.skipProb) {
          u += minW * 0.9 + alleyGap;
          continue;
        }
        const near = findNearestRoadAngle(probeX, probeY, roadSegs, sweepAng);
        const alignAng = near.dist < roadSearchPad ? near.angle : sweepAng;
        const flip = rand() < 0.14;
        const deg = normDeg((alignAng * 180) / Math.PI + (flip ? 90 : 0));
        const rawW = Math.max(minW, (10.5 + rand() * 5.5) * unitScale);
        const rawD = Math.max(minD, (7.6 + rand() * 3.0) * unitScale);
        const extU = flip ? rawD : rawW;
        const cx = bbox.cx + (u + extU * 0.5) * cosB - (v + jV) * sinB;
        const cy = bbox.cy + (u + extU * 0.5) * sinB + (v + jV) * cosB;
        const shape = rand() < 0.84 ? 'rect' : 'l_shape';

        if (tryPlace(cx, cy, rawW, rawD, deg, shape, edgeMargin, roadSetback * 0.85, alleyGap)) {
          u += extU + alleyGap;
        } else {
          const smW = Math.max(minW, rawW * 0.7);
          const smD = Math.max(minD, rawD * 0.75);
          const smCx = bbox.cx + (u + smW * 0.5) * cosB - (v + jV) * sinB;
          const smCy = bbox.cy + (u + smW * 0.5) * sinB + (v + jV) * cosB;
          if (tryPlace(smCx, smCy, smW, smD, normDeg((alignAng * 180) / Math.PI), 'rect', edgeMargin * 0.8, roadSetback * 0.8, alleyGap * 0.8)) {
            u += smW + alleyGap;
          } else {
            u += probeStepU;
          }
        }
      }
    }

    // Pass 3: Fine corner/wedge infill for dense & overdense housing blocks
    if (densityMode === 'dense' || densityMode === 'overdense') {
      const infillStep = Math.max(minW * 0.9, (densityMode === 'overdense' ? 6.5 : 8.5) * unitScale);
      for (let v = -diag * 0.55; v <= diag * 0.55; v += infillStep) {
        if (placed.length >= maxBuildings) break;
        for (let u = -diag * 0.55; u <= diag * 0.55; u += infillStep) {
          if (placed.length >= maxBuildings) break;
          const wx = bbox.cx + u * cosB - v * sinB;
          const wy = bbox.cy + u * sinB + v * cosB;
          if (!pointInPolygon(wx, wy, poly)) continue;
          const near = findNearestRoadAngle(wx, wy, roadSegs, baseAngle);
          const alignAng = near.dist < roadSearchPad ? near.angle : baseAngle;
          const deg = normDeg((alignAng * 180) / Math.PI);
          const vw = Math.max(minW, (8.2 + rand() * 3.8) * unitScale);
          const vd = Math.max(minD, (6.0 + rand() * 2.4) * unitScale);
          if (!tryPlace(wx, wy, vw, vd, deg, 'rect', edgeMargin * 0.8, roadSetback * 0.8, alleyGap * 0.8)) {
            tryPlace(wx, wy, vw, vd, normDeg(deg + 90), 'rect', edgeMargin * 0.8, roadSetback * 0.8, alleyGap * 0.8);
          }
        }
      }
    }
  } else if (zone.type === 'zone_commercial') {
    // Commercial district: street-frontage storefronts + cursor-packed dense commercial blocks
    const unitScale = pxPerM * userScale * fitMul;
    const minW = 4.2 * fitMul;
    const minH = 3.4 * fitMul;
    const baseH = Math.max(minH, 15.5 * unitScale);
    const laneGap = Math.max(0.55, 5.6 * unitScale * prof.gapMul);
    const edgeMargin = Math.max(0.6, 3.8 * pxPerM * userScale * prof.edgeMul);
    const roadPad = Math.max(0.6, 4.0 * pxPerM * userScale * prof.roadPadMul);

    const pickCommSpec = (compact = false) => {
      const r = rand();
      if (compact) {
        return {
          bw: Math.max(minW, (10.5 + rand() * 8.0) * unitScale),
          bh: Math.max(minH, (8.5 + rand() * 6.0) * unitScale),
          shape: r < 0.78 ? 'rect' : 'l_shape'
        };
      }
      let shape = 'rect';
      let bw = Math.max(minW, (15 + rand() * 14) * unitScale);
      let bh = Math.max(minH, (11.5 + rand() * 9.5) * unitScale);
      if (r > 0.84) {
        shape = 'courtyard';
        bw = Math.max(minW * 1.15, (20 + rand() * 11) * unitScale);
        bh = Math.max(minH * 1.15, (15.5 + rand() * 9) * unitScale);
      } else if (r > 0.68) {
        shape = 'u_shape';
      } else if (r > 0.48) {
        shape = 'l_shape';
      }
      return { bw, bh, shape };
    };

    // Pass 1: Street-frontage commercial storefronts wrapping every street
    for (const seg of roadSegs) {
      if (placed.length >= pass1Cap) break;
      const tx = Math.cos(seg.angle);
      const ty = Math.sin(seg.angle);
      const nx = -ty;
      const ny = tx;
      const deg = normDeg((seg.angle * 180) / Math.PI);

      for (const side of [-1, 1]) {
        let s = 1;
        while (s < seg.len - 1) {
          if (placed.length >= pass1Cap) break;
          if (rand() < prof.skipProb) {
            s += minW + laneGap;
            continue;
          }
          const { bw, bh, shape } = pickCommSpec(false);
          const off = seg.halfW + roadPad + bh * 0.5;
          const cx = seg.ax + tx * (s + bw * 0.5) + nx * side * off;
          const cy = seg.ay + ty * (s + bw * 0.5) + ny * side * off;
          if (tryPlace(cx, cy, bw, bh, deg, shape, edgeMargin, roadPad, laneGap)) {
            s += bw + laneGap;
          } else {
            const sm = pickCommSpec(true);
            const smOff = seg.halfW + roadPad + sm.bh * 0.5;
            if (
              tryPlace(
                seg.ax + tx * (s + sm.bw * 0.5) + nx * side * smOff,
                seg.ay + ty * (s + sm.bw * 0.5) + ny * side * smOff,
                sm.bw,
                sm.bh,
                deg,
                sm.shape,
                edgeMargin * 0.85,
                roadPad * 0.9,
                laneGap * 0.85
              )
            ) {
              s += sm.bw + laneGap;
            } else {
              s += Math.max(2.0, minW * 0.55);
            }
          }
        }
      }
    }

    // Pass 2: Cursor-packed interior commercial block rows aligned to primary block streets
    const diag = Math.hypot(bbox.w, bbox.h);
    const gridAngle = generatedRoads.length > 0 && roadSegs.length > 0
      ? roadSegs[roadSegs.length - 1].angle
      : baseAngle;
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);
    const rowStepV = baseH + laneGap * (densityMode === 'overdense' ? 0.78 : densityMode === 'dense' ? 1.0 : 1.45);
    const probeStepU = Math.max(1.7, minW * 0.45);

    for (let v = -diag * 0.56; v <= diag * 0.56; v += rowStepV) {
      if (placed.length >= maxBuildings) break;
      let u = -diag * 0.56 + (rand() - 0.5) * laneGap;
      while (u <= diag * 0.56) {
        if (placed.length >= maxBuildings) break;
        const jV = (rand() - 0.5) * laneGap * 0.25;
        const probeX = bbox.cx + (u + minW * 0.5) * cosG - (v + jV) * sinG;
        const probeY = bbox.cy + (u + minW * 0.5) * sinG + (v + jV) * cosG;
        if (!pointInPolygon(probeX, probeY, poly)) {
          u += probeStepU;
          continue;
        }
        if (rand() < prof.skipProb) {
          u += minW + laneGap;
          continue;
        }

        const near = findNearestRoadAngle(probeX, probeY, roadSegs, gridAngle);
        const alignAng = near.dist < roadSearchPad ? near.angle : gridAngle;
        const flip = rand() < 0.25;
        const deg = normDeg((alignAng * 180) / Math.PI + (flip ? 90 : 0));

        const { bw, bh, shape } = pickCommSpec(false);
        const extU = flip ? bh : bw;
        const cx = bbox.cx + (u + extU * 0.5) * cosG - (v + jV) * sinG;
        const cy = bbox.cy + (u + extU * 0.5) * sinG + (v + jV) * cosG;
        if (tryPlace(cx, cy, bw, bh, deg, shape, edgeMargin, roadPad, laneGap)) {
          u += extU + laneGap;
        } else {
          const sm = pickCommSpec(true);
          const smCx = bbox.cx + (u + sm.bw * 0.5) * cosG - (v + jV) * sinG;
          const smCy = bbox.cy + (u + sm.bw * 0.5) * sinG + (v + jV) * cosG;
          if (tryPlace(smCx, smCy, sm.bw, sm.bh, normDeg((alignAng * 180) / Math.PI), sm.shape, edgeMargin * 0.85, roadPad * 0.9, laneGap * 0.85)) {
            u += sm.bw + laneGap;
          } else {
            u += probeStepU;
          }
        }
      }
    }

    // Pass 3: Extra compact infill pass for dense & overdense modes to pack remaining pockets
    if (densityMode === 'dense' || densityMode === 'overdense') {
      const infillStep = Math.max(minW * 0.9, (densityMode === 'overdense' ? 8.5 : 11.5) * unitScale);
      for (let v = -diag * 0.55; v <= diag * 0.55; v += infillStep) {
        if (placed.length >= maxBuildings) break;
        for (let u = -diag * 0.55; u <= diag * 0.55; u += infillStep) {
          if (placed.length >= maxBuildings) break;
          const wx = bbox.cx + u * cosG - v * sinG;
          const wy = bbox.cy + u * sinG + v * cosG;
          if (!pointInPolygon(wx, wy, poly)) continue;
          const near = findNearestRoadAngle(wx, wy, roadSegs, gridAngle);
          const alignAng = near.dist < roadSearchPad ? near.angle : gridAngle;
          const deg = normDeg((alignAng * 180) / Math.PI);
          const sm = pickCommSpec(true);
          if (!tryPlace(wx, wy, sm.bw, sm.bh, deg, sm.shape, edgeMargin * 0.8, roadPad * 0.85, laneGap * 0.8)) {
            tryPlace(wx, wy, Math.max(minW, sm.bw * 0.72), Math.max(minH, sm.bh * 0.72), normDeg(deg + 90), 'rect', edgeMargin * 0.8, roadPad * 0.85, laneGap * 0.75);
          }
        }
      }
    }
  }

  const buildings = placed.map((b) => ({
    id: createId(),
    kind: 'building',
    type: 'building',
    x: Math.round(b.x),
    y: Math.round(b.y),
    w: Math.round(b.w * 10) / 10,
    h: Math.round(b.h * 10) / 10,
    props: {
      shape: b.shape,
      rotation: b.rot,
      label: '',
      zoneId: zone.id
    }
  }));

  return { roads: generatedRoads, buildings };
}

export function generateBuildingsForZone(zone, terrain, allFeatures, createId) {
  return generateZoneContent(zone, terrain, allFeatures, createId).buildings;
}
