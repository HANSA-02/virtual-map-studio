import { flattenCurvePoints } from './renderer.js?v=25';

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
    if (minDistToPolygonEdges(pt.x, pt.y, poly) < edgeMargin * 0.5) return false;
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

function generateInternalZoneRoads(zone, poly, bbox, baseAngle, pxPerM, userScale, densityFactor, rand, createId) {
  const roads = [];
  const unitScale = pxPerM * userScale;
  const diag = Math.hypot(bbox.w, bbox.h);
  const minRoadLen = Math.max(24, 36 * unitScale);

  if (zone.type === 'zone_apartment') {
    // Organic internal drive loop / spine road inside apartment complex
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

      // Add a curved cross loop / branch when complex is roomy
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

  // Grid alleys / inner streets for Housing (tight residential grid) and Commercial (urban block grid)
  const isHousing = zone.type === 'zone_housing';
  const gridAng = baseAngle + (rand() - 0.5) * 0.08;
  const tx = Math.cos(gridAng);
  const ty = Math.sin(gridAng);
  const nx = -ty;
  const ny = tx;

  const spacingU = isHousing
    ? Math.max(26, (56 + rand() * 18) * unitScale) * densityFactor
    : Math.max(38, (76 + rand() * 24) * unitScale) * densityFactor;
  const spacingV = isHousing
    ? Math.max(22, (44 + rand() * 14) * unitScale) * densityFactor
    : Math.max(34, (68 + rand() * 22) * unitScale) * densityFactor;

  const halfDiag = diag * 0.56;
  const maxLinesPerAxis = 16;
  const effSpacingU = Math.max(spacingU, (halfDiag * 2) / maxLinesPerAxis);
  const effSpacingV = Math.max(spacingV, (halfDiag * 2) / maxLinesPerAxis);
  const phaseU = (rand() - 0.5) * effSpacingU * 0.35;
  const phaseV = (rand() - 0.5) * effSpacingV * 0.35;

  // Parallel streets evenly distributed across the entire polygon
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

  // Cross alleys evenly distributed across the entire polygon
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
  const densityFactor = densityMode === 'dense' ? 0.78 : densityMode === 'sparse' ? 1.32 : 1.0;

  const seed = Number(zone.props?.genSeed) || Math.floor(Math.random() * 1e9);
  const rand = createRng(seed);
  const bbox = getPolyBBox(poly);
  const polyDominantAng = getPolygonDominantAngle(poly);
  const roadSearchPad = Math.max(80, 180 * pxPerM);
  const existingRoadSegs = collectNearbyRoads(bbox, allFeatures || [], roadSearchPad, zone.id);
  const centerRoad = findNearestRoadAngle(bbox.cx, bbox.cy, existingRoadSegs, polyDominantAng);
  const baseAngle = centerRoad.dist < roadSearchPad ? centerRoad.angle : polyDominantAng;

  // Optional internal road generation inside the zone
  const generatedRoads = zone.props?.autoRoads
    ? generateInternalZoneRoads(zone, poly, bbox, baseAngle, pxPerM, userScale, densityFactor, rand, createId)
    : [];

  // Combine external nearby roads + newly generated internal roads for building alignment & collision checks
  const roadSegs =
    generatedRoads.length > 0
      ? [...existingRoadSegs, ...collectNearbyRoads(bbox, generatedRoads, roadSearchPad)]
      : existingRoadSegs;

  const existingObstacles = (allFeatures || [])
    .filter((f) => f.kind === 'building' && f.props?.zoneId !== zone.id)
    .filter((f) => f.x >= bbox.minX - 60 && f.x <= bbox.maxX + 60 && f.y >= bbox.minY - 60 && f.y <= bbox.maxY + 60)
    .map((f) => ({ x: f.x, y: f.y, w: f.w || 24, h: f.h || 14, rot: Number(f.props?.rotation) || 0 }));

  const placed = [];
  const maxBuildings = zone.type === 'zone_housing' ? 1400 : 500;

  const tryPlace = (cx, cy, w, h, rotDeg, shape, edgeMargin, roadPad, bldGap) => {
    if (placed.length >= maxBuildings) return false;
    if (!buildingFitsInPolygon(cx, cy, w, h, rotDeg, poly, edgeMargin)) return false;
    if (collidesWithRoads(cx, cy, w, h, rotDeg, roadSegs, roadPad)) return false;
    const cand = { x: cx, y: cy, w, h, rot: rotDeg };
    for (const ex of existingObstacles) {
      if (obbsOverlap(cand, ex, bldGap)) return false;
    }
    for (const pl of placed) {
      if (obbsOverlap(cand, pl, bldGap)) return false;
    }
    placed.push({ ...cand, shape });
    return true;
  };

  if (zone.type === 'zone_apartment') {
    const minLong = 9.5;
    const minDeep = 3.4;
    const unitScale = pxPerM * userScale;

    const sampleAptSpec = (compact = false) => {
      const r = rand();
      if (compact) {
        return {
          w: Math.max(6.5, (28 + rand() * 14) * unitScale),
          h: Math.max(3.2, (11 + rand() * 3.5) * unitScale),
          shape: r < 0.72 ? 'rect' : 'l_shape'
        };
      }
      if (r < 0.54) {
        return {
          w: Math.max(minLong, (46 + rand() * 28) * unitScale),
          h: Math.max(minDeep, (13 + rand() * 3.5) * unitScale),
          shape: 'rect'
        };
      }
      if (r < 0.80) {
        return {
          w: Math.max(8.5, (38 + rand() * 16) * unitScale),
          h: Math.max(7.2, (30 + rand() * 14) * unitScale),
          shape: 'l_shape'
        };
      }
      if (r < 0.91) {
        const s = Math.max(6.2, (23 + rand() * 7) * unitScale);
        return { w: s, h: s * (0.9 + rand() * 0.2), shape: 'cross' };
      }
      return {
        w: Math.max(9.0, (42 + rand() * 14) * unitScale),
        h: Math.max(7.0, (28 + rand() * 12) * unitScale),
        shape: 'u_shape'
      };
    };

    const typicalW = Math.max(minLong, 56 * unitScale);
    const typicalH = Math.max(minDeep, 16 * unitScale);
    const gapAlong = Math.max(4.5, 22 * unitScale) * densityFactor;
    const gapRow = Math.max(6.5, 34 * unitScale) * densityFactor;
    const bldGap = Math.max(2.5, 9 * unitScale) * densityFactor;
    const edgeMargin = Math.max(3, 10 * unitScale);
    const roadPad = Math.max(3.5, 10 * unitScale);

    const clusterOffsets = [0, 0, Math.PI / 2, (rand() < 0.5 ? 1 : -1) * (Math.PI / 5)];
    const gridAngle = baseAngle + (rand() - 0.5) * 0.25;
    const stepU = typicalW + gapAlong;
    const stepV = typicalH + gapRow;
    const diag = Math.hypot(bbox.w, bbox.h);
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);

    for (let u = -diag * 0.6; u <= diag * 0.6; u += stepU) {
      for (let v = -diag * 0.6; v <= diag * 0.6; v += stepV) {
        if (rand() < 0.14) continue;
        const jU = (rand() - 0.5) * stepU * 0.28;
        const jV = (rand() - 0.5) * stepV * 0.24;
        const wx = bbox.cx + (u + jU) * cosG - (v + jV) * sinG;
        const wy = bbox.cy + (u + jU) * sinG + (v + jV) * cosG;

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
    }

    if (placed.length >= 3 && roadSegs.length > 0) {
      const seg = roadSegs[Math.floor(rand() * roadSegs.length)];
      const nx = -Math.sin(seg.angle);
      const ny = Math.cos(seg.angle);
      const shopW = Math.max(6, 26 * unitScale);
      const shopH = Math.max(3, 10 * unitScale);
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
      tryPlace(bbox.cx, bbox.cy, Math.min(fallback.w, bbox.w * 0.65), Math.min(fallback.h, bbox.h * 0.45), normDeg((baseAngle * 180) / Math.PI), 'rect', 1.5, 2, 1.5);
    }
  } else if (zone.type === 'zone_housing') {
    const unitScale = pxPerM * userScale;
    const minW = 4.6;
    const minD = 3.4;
    const villaWBase = Math.max(minW, 15.5 * unitScale);
    const villaDBase = Math.max(minD, 10.5 * unitScale);
    const alleyGap = Math.max(1.8, 4.5 * unitScale) * densityFactor;
    const backAlley = Math.max(2.2, 6.0 * unitScale) * densityFactor;
    const roadSetback = Math.max(2.2, 4.5 * unitScale);
    const edgeMargin = Math.max(1.8, 3.5 * unitScale);

    // Place row 0 along all streets first, then row 1, so every block gets balanced coverage
    // Shuffle road segment order so horizontal, vertical, and diagonal streets share building rows evenly
    const sortedSegs = [...roadSegs];
    for (let i = sortedSegs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [sortedSegs[i], sortedSegs[j]] = [sortedSegs[j], sortedSegs[i]];
    }
    for (let row = 0; row < 2; row++) {
      for (const seg of sortedSegs) {
        if (placed.length >= maxBuildings) break;
        const tx = Math.cos(seg.angle);
        const ty = Math.sin(seg.angle);
        const nx = -ty;
        const ny = tx;
        const deg = normDeg((seg.angle * 180) / Math.PI);

        for (const side of [-1, 1]) {
          const offset = seg.halfW + roadSetback + villaDBase * 0.5 + row * (villaDBase + backAlley);
          let s = 4;
          while (s < seg.len - 2) {
            if (placed.length >= maxBuildings) break;
            const vw = Math.max(minW, (12 + rand() * 7) * unitScale);
            const vd = Math.max(minD, (8.5 + rand() * 3.8) * unitScale);
            const cx = seg.ax + tx * (s + vw * 0.5) + nx * side * offset;
            const cy = seg.ay + ty * (s + vw * 0.5) + ny * side * offset;
            const shape = rand() < 0.84 ? 'rect' : 'l_shape';
            const bDeg = rand() < 0.15 ? normDeg(deg + 90) : deg;
            tryPlace(cx, cy, vw, vd, bDeg, shape, edgeMargin, roadSetback * 0.85, alleyGap * 0.85);
            s += vw + alleyGap * (0.9 + rand() * 0.35);
          }
        }
      }
    }

    const stepU = villaWBase + alleyGap;
    const stepV = villaDBase + backAlley;
    const diag = Math.hypot(bbox.w, bbox.h);
    const cosB = Math.cos(baseAngle);
    const sinB = Math.sin(baseAngle);

    const interiorCells = [];
    for (let u = -diag * 0.6; u <= diag * 0.6; u += stepU) {
      for (let v = -diag * 0.6; v <= diag * 0.6; v += stepV) {
        if (rand() < 0.08) continue;
        const jU = (rand() - 0.5) * alleyGap * 0.6;
        const jV = (rand() - 0.5) * backAlley * 0.4;
        const wx = bbox.cx + (u + jU) * cosB - (v + jV) * sinB;
        const wy = bbox.cy + (u + jU) * sinB + (v + jV) * cosB;
        if (pointInPolygon(wx, wy, poly)) interiorCells.push({ wx, wy });
      }
    }
    for (let i = interiorCells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [interiorCells[i], interiorCells[j]] = [interiorCells[j], interiorCells[i]];
    }
    for (const { wx, wy } of interiorCells) {
      if (placed.length >= maxBuildings) break;
      const near = findNearestRoadAngle(wx, wy, roadSegs, baseAngle);
      const alignAng = near.dist < roadSearchPad ? near.angle : baseAngle;
      const deg = normDeg((alignAng * 180) / Math.PI + (rand() < 0.18 ? 90 : 0));
      const vw = Math.max(minW, (12 + rand() * 7) * unitScale);
      const vd = Math.max(minD, (8.5 + rand() * 3.8) * unitScale);
      const shape = rand() < 0.82 ? 'rect' : 'l_shape';
      tryPlace(wx, wy, vw, vd, deg, shape, edgeMargin, roadSetback * 0.85, alleyGap * 0.85);
    }
  } else if (zone.type === 'zone_commercial') {
    const unitScale = pxPerM * userScale;
    const minW = 6.5;
    const minH = 5.0;
    const baseW = Math.max(minW, 30 * unitScale);
    const baseH = Math.max(minH, 22 * unitScale);
    const laneGap = Math.max(2.4, 8 * unitScale) * densityFactor;
    const edgeMargin = Math.max(2.2, 5 * unitScale);
    const roadPad = Math.max(2.5, 5.5 * unitScale);

    const stepU = baseW + laneGap;
    const stepV = baseH + laneGap;
    const diag = Math.hypot(bbox.w, bbox.h);
    const gridAngle = baseAngle + (rand() - 0.5) * 0.12;
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);

    const commCells = [];
    for (let u = -diag * 0.6; u <= diag * 0.6; u += stepU) {
      for (let v = -diag * 0.6; v <= diag * 0.6; v += stepV) {
        if (rand() < 0.1) continue;
        const jU = (rand() - 0.5) * laneGap * 0.7;
        const jV = (rand() - 0.5) * laneGap * 0.7;
        const wx = bbox.cx + (u + jU) * cosG - (v + jV) * sinG;
        const wy = bbox.cy + (u + jU) * sinG + (v + jV) * cosG;
        if (pointInPolygon(wx, wy, poly)) commCells.push({ wx, wy });
      }
    }
    for (let i = commCells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [commCells[i], commCells[j]] = [commCells[j], commCells[i]];
    }
    for (const { wx, wy } of commCells) {
      if (placed.length >= maxBuildings) break;
      const near = findNearestRoadAngle(wx, wy, roadSegs, gridAngle);
      const alignAng = near.dist < roadSearchPad ? near.angle : gridAngle;
      const deg = normDeg((alignAng * 180) / Math.PI + (rand() < 0.35 ? 90 : 0));

      const r = rand();
      let shape = 'rect';
      let bw = Math.max(minW, (22 + rand() * 20) * unitScale);
      let bh = Math.max(minH, (15 + rand() * 14) * unitScale);
      if (r > 0.8) {
        shape = 'courtyard';
        bw = Math.max(minW * 1.2, (28 + rand() * 16) * unitScale);
        bh = Math.max(minH * 1.2, (22 + rand() * 12) * unitScale);
      } else if (r > 0.64) {
        shape = 'u_shape';
      } else if (r > 0.46) {
        shape = 'l_shape';
      }

      if (!tryPlace(wx, wy, bw, bh, deg, shape, edgeMargin, roadPad, laneGap * 0.75)) {
        tryPlace(wx, wy, Math.max(minW, bw * 0.72), Math.max(minH, bh * 0.72), deg, 'rect', edgeMargin * 0.75, roadPad * 0.8, laneGap * 0.6);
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
