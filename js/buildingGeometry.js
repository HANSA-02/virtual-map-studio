/**
 * Diverse Building Geometries & Boolean Union Merger
 * Supports rect, circle, ellipse, L-shape, U-shape, cross, courtyard (ㅁ), and merged multi-ring polygons.
 */

export const BUILDING_SHAPES = [
  'rect',
  'circle',
  'ellipse',
  'l_shape',
  'u_shape',
  'cross',
  'courtyard'
];

/**
 * Trace building path in local coordinates centered at (0, 0), ready for ctx.fill('evenodd') and ctx.stroke().
 */
export function traceLocalBuildingPath(ctx, b) {
  const shape = b.props?.shape || 'rect';
  const w = Number(b.w) || 26;
  const h = Number(b.h) || 14;
  const hw = w / 2;
  const hh = h / 2;

  ctx.beginPath();

  if (shape === 'merged' && Array.isArray(b.contours) && b.contours.length > 0) {
    for (const ring of b.contours) {
      if (ring.length < 3) continue;
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) {
        ctx.lineTo(ring[i].x, ring[i].y);
      }
      ctx.closePath();
    }
    return;
  }

  if (shape === 'circle') {
    const r = Math.min(hw, hh);
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    return;
  }

  if (shape === 'ellipse') {
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    return;
  }

  if (shape === 'l_shape') {
    const armW = Math.max(4, w * 0.38);
    const armH = Math.max(4, h * 0.38);
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(-hw + armW, -hh);
    ctx.lineTo(-hw + armW, hh - armH);
    ctx.lineTo(hw, hh - armH);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
    return;
  }

  if (shape === 'u_shape') {
    const armW = Math.max(4, w * 0.28);
    const barH = Math.max(4, h * 0.34);
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(-hw + armW, -hh);
    ctx.lineTo(-hw + armW, hh - barH);
    ctx.lineTo(hw - armW, hh - barH);
    ctx.lineTo(hw - armW, -hh);
    ctx.lineTo(hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
    return;
  }

  if (shape === 'cross') {
    const cw = Math.max(4, w * 0.36);
    const ch = Math.max(4, h * 0.36);
    const hcw = cw / 2;
    const hch = ch / 2;
    ctx.moveTo(-hcw, -hh);
    ctx.lineTo(hcw, -hh);
    ctx.lineTo(hcw, -hch);
    ctx.lineTo(hw, -hch);
    ctx.lineTo(hw, hch);
    ctx.lineTo(hcw, hch);
    ctx.lineTo(hcw, hh);
    ctx.lineTo(-hcw, hh);
    ctx.lineTo(-hcw, hch);
    ctx.lineTo(-hw, hch);
    ctx.lineTo(-hw, -hch);
    ctx.lineTo(-hcw, -hch);
    ctx.closePath();
    return;
  }

  if (shape === 'courtyard') {
    // Outer rectangle (CW) + inner courtyard hole (CCW) using evenodd fill
    ctx.rect(-hw, -hh, w, h);
    const wallX = Math.max(3, Math.min(hw * 0.55, w * 0.24));
    const wallY = Math.max(3, Math.min(hh * 0.55, h * 0.24));
    const iw = w - wallX * 2;
    const ih = h - wallY * 2;
    if (iw > 3 && ih > 3) {
      ctx.moveTo(-iw / 2, -ih / 2);
      ctx.lineTo(-iw / 2, ih / 2);
      ctx.lineTo(iw / 2, ih / 2);
      ctx.lineTo(iw / 2, -ih / 2);
      ctx.closePath();
    }
    return;
  }

  // Default: 'rect'
  ctx.rect(-hw, -hh, w, h);
}

/**
 * Draw building in world coordinates with rotation.
 */
export function traceWorldBuilding(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.props?.rotation) ctx.rotate((Number(b.props.rotation) * Math.PI) / 180);
  traceLocalBuildingPath(ctx, b);
  ctx.restore();
}

