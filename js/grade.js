/**
 * Terrain Grade (Slope %) & Elevated Bridge Span Evaluator
 * Calculates real-world % grade from terrain elevation (m) and map scale (pxPerKm).
 * - Expressway (road_expressway): 4% max on flat land, 6% max in mountainous terrain
 * - Supports bridge spanning across deep valleys/gorges when endpoint deck grade is within limit
 */

export const ROAD_GRADE_STANDARDS = {
  road_expressway:        { flat: 4.0, mountain: 6.0 },
  road_expressway_oneway: { flat: 4.5, mountain: 7.0 },
  road_national:          { flat: 5.0, mountain: 8.0 },
  road_local:             { flat: 7.0, mountain: 10.0 },
  road_major:             { flat: 10.0, mountain: 12.0 },
  rail_hsr:               { flat: 3.5, mountain: 3.5 },
  rail_double:            { flat: 4.0, mountain: 4.0 },
  rail_single:            { flat: 4.0, mountain: 4.0 },
  rail_subway:            { flat: 4.0, mountain: 4.0 }
};

export const ROAD_DECK_WIDTHS = {
  road_expressway: 12,
  road_expressway_oneway: 7.5,
  road_national: 9.5,
  road_local: 7.5,
  road_major: 5.5,
  rail_hsr: 6,
  rail_double: 5.5,
  rail_single: 5,
  rail_subway: 6
};

export function getRoadGradeLimit(typeId, maxRelElev = 0) {
  const std = ROAD_GRADE_STANDARDS[typeId];
  if (!std) return { limit: 100, flat: 100, mountain: 100, isMountain: false };
  const isMountain = maxRelElev >= 55;
  return {
    limit: isMountain ? std.mountain : std.flat,
    flat: std.flat,
    mountain: std.mountain,
    isMountain
  };
}