export function getBuildingWorldAABB(b) {
  const w = Number(b.w) || 26;
  const h = Number(b.h) || 14;
  const rad = ((Number(b.props?.rotation) || 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const bw = w * cos + h * sin;
  const bh = w * sin + h * cos;
  return {
    minX: b.x - bw / 2,
    maxX: b.x + bw / 2,
    minY: b.y - bh / 2,
    maxY: b.y + bh / 2
  };
}

function hitTestLocalBuilding(lx, ly, b, pad = 0) {
  const shape = b.props?.shape || 'rect';
  const w = (Number(b.w) || 26) + pad * 2;
  const h = (Number(b.h) || 14) + pad * 2;
  const hw = w / 2;
  const hh = h / 2;

  if (shape === 'circle') {
    const r = Math.min(hw, hh);
    return Math.hypot(lx, ly) <= r;
  }
  if (shape === 'ellipse') {
    return (lx / hw) ** 2 + (ly / hh) ** 2 <= 1;
  }
  if (shape === 'merged' && Array.isArray(b.contours) && b.contours.length > 0) {
    // Even-odd point-in-polygon across all rings
    let inside = false;
    for (const ring of b.contours) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i].x, yi = ring[i].y;
        const xj = ring[j].x, yj = ring[j].y;
        const intersect = yi > ly !== yj > ly && lx < ((xj - xi) * (ly - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
      }
    }
    if (inside) return true;
    if (pad > 0) {
      // Also check near boundary within pad
      return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
    }
    return false;
  }
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
}

export function isPointInBuilding(wx, wy, b, pad = 0) {
  const dx = wx - b.x;
  const dy = wy - b.y;
  const rad = -((Number(b.props?.rotation) || 0) * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return hitTestLocalBuilding(lx, ly, b, pad);
}

/**
 * Check if two buildings overlap or touch (within 3px tolerance) using rasterized mask intersection.
 */
export function buildingsTouchOrOverlap(a, b, tol = 3) {
  const boxA = getBuildingWorldAABB(a);
  const boxB = getBuildingWorldAABB(b);
  if (
    boxA.maxX + tol < boxB.minX ||
    boxB.maxX + tol < boxA.minX ||
    boxA.maxY + tol < boxB.minY ||
    boxB.maxY + tol < boxA.minY
  ) {
    return false;
  }

  const minX = Math.max(boxA.minX, boxB.minX) - tol - 2;
  const maxX = Math.min(boxA.maxX, boxB.maxX) + tol + 2;
  const minY = Math.max(boxA.minY, boxB.minY) - tol - 2;
  const maxY = Math.min(boxA.maxY, boxB.maxY) + tol + 2;
  const iw = Math.max(4, Math.ceil(maxX - minX));
  const ih = Math.max(4, Math.ceil(maxY - minY));

  const c1 = document.createElement('canvas');
  c1.width = iw;
  c1.height = ih;
  const ctx1 = c1.getContext('2d');
  ctx1.translate(-minX, -minY);
  ctx1.save();
  ctx1.translate(a.x, a.y);
  if (a.props?.rotation) ctx1.rotate((Number(a.props.rotation) * Math.PI) / 180);
  traceLocalBuildingPath(ctx1, a);
  ctx1.restore();
  ctx1.fillStyle = '#ffffff';
  ctx1.fill('evenodd');
  ctx1.lineWidth = tol * 2;
  ctx1.strokeStyle = '#ffffff';
  ctx1.stroke();

  const c2 = document.createElement('canvas');
  c2.width = iw;
  c2.height = ih;
  const ctx2 = c2.getContext('2d');
  ctx2.translate(-minX, -minY);
  ctx2.save();
  ctx2.translate(b.x, b.y);
  if (b.props?.rotation) ctx2.rotate((Number(b.props.rotation) * Math.PI) / 180);
  traceLocalBuildingPath(ctx2, b);
  ctx2.restore();
  ctx2.fillStyle = '#ffffff';
  ctx2.fill('evenodd');

  const d1 = ctx1.getImageData(0, 0, iw, ih).data;
  const d2 = ctx2.getImageData(0, 0, iw, ih).data;
  for (let i = 3; i < d1.length; i += 4) {
    if (d1[i] > 64 && d2[i] > 64) return true;
  }
  return false;
}

/**
 * Find the connected cluster of buildings touching/overlapping the given seed building.
 */
export function findOverlappingBuildingCluster(seed, allFeatures) {
  if (!seed || seed.kind !== 'building') return [];
  const buildings = allFeatures.filter((f) => f.kind === 'building');
  const visited = new Set([seed.id]);
  const queue = [seed];
  const cluster = [seed];

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const other of buildings) {
      if (visited.has(other.id)) continue;
      if (buildingsTouchOrOverlap(cur, other, 3)) {
        visited.add(other.id);
        queue.push(other);
        cluster.push(other);
      }
    }
  }
  return cluster;
}

/**
 * Merge 2+ buildings (any shape, angle, or previously merged shape) into one seamless multi-ring polygon building.
 */
export function mergeBuildings(buildings) {
  if (!buildings || buildings.length < 2) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of buildings) {
    const box = getBuildingWorldAABB(b);
    if (box.minX < minX) minX = box.minX;
    if (box.minY < minY) minY = box.minY;
    if (box.maxX > maxX) maxX = box.maxX;
    if (box.maxY > maxY) maxY = box.maxY;
  }

  const pad = 4;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  const spanW = maxX - minX;
  const spanH = maxY - minY;
  const maxDim = Math.max(spanW, spanH);
  // Supersample up to 2x (capped at 420px canvas) for sharp straight corners & smooth curves
  const scale = Math.max(1, Math.min(2.5, 380 / Math.max(1, maxDim)));
  const gw = Math.ceil(spanW * scale) + 2;
  const gh = Math.ceil(spanH * scale) + 2;

  const canvas = document.createElement('canvas');
  canvas.width = gw;
  canvas.height = gh;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);
  ctx.fillStyle = '#ffffff';

  for (const b of buildings) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.props?.rotation) ctx.rotate((Number(b.props.rotation) * Math.PI) / 180);
    traceLocalBuildingPath(ctx, b);
    ctx.fill('evenodd');
    ctx.restore();
  }

  const img = ctx.getImageData(0, 0, gw, gh).data;
  const alpha = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) {
    alpha[i] = img[i * 4 + 3];
  }

  const rings = extractClosedLoops(alpha, gw, gh, 127.5);
  if (rings.length === 0) return null;

  // Convert back to world coordinates & simplify gently
  const worldRings = rings
    .map((ring) => {
      const wpts = ring.map((p) => ({
        x: minX + p.x / scale,
        y: minY + p.y / scale
      }));
      return simplifyClosedLoop(wpts, 0.75);
    })
    .filter((r) => r.length >= 3);

  if (worldRings.length === 0) return null;

  let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
  for (const ring of worldRings) {
    for (const p of ring) {
      if (p.x < bMinX) bMinX = p.x;
      if (p.y < bMinY) bMinY = p.y;
      if (p.x > bMaxX) bMaxX = p.x;
      if (p.y > bMaxY) bMaxY = p.y;
    }
  }

  const cx = (bMinX + bMaxX) / 2;
  const cy = (bMinY + bMaxY) / 2;
  const localContours = worldRings.map((ring) =>
    ring.map((p) => ({
      x: Math.round((p.x - cx) * 10) / 10,
      y: Math.round((p.y - cy) * 10) / 10
    }))
  );

  const firstLabel = buildings.find((b) => b.props?.label)?.props?.label || '';

  return {
    id: `f_${Date.now()}_m`,
    kind: 'building',
    type: 'building',
    x: Math.round(cx),
    y: Math.round(cy),
    w: Math.max(8, Math.round(bMaxX - bMinX)),
    h: Math.max(8, Math.round(bMaxY - bMinY)),
    contours: localContours,
    props: {
      shape: 'merged',
      rotation: 0,
      label: firstLabel
    }
  };
}