export function evaluateRoadSegmentGrade(terrain, typeId, p1, p2, options = {}) {
  const {
    gradeLimitEnabled = true,
    isTunnel = false,
    startElev = null,
    endElev = null
  } = options;
  const std = ROAD_GRADE_STANDARDS[typeId];
  if (!std || !terrain || !p1 || !p2) {
    return { allowed: true, blocked: false, gradePct: 0, effectiveGradePct: 0, maxGrade: 100, needsBridge: false, bridgeSpan: null };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const pxLen = Math.hypot(dx, dy);
  if (pxLen < 4) {
    return { allowed: true, blocked: false, gradePct: 0, effectiveGradePct: 0, maxGrade: std.flat, needsBridge: false, bridgeSpan: null };
  }

  if (isTunnel) {
    return { allowed: true, blocked: false, gradePct: 0, effectiveGradePct: 0, maxGrade: std.mountain, needsBridge: false, bridgeSpan: null, isTunnel: true };
  }

  const mPerPx = 1000 / Math.max(1, terrain.pxPerKm);
  const horizM = Math.max(1, pxLen * mPerPx);
  const e1 =
    startElev != null && startElev !== '' && Number.isFinite(Number(startElev))
      ? Number(startElev)
      : terrain.sampleElevation(p1.x, p1.y);
  const e2 =
    endElev != null && endElev !== '' && Number.isFinite(Number(endElev))
      ? Number(endElev)
      : terrain.sampleElevation(p2.x, p2.y);
  const deckGradePct = (Math.abs(e2 - e1) / horizM) * 100;

  const samples = Math.max(10, Math.min(64, Math.ceil(pxLen / 10)));
  const segStepM = horizM / samples;

  let maxGroundE = Math.max(e1, e2);
  let maxPeakT = e1 >= e2 ? 0 : 1;
  let maxSag = 0;
  let maxBump = 0;
  let maxLocalSlope = 0;
  let prevGround = e1;

  // Track deepest continuous valley sag span (deck above ground by >= 6m)
  let inSag = false;
  let curStart = 0;
  let bestSpan = null;
  let bestSpanPeakSag = 0;
  let curPeakSag = 0;

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = p1.x + dx * t;
    const y = p1.y + dy * t;
    const groundE = terrain.sampleElevation(x, y);
    const deckE = e1 + (e2 - e1) * t;
    const sag = deckE - groundE;
    const bump = groundE - deckE;

    if (groundE > maxGroundE) {
      maxGroundE = groundE;
      maxPeakT = t;
    }
    if (sag > maxSag) maxSag = sag;
    if (bump > maxBump) maxBump = bump;

    if (i > 0) {
      const localSlope = (Math.abs(groundE - prevGround) / segStepM) * 100;
      if (localSlope > maxLocalSlope) maxLocalSlope = localSlope;
    }
    prevGround = groundE;

    if (sag >= 6) {
      if (!inSag) {
        inSag = true;
        curStart = t;
        curPeakSag = sag;
      } else if (sag > curPeakSag) {
        curPeakSag = sag;
      }
    } else if (inSag) {
      inSag = false;
      if (curPeakSag > bestSpanPeakSag) {
        bestSpanPeakSag = curPeakSag;
        bestSpan = [curStart, t];
      }
    }
  }
  if (inSag && curPeakSag > bestSpanPeakSag) {
    bestSpanPeakSag = curPeakSag;
    bestSpan = [curStart, 1];
  }

  const maxRelElev = maxGroundE - terrain.seaLevel;
  const { limit: maxGrade, isMountain } = getRoadGradeLimit(typeId, maxRelElev);

  // If terrain forms a protruding mountain ridge above the straight deck line, calculate climb grade to the peak
  let effectiveGradePct = deckGradePct;
  if (maxBump >= 8 && maxPeakT > 0.05 && maxPeakT < 0.95) {
    const distToPeak1 = Math.max(1, maxPeakT * horizM);
    const distToPeak2 = Math.max(1, (1 - maxPeakT) * horizM);
    const climb1 = ((maxGroundE - e1) / distToPeak1) * 100;
    const climb2 = ((maxGroundE - e2) / distToPeak2) * 100;
    effectiveGradePct = Math.max(deckGradePct, climb1, climb2);
  }

  const blocked = !!gradeLimitEnabled && effectiveGradePct > maxGrade + 0.05;
  const allowed = !blocked;

  // Determine whether a viaduct/bridge should span a deep valley or steep drop
  let needsBridge = false;
  let bridgeSpan = null;
  const deckOkForBridge = deckGradePct <= maxGrade * (gradeLimitEnabled ? 1.05 : 1.5);
  if (allowed && deckOkForBridge && bestSpan && maxBump < 12 && (maxSag >= 12 || (maxSag >= 8 && maxLocalSlope > maxGrade * 1.4))) {
    const spanPx = (bestSpan[1] - bestSpan[0]) * pxLen;
    if (spanPx >= 12) {
      needsBridge = true;
      const midT = (bestSpan[0] + bestSpan[1]) * 0.5;
      bridgeSpan = {
        x: Math.round(p1.x + dx * midT),
        y: Math.round(p1.y + dy * midT),
        length: Math.max(18, Math.min(120, Math.round(spanPx + 8))),
        width: ROAD_DECK_WIDTHS[typeId] || 8,
        angleRad: Math.atan2(dy, dx),
        maxSag: Math.round(maxSag)
      };
    }
  }

  return {
    allowed,
    blocked,
    gradePct: Number(deckGradePct.toFixed(1)),
    effectiveGradePct: Number(effectiveGradePct.toFixed(1)),
    maxGrade,
    isMountain,
    needsBridge,
    bridgeSpan,
    maxSag: Math.round(maxSag),
    maxBump: Math.round(maxBump)
  };
}

function sampleCurvePointAt(dense, cum, target) {
  const maxS = cum[cum.length - 1] || 0;
  const clamped = Math.max(0, Math.min(maxS, target));
  for (let i = 0; i < cum.length - 1; i++) {
    if (clamped <= cum[i + 1] || i === cum.length - 2) {
      const span = cum[i + 1] - cum[i];
      const t = span > 1e-6 ? Math.max(0, Math.min(1, (clamped - cum[i]) / span)) : 0;
      return {
        x: dense[i].x + (dense[i + 1].x - dense[i].x) * t,
        y: dense[i].y + (dense[i + 1].y - dense[i].y) * t
      };
    }
  }
  return dense[dense.length - 1];
}