function extractClosedLoops(field, cols, rows, level) {
  const EDGE_TABLE = [
    [],
    [[3, 2]],
    [[2, 1]],
    [[3, 1]],
    [[0, 1]],
    [[0, 3], [2, 1]],
    [[0, 2]],
    [[0, 3]],
    [[0, 3]],
    [[0, 2]],
    [[0, 1], [3, 2]],
    [[0, 1]],
    [[3, 1]],
    [[2, 1]],
    [[3, 2]],
    []
  ];

  const interp = (v1, v2) => {
    const denom = v2 - v1;
    if (Math.abs(denom) < 1e-6) return 0.5;
    return Math.max(0.01, Math.min(0.99, (level - v1) / denom));
  };

  const segments = [];
  for (let r = 0; r < rows - 1; r++) {
    const rOff = r * cols;
    for (let c = 0; c < cols - 1; c++) {
      const tl = field[rOff + c];
      const tr = field[rOff + c + 1];
      const br = field[rOff + cols + c + 1];
      const bl = field[rOff + cols + c];

      let mask = 0;
      if (tl >= level) mask |= 8;
      if (tr >= level) mask |= 4;
      if (br >= level) mask |= 2;
      if (bl >= level) mask |= 1;
      if (mask === 0 || mask === 15) continue;

      let pairs = EDGE_TABLE[mask];
      if (mask === 5 || mask === 10) {
        const avg = (tl + tr + br + bl) * 0.25;
        if (mask === 5 && avg < level) pairs = [[0, 1], [3, 2]];
        if (mask === 10 && avg < level) pairs = [[0, 3], [2, 1]];
      }

      const edgePt = (e) => {
        switch (e) {
          case 0: return { x: c + interp(tl, tr), y: r, k: `h_${r}_${c}` };
          case 1: return { x: c + 1, y: r + interp(tr, br), k: `v_${r}_${c + 1}` };
          case 2: return { x: c + interp(bl, br), y: r + 1, k: `h_${r + 1}_${c}` };
          case 3: return { x: c, y: r + interp(tl, bl), k: `v_${r}_${c}` };
        }
      };

      for (const [ea, eb] of pairs) {
        segments.push([edgePt(ea), edgePt(eb)]);
      }
    }
  }

  const adj = new Map();
  for (let i = 0; i < segments.length; i++) {
    const [a, b] = segments[i];
    if (!adj.has(a.k)) adj.set(a.k, []);
    if (!adj.has(b.k)) adj.set(b.k, []);
    adj.get(a.k).push({ segIdx: i, nextPt: b });
    adj.get(b.k).push({ segIdx: i, nextPt: a });
  }

  const used = new Uint8Array(segments.length);
  const loops = [];
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const [a, b] = segments[i];
    const line = [a, b];
    let curKey = b.k;
    while (curKey !== a.k) {
      const list = adj.get(curKey);
      if (!list) break;
      let found = null;
      for (const item of list) {
        if (!used[item.segIdx]) {
          used[item.segIdx] = 1;
          found = item.nextPt;
          break;
        }
      }
      if (!found) break;
      line.push(found);
      curKey = found.k;
    }
    if (line.length >= 4) loops.push(line);
  }
  return loops;
}

function simplifyClosedLoop(pts, eps) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[Math.floor(pts.length / 2)] = 1;

  const dp = (start, end) => {
    if (end - start <= 1) return;
    let maxD = 0;
    let idx = -1;
    const a = pts[start];
    const b = pts[end];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    for (let i = start + 1; i < end; i++) {
      const p = pts[i];
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
      const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps && idx !== -1) {
      keep[idx] = 1;
      dp(start, idx);
      dp(idx, end);
    }
  };

  const mid = Math.floor(pts.length / 2);
  dp(0, mid);
  dp(mid, pts.length - 1);

  const out = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}