/**
 * Evaluate terrain grade along a finished (or previewed) curved road polyline
 * and return normalized [t0, t1] spans where ground grade exceeds allowed road limit.
 */
export function evaluateRoadGradeSpans(terrain, roadFeature, dense, cum) {
  if (!terrain || !roadFeature || !ROAD_GRADE_STANDARDS[roadFeature.type] || roadFeature.props?.tunnel || roadFeature.props?.skipGradeWarning) {
    return { maxGradePct: 0, limitPct: 100, steepSpans: [] };
  }
  const totalLen = cum[cum.length - 1] || 0;
  if (totalLen < 12) return { maxGradePct: 0, limitPct: 100, steepSpans: [] };

  const bridges = Array.isArray(roadFeature.props?.bridgeSpans) ? roadFeature.props.bridgeSpans : [];
  const stepPx = Math.max(18, Math.min(34, totalLen / 8));
  const steps = Math.max(4, Math.ceil(totalLen / stepPx));
  const mPerPx = 1000 / Math.max(1, terrain.pxPerKm);

  const rawSteep = [];
  let maxGradePct = 0;
  let refLimit = ROAD_GRADE_STANDARDS[roadFeature.type].flat;

  let prevPt = sampleCurvePointAt(dense, cum, 0);
  let prevE = terrain.sampleElevation(prevPt.x, prevPt.y);

  for (let i = 1; i <= steps; i++) {
    const t0 = (i - 1) / steps;
    const t1 = i / steps;
    const s0 = t0 * totalLen;
    const s1 = t1 * totalLen;
    const curPt = sampleCurvePointAt(dense, cum, s1);
    const curE = terrain.sampleElevation(curPt.x, curPt.y);

    const tMid = (t0 + t1) * 0.5;
    const insideBridge = bridges.some((sp) => tMid >= sp.t0 - 0.01 && tMid <= sp.t1 + 0.01);

    if (!insideBridge) {
      const distM = Math.max(1, (s1 - s0) * mPerPx);
      const pct = (Math.abs(curE - prevE) / distM) * 100;
      const maxRelElev = Math.max(prevE, curE) - terrain.seaLevel;
      const { limit } = getRoadGradeLimit(roadFeature.type, maxRelElev);
      if (pct > limit + 0.05) {
        if (pct > maxGradePct) {
          maxGradePct = pct;
          refLimit = limit;
        }
        rawSteep.push({ t0, t1, maxPct: pct, limit });
      }
    }

    prevPt = curPt;
    prevE = curE;
  }

  // Merge adjacent / closely spaced steep intervals cleanly
  const steepSpans = [];
  for (const seg of rawSteep) {
    const last = steepSpans[steepSpans.length - 1];
    if (last && seg.t0 - last.t1 <= 0.055) {
      last.t1 = seg.t1;
      last.maxPct = Math.max(last.maxPct, seg.maxPct);
      last.limit = Math.min(last.limit, seg.limit);
    } else {
      steepSpans.push({ ...seg });
    }
  }

  return {
    maxGradePct: Number(maxGradePct.toFixed(1)),
    limitPct: refLimit,
    steepSpans: steepSpans.map((sp) => ({
      t0: Number(Math.max(0, sp.t0).toFixed(4)),
      t1: Number(Math.min(1, sp.t1).toFixed(4)),
      maxPct: Number(sp.maxPct.toFixed(1)),
      limit: sp.limit
    }))
  };
}

export function mergeBridgeSpans(existing = [], additions = []) {
  const all = [...existing, ...additions]
    .filter((sp) => sp && Number.isFinite(sp.t0) && Number.isFinite(sp.t1) && sp.t1 > sp.t0)
    .map((sp) => ({
      t0: Math.max(0, sp.t0),
      t1: Math.min(1, sp.t1),
      ...(sp.overpass ? { overpass: true } : {})
    }))
    .sort((a, b) => a.t0 - b.t0);
  const out = [];
  for (const sp of all) {
    const prev = out[out.length - 1];
    if (prev && sp.t0 - prev.t1 <= 0.03) {
      prev.t1 = Math.max(prev.t1, sp.t1);
      if (sp.overpass) prev.overpass = true;
    } else {
      out.push({ ...sp });
    }
  }
  return out;
}
