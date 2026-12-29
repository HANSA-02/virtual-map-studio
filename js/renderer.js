/**
 * Realistic Korean Cartographic Map Renderer
 * Multi-pass road casings, railways with ties, contours with oriented elevation labels,
 * dynamic water/coastlines, buildings, zones, boundaries, symbols, and halo typography.
 */

import { drawPointSymbol } from './catalog.js?v=26';
import { t } from './i18n.js?v=26';
import { traceLocalBuildingPath } from './buildingGeometry.js?v=5';
import { evaluateRoadGradeSpans } from './grade.js?v=17';

const ROAD_HIERARCHY = {
  road_major: 1,
  road_local: 2,
  road_national: 3,
  road_expressway_oneway: 3.5,
  road_expressway: 4
};

const ROAD_STYLES = {
  road_expressway:        { outer: '#c25909', outerW: 11, inner: '#fde047', innerW: 7, center: '#d97706', centerW: 1.2 },
  road_expressway_oneway: { outer: '#c25909', outerW: 6.2, inner: '#fde047', innerW: 3.6, center: null, centerW: 0 },
  road_national:          { outer: '#d9530f', outerW: 8.5, inner: '#fed7aa', innerW: 5.2, center: null, centerW: 0 },
  road_local:             { outer: '#c97a16', outerW: 6.5, inner: '#fef3c7', innerW: 3.8, center: null, centerW: 0 },
  road_major:             { outer: '#7b8798', outerW: 4.5, inner: '#ffffff', innerW: 2.6, center: null, centerW: 0 }
};

/**
 * Trace either straight polyline or smooth Catmull-Rom spline through points.
 */
export function tracePolyline(ctx, pts, smooth = true, closed = false) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);

  if (!smooth || pts.length === 2) {
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    if (closed) ctx.closePath();
    return;
  }

  // Catmull-Rom converted to cubic Bezier segments
  const n = pts.length;
  const tension = 0.5;
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const cp1x = closed || i > 0 ? p1.x + ((p2.x - p0.x) * tension) / 3 : p1.x + ((p2.x - p1.x) * tension) / 3;
    const cp1y = closed || i > 0 ? p1.y + ((p2.y - p0.y) * tension) / 3 : p1.y + ((p2.y - p1.y) * tension) / 3;
    const cp2x = closed || i < n - 2 ? p2.x - ((p3.x - p1.x) * tension) / 3 : p2.x - ((p2.x - p1.x) * tension) / 3;
    const cp2y = closed || i < n - 2 ? p2.y - ((p3.y - p1.y) * tension) / 3 : p2.y - ((p2.y - p1.y) * tension) / 3;

    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }
  if (closed) ctx.closePath();
}

/**
 * Flatten a straight or Catmull-Rom smoothed polyline into dense points for accurate curve snapping.
 */
export function flattenCurvePoints(pts, smooth = true, stepsPerSeg = 18) {
  if (!pts || pts.length < 2) return pts || [];
  if (!smooth || pts.length === 2) return pts;

  const out = [pts[0]];
  const n = pts.length;
  const tension = 0.5;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];

    const cp1x = i > 0 ? p1.x + ((p2.x - p0.x) * tension) / 3 : p1.x + ((p2.x - p1.x) * tension) / 3;
    const cp1y = i > 0 ? p1.y + ((p2.y - p0.y) * tension) / 3 : p1.y + ((p2.y - p1.y) * tension) / 3;
    const cp2x = i < n - 2 ? p2.x - ((p3.x - p1.x) * tension) / 3 : p2.x - ((p2.x - p1.x) * tension) / 3;
    const cp2y = i < n - 2 ? p2.y - ((p3.y - p1.y) * tension) / 3 : p2.y - ((p2.y - p1.y) * tension) / 3;

    for (let s = 1; s <= stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const mt = 1 - t;
      const x = mt * mt * mt * p1.x + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * p2.x;
      const y = mt * mt * mt * p1.y + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * p2.y;
      out.push({ x, y });
    }
  }
  return out;
}

/**
 * Sample points evenly along a polyline (used for railway ties, wall crenellations, pipes, shields)
 */
function samplePolyline(pts, spacing, initialOffset = spacing * 0.5) {
  const samples = [];
  if (!pts || pts.length < 2) return samples;
  let accum = initialOffset;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1e-4) continue;
    const angle = Math.atan2(dy, dx);

    let dist = accum;
    while (dist <= segLen) {
      const t = dist / segLen;
      samples.push({
        x: a.x + dx * t,
        y: a.y + dy * t,
        angle
      });
      dist += spacing;
    }
    accum = dist - segLen;
  }
  return samples;
}

function getPolylineMidpoint(pts) {
  if (!pts || pts.length === 0) return { x: 0, y: 0, angle: 0 };
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, angle: 0 };
  let total = 0;
  const lens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lens.push(l);
    total += l;
  }
  let target = total * 0.5;
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const t = lens[i] > 0 ? target / lens[i] : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }
    target -= lens[i];
  }
  return { x: pts[0].x, y: pts[0].y, angle: 0 };
}

function getPolygonCentroid(pts) {
  if (!pts || pts.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

export function renderMapScene(ctx, state, viewportInfo) {
  const { width, height, panX, panY, zoom, isExport = false } = viewportInfo;
  const { terrain, features, layers, selectedId, activeDraw, hoverWorld, brushCursor, activeTool } = state;

  terrain.ensureCache();
  const worldW = terrain.worldW;
  const worldH = terrain.worldH;

  ctx.save();
  // Outer drafting board background
  if (!isExport) {
    ctx.fillStyle = '#cfd8e4';
    ctx.fillRect(0, 0, width, height);
  }

  // Transform into World Space
  ctx.translate(panX, panY);
  ctx.scale(zoom, zoom);

  const biomeStyle = typeof terrain.getBiomeStyle === 'function' ? terrain.getBiomeStyle() : null;
  const paperFill = biomeStyle?.paperFill || '#fcfcf7';

  // Paper Sheet Drop Shadow & Base Map ("백지도" / biome tint)
  if (!isExport) {
    ctx.save();
    ctx.shadowColor = 'rgba(18, 32, 56, 0.22)';
    ctx.shadowBlur = 18 / zoom;
    ctx.shadowOffsetY = 4 / zoom;
    ctx.fillStyle = paperFill;
    ctx.fillRect(0, 0, worldW, worldH);
    ctx.restore();
  } else {
    ctx.fillStyle = paperFill;
    ctx.fillRect(0, 0, worldW, worldH);
  }

  // Clip everything inside the map sheet
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, worldW, worldH);
  ctx.clip();

  // 1. Adaptive km Coordinate Grid (도엽 격자)
  if (layers.grid) {
    drawCoordinateGrid(ctx, terrain);
  }

  // 2. Terrain Water & Coastline
  if (layers.terrain) {
    ctx.drawImage(terrain.waterCanvas, 0, 0, worldW, worldH);
    drawCoastlineStrokes(ctx, terrain.coastlines, biomeStyle);
  }

  // 3. Hand-drawn Zone Polygons & Water Polygons
  if (layers.zones) {
    for (const f of features) {
      if (f.kind === 'polygon') {
        drawZoneFeature(ctx, f, state);
      }
    }
  }

  // 3.5 Underground Tunnels (터널 - 등고선과 지상 도로 아래에 점선·갱구로 표현)
  if (layers.roads) {
    drawAllTunnels(ctx, features);
  }

  // 4. Topographic Contour Lines (등고선)
  if (layers.contours) {
    drawTerrainContours(ctx, terrain.contours, biomeStyle);
    // Manual contour lines
    for (const f of features) {
      if (f.type === 'manual_contour') {
        drawManualContour(ctx, f);
      }
    }
  }

  // 5. Rivers & Canals (하천 · 운하 - 해안선을 만나는 구간은 바다 밖으로 삐져나오지 않도록 자동 클리핑)
  if (layers.terrain) {
    drawAllWaterways(ctx, features, terrain, viewportInfo);
  }

  // 6. Buildings (건물 · 단지)
  if (layers.buildings) {
    for (const f of features) {
      if (f.kind === 'building') {
        drawBuildingFeature(ctx, f);
      }
    }
  }

  // 7. Layered Multi-Pass Roads, Railways & Overpasses (층위별 도로·철도 - 동일 층위 합류, 상위 층위 입체 교차)
  if (layers.roads) {
    drawSurfaceTransportation(ctx, features);
    for (const f of features) {
      if (f.type === 'levee' || f.type === 'wall' || f.type === 'route_air' || f.type === 'route_sea' || f.type === 'pipe_oil' || f.type === 'pipe_gas') {
        drawSpecialLine(ctx, f);
      }
    }
  }

  // 8. Administrative Boundaries (행정 경계)
  if (layers.boundaries) {
    for (const f of features) {
      if (f.type && f.type.startsWith('bound_')) {
        drawBoundary(ctx, f);
      }
    }
  }

  // 9. Point Symbols & Labels (기호 · 지명)
  if (layers.symbols) {
    for (const f of features) {
      if (f.kind === 'point') {
        drawPointFeature(ctx, f);
      }
    }
    for (const f of features) {
      if (f.kind === 'label') {
        drawLabelFeature(ctx, f);
      }
    }
  }

  // 10. Interactive Editor Overlays (steep grade warnings, selection, rubber-band drawing, brush ring)
  if (!isExport) {
    if (layers.roads && state.gradeLimitEnabled) {
      drawSteepRoadWarnings(ctx, features, terrain, zoom);
    }

    const selList = state.selectedIds?.length ? state.selectedIds : selectedId ? [selectedId] : [];
    const showHandles = selList.length === 1;
    for (const id of selList) {
      const sel = features.find((f) => f.id === id);
      if (sel) drawSelectionHighlight(ctx, sel, zoom, showHandles);
    }

    if (activeDraw) {
      drawActivePreview(ctx, activeDraw, hoverWorld, zoom, state.gradeCheck);
    }

    if (state.hoverSnap && (activeTool === 'sym_station' || activeTool === 'sym_bridge')) {
      const snap = state.hoverSnap;
      ctx.save();
      ctx.beginPath();
      ctx.arc(snap.x, snap.y, 9 / zoom, 0, Math.PI * 2);
      ctx.strokeStyle = snap.color || (activeTool === 'sym_bridge' ? '#0284c7' : '#9333ea');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2.5 / zoom;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (state.hoverEndpointSnap) {
      const ep = state.hoverEndpointSnap;
      const isConnect = !!ep.isCrossType || !!activeDraw;
      const ringCol = isConnect ? '#0284c7' : '#16a34a';
      const fillCol = isConnect ? 'rgba(2, 132, 199, 0.22)' : 'rgba(22, 163, 74, 0.22)';
      const txtCol = isConnect ? '#0369a1' : '#15803d';
      ctx.save();
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 9 / zoom, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 2.4 / zoom;
      ctx.fill();
      ctx.stroke();

      const contText = isConnect ? t('connectSnapLabel') : t('continueVerb');
      ctx.font = `bold ${11 / zoom}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3 / zoom;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeText(contText, ep.x, ep.y - 12 / zoom);
      ctx.fillStyle = txtCol;
      ctx.fillText(contText, ep.x, ep.y - 12 / zoom);
      ctx.restore();
    }

    if (brushCursor && (activeTool === 'terrain-up' || activeTool === 'terrain-down' || activeTool === 'eraser')) {
      const strokeCol =
        activeTool === 'terrain-up'
          ? 'rgba(221, 115, 44, 0.9)'
          : activeTool === 'terrain-down'
          ? 'rgba(47, 102, 190, 0.9)'
          : 'rgba(220, 38, 38, 0.9)';
      const fillCol =
        activeTool === 'terrain-up'
          ? 'rgba(221, 115, 44, 0.14)'
          : activeTool === 'terrain-down'
          ? 'rgba(47, 102, 190, 0.14)'
          : 'rgba(220, 38, 38, 0.12)';

      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.fillStyle = fillCol;
      ctx.lineWidth = 2 / zoom;

      const shape = activeTool === 'eraser' ? 'circle' : brushCursor.shape || 'circle';
      if (shape === 'line' && state.terrainLineStart) {
        const st = state.terrainLineStart;
        ctx.beginPath();
        ctx.lineCap = 'round';
        ctx.lineWidth = brushCursor.radius * 2;
        ctx.strokeStyle = fillCol;
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(brushCursor.x, brushCursor.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.setLineDash([7 / zoom, 5 / zoom]);
        ctx.lineWidth = 2 / zoom;
        ctx.strokeStyle = strokeCol;
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(brushCursor.x, brushCursor.y);
        ctx.stroke();
      } else if (shape === 'ellipse') {
        const aspect = Math.max(1.2, Math.min(4.5, brushCursor.aspect || 2.4));
        const rx = brushCursor.radius * 1.35;
        const ry = rx / aspect;
        const rad = ((brushCursor.angle || 0) * Math.PI) / 180;
        ctx.beginPath();
        ctx.ellipse(brushCursor.x, brushCursor.y, rx, ry, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(brushCursor.x, brushCursor.y, brushCursor.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore(); // End map sheet clip

  // Crisp map sheet neatline border
  ctx.strokeStyle = '#607391';
  ctx.lineWidth = 1.5 / zoom;
  ctx.strokeRect(0, 0, worldW, worldH);

  ctx.restore();
}

function drawCoordinateGrid(ctx, terrain) {
  const worldW = terrain.worldW;
  const worldH = terrain.worldH;
  const pxPerKm = terrain.pxPerKm;
  const maxKm = Math.max(terrain.widthKm, terrain.heightKm);

  // Pick a clean grid interval in km so there are ~6 to 15 grid divisions across the sheet
  const candidates = [0.25, 0.5, 1, 2, 5, 10, 20, 50];
  let gridKm = 1;
  for (const c of candidates) {
    if (maxKm / c <= 16) {
      gridKm = c;
      break;
    }
  }
  const step = gridKm * pxPerKm;

  ctx.save();
  ctx.strokeStyle = 'rgba(130, 152, 180, 0.25)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let x = step; x < worldW - 1; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, worldH);
  }
  for (let y = step; y < worldH - 1; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(worldW, y);
  }
  ctx.stroke();

  // Subtle crosshairs at intersections
  ctx.strokeStyle = 'rgba(95, 120, 155, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < worldW - 1; x += step) {
    for (let y = step; y < worldH - 1; y += step) {
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
    }
  }
  ctx.stroke();

  // Subtle km coordinate ticks along top & left margin
  ctx.font = '600 10px sans-serif';
  ctx.fillStyle = 'rgba(71, 85, 105, 0.65)';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (let k = 1; k * step < worldW - 20; k++) {
    const val = +(k * gridKm).toFixed(2);
    ctx.fillText(`${val}km`, k * step, 6);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let k = 1; k * step < worldH - 20; k++) {
    const val = +(k * gridKm).toFixed(2);
    ctx.fillText(`${val}km`, 6, k * step);
  }
  ctx.restore();
}

function drawCoastlineStrokes(ctx, polylines, biomeStyle = null) {
  if (!polylines || polylines.length === 0) return;
  ctx.save();
  ctx.strokeStyle = biomeStyle?.coastStroke || '#2d6fa6';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const line of polylines) {
    if (line.length < 2) continue;
    ctx.moveTo(line[0].x, line[0].y);
    for (let i = 1; i < line.length; i++) {
      ctx.lineTo(line[i].x, line[i].y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawTerrainContours(ctx, contours, biomeStyle = null) {
  if (!contours || contours.length === 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Pass 1: Intermediate contours (주곡선)
  ctx.strokeStyle = biomeStyle?.contourStroke || '#8db88b';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (const c of contours) {
    if (c.isIndex) continue;
    for (const line of c.polylines) {
      if (line.length < 2) continue;
      ctx.moveTo(line[0].x, line[0].y);
      for (let i = 1; i < line.length; i++) {
        ctx.lineTo(line[i].x, line[i].y);
      }
    }
  }
  ctx.stroke();

  // Pass 2: Index contours (계곡선) + Elevation Labels
  ctx.strokeStyle = biomeStyle?.indexContourStroke || '#5a8e58';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const c of contours) {
    if (!c.isIndex) continue;
    for (const line of c.polylines) {
      if (line.length < 2) continue;
      ctx.moveTo(line[0].x, line[0].y);
      for (let i = 1; i < line.length; i++) {
        ctx.lineTo(line[i].x, line[i].y);
      }
    }
  }
  ctx.stroke();

  // Index contour elevation numbers (like 100, 150, 200 in Images 2 & 3)
  ctx.font = '600 10px "Pretendard", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of contours) {
    if (!c.isIndex) continue;
    for (const line of c.polylines) {
      if (line.length < 18) continue;
      const midIdx = Math.floor(line.length / 2);
      const p1 = line[Math.max(0, midIdx - 2)];
      const p2 = line[Math.min(line.length - 1, midIdx + 2)];
      const pt = line[midIdx];
      let angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(angle);
      const label = `${Math.round(c.level)}`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#fcfcf7';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = '#477645';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawManualContour(ctx, f) {
  if (!f.points || f.points.length < 2) return;
  ctx.save();
  const isIndex = f.props?.indexContour !== false;
  ctx.strokeStyle = isIndex ? '#5a8e58' : '#8db88b';
  ctx.lineWidth = isIndex ? 1.6 : 0.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePolyline(ctx, f.points, f.props?.smooth !== false, false);
  ctx.stroke();

  if (isIndex && f.props?.elevation != null && f.props.elevation !== '') {
    const mid = getPolylineMidpoint(f.points);
    let ang = mid.angle;
    if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    ctx.translate(mid.x, mid.y);
    ctx.rotate(ang);
    ctx.font = '600 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#fcfcf7';
    ctx.strokeText(String(f.props.elevation), 0, 0);
    ctx.fillStyle = '#477645';
    ctx.fillText(String(f.props.elevation), 0, 0);
  }
  ctx.restore();
}

function drawZoneFeature(ctx, f, state = null) {
  if (!f.points || f.points.length < 3) return;
  const hideColor = !!f.props?.hideColor || !!state?.hiddenZoneColors?.[f.type];
  ctx.save();
  tracePolyline(ctx, f.points, false, true);

  if (!hideColor) {
    switch (f.type) {
      case 'zone_urban':
        ctx.fillStyle = 'rgba(247, 206, 224, 0.42)';
        ctx.fill();
        ctx.strokeStyle = '#e06299';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      case 'zone_apartment':
        ctx.fillStyle = 'rgba(196, 139, 82, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#c48b52';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        break;
      case 'zone_housing':
        ctx.fillStyle = 'rgba(255, 204, 153, 0.38)';
        ctx.fill();
        ctx.strokeStyle = '#d99b52';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        break;
      case 'zone_commercial':
        ctx.fillStyle = 'rgba(83, 87, 181, 0.24)';
        ctx.fill();
        ctx.strokeStyle = '#5357b5';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        break;
      case 'zone_water':
      ctx.fillStyle = '#bce2f7';
      ctx.fill();
      ctx.strokeStyle = '#2d6fa6';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    case 'zone_natpark':
      ctx.fillStyle = 'rgba(253, 186, 116, 0.22)';
      ctx.fill();
      ctx.setLineDash([7, 4]);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    case 'zone_greenbelt':
      ctx.fillStyle = 'rgba(134, 239, 172, 0.25)';
      ctx.fill();
      ctx.setLineDash([7, 4]);
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    case 'zone_park':
      ctx.fillStyle = 'rgba(176, 224, 152, 0.44)';
      ctx.fill();
      ctx.strokeStyle = '#5c9c4a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    case 'zone_wetland': {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.clip();
      // Draw marsh grass dashes inside
      const xs = f.points.map((p) => p.x);
      const ys = f.points.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = minY + 10; y < maxY; y += 16) {
        const shift = ((y / 16) % 2) * 12;
        for (let x = minX + shift; x < maxX; x += 26) {
          ctx.moveTo(x - 6, y);
          ctx.lineTo(x + 6, y);
          ctx.moveTo(x - 3, y - 3);
          ctx.lineTo(x + 3, y - 3);
        }
      }
      ctx.stroke();
      break;
    }
    case 'zone_desert': {
      ctx.fillStyle = 'rgba(253, 230, 138, 0.32)';
      ctx.fill();
      ctx.clip();
      const xs = f.points.map((p) => p.x);
      const ys = f.points.map((p) => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      ctx.fillStyle = '#92400e';
      for (let y = minY + 6; y < maxY; y += 12) {
        const shift = ((y / 12) % 2) * 6;
        for (let x = minX + shift; x < maxX; x += 14) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
      break;
    }
    case 'zone_glacier':
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
      case 'zone_coral':
        ctx.fillStyle = 'rgba(254, 205, 211, 0.28)';
        ctx.fill();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
    }
  }

  // Always draw forest tree symbols clipped inside Neighborhood Park polygons
  if (f.type === 'zone_park') {
    ctx.save();
    tracePolyline(ctx, f.points, false, true);
    ctx.clip();
    const xs = f.points.map((p) => p.x);
    const ys = f.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const stepX = 34;
    const stepY = 28;
    const startCol = Math.floor(minX / stepX);
    const endCol = Math.ceil(maxX / stepX);
    const startRow = Math.floor(minY / stepY);
    const endRow = Math.ceil(maxY / stepY);

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        const h1 = Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1;
        const h2 = Math.abs(Math.sin(col * 39.346 + row * 11.135) * 24634.6345) % 1;
        if (h1 < 0.22) continue;
        const tx = col * stepX + (row % 2 ? stepX * 0.5 : 0) + (h1 - 0.5) * 14;
        const ty = row * stepY + (h2 - 0.5) * 10;

        ctx.fillStyle = 'rgba(63, 125, 52, 0.55)';
        ctx.strokeStyle = 'rgba(46, 98, 37, 0.65)';
        ctx.lineWidth = 0.8;
        if (h2 < 0.52) {
          ctx.beginPath();
          ctx.arc(tx, ty - 2.5, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillRect(tx - 0.8, ty + 1.5, 1.6, 3.2);
        } else {
          ctx.beginPath();
          ctx.moveTo(tx, ty - 7.2);
          ctx.lineTo(tx + 4.3, ty - 0.8);
          ctx.lineTo(tx + 1.8, ty - 0.8);
          ctx.lineTo(tx + 4.8, ty + 3.2);
          ctx.lineTo(tx - 4.8, ty + 3.2);
          ctx.lineTo(tx - 1.8, ty - 0.8);
          ctx.lineTo(tx - 4.3, ty - 0.8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillRect(tx - 0.8, ty + 3.2, 1.6, 2.4);
        }
      }
    }
    ctx.restore();
  }

  ctx.setLineDash([]);
  // Optional centered zone label
  if (f.props?.label) {
    const c = getPolygonCentroid(f.points);
    drawHaloText(
      ctx,
      f.props.label,
      c.x,
      c.y,
      f.type === 'zone_water' ? '#16669c' : '#334155',
      13,
      f.type === 'zone_water' ? 'italic 700' : '600'
    );
  }
  ctx.restore();
}

let _waterwayScratch = null;

function drawWaterwayStroke(ctx, f) {
  if (!f.points || f.points.length < 2) return;
  ctx.save();
  const w = Number(f.props?.width) || 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (f.type === 'river') {
    if (w >= 4) {
      ctx.strokeStyle = '#2d6fa6';
      ctx.lineWidth = w + 1.4;
      tracePolyline(ctx, f.points, f.props?.smooth !== false, false);
      ctx.stroke();
      ctx.strokeStyle = '#9dd5f7';
      ctx.lineWidth = w - 0.6;
      tracePolyline(ctx, f.points, f.props?.smooth !== false, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#2e86c1';
      ctx.lineWidth = w;
      tracePolyline(ctx, f.points, f.props?.smooth !== false, false);
      ctx.stroke();
    }
  } else if (f.type === 'canal') {
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.6;
    tracePolyline(ctx, f.points, f.props?.smooth !== false, false);
    ctx.stroke();
    const samples = samplePolyline(f.points, 12);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const s of samples) {
      const nx = -Math.sin(s.angle) * 4;
      const ny = Math.cos(s.angle) * 4;
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + nx, s.y + ny);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawAllWaterways(ctx, features, terrain, viewportInfo) {
  const waterways = features.filter((f) => (f.type === 'river' || f.type === 'canal') && f.points?.length >= 2);
  if (waterways.length === 0) return;

  const hasCoastMask =
    typeof document !== 'undefined' &&
    terrain?.coastlines?.length > 0 &&
    terrain?.seaMaskCanvas &&
    ctx.canvas;

  if (hasCoastMask) {
    const cw = Math.max(1, ctx.canvas.width);
    const ch = Math.max(1, ctx.canvas.height);
    if (!_waterwayScratch) _waterwayScratch = document.createElement('canvas');
    if (_waterwayScratch.width !== cw || _waterwayScratch.height !== ch) {
      _waterwayScratch.width = cw;
      _waterwayScratch.height = ch;
    }
    const sctx = _waterwayScratch.getContext('2d');
    const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    sctx.save();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, cw, ch);
    if (m) {
      sctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
    } else {
      const { panX, panY, zoom } = viewportInfo;
      sctx.translate(panX, panY);
      sctx.scale(zoom, zoom);
    }

    for (const f of waterways) {
      drawWaterwayStroke(sctx, f);
    }

    // Clip off any river pixels extending past the coastline into sea/water
    sctx.globalCompositeOperation = 'destination-out';
    sctx.drawImage(terrain.seaMaskCanvas, 0, 0, terrain.worldW, terrain.worldH);
    sctx.restore();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(_waterwayScratch, 0, 0);
    ctx.restore();
  } else {
    for (const f of waterways) {
      drawWaterwayStroke(ctx, f);
    }
  }

  for (const f of waterways) {
    if (f.props?.label) {
      const mid = getPolylineMidpoint(f.points);
      drawHaloText(ctx, f.props.label, mid.x, mid.y - 10, '#16669c', getRoadLabelFontSize(f, 11.5), 'italic 600');
    }
  }
}

function drawBuildingFeature(ctx, f) {
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.props?.rotation) ctx.rotate((Number(f.props.rotation) * Math.PI) / 180);
  traceLocalBuildingPath(ctx, f);
  ctx.fillStyle = '#4f5a69';
  ctx.strokeStyle = '#2c3440';
  ctx.lineWidth = 0.9;
  ctx.fill('evenodd');
  ctx.stroke();
  ctx.restore();

  if (f.props?.label) {
    drawHaloText(ctx, f.props.label, f.x, f.y + (f.h || 14) / 2 + 10, '#1f2937', 10.5, '600');
  }
}

function buildOffsetPolylines(pts, offset) {
  const left = [];
  const right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy * offset;
    const ny = dx * offset;
    left.push({ x: pts[i].x + nx, y: pts[i].y + ny });
    right.push({ x: pts[i].x - nx, y: pts[i].y - ny });
  }
  return { left, right };
}

function traceDensePoints(ctx, pts) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

function drawTunnelPortal(ctx, x, y, outwardAngle, halfSpan, strokeColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(outwardAngle);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const flare = Math.min(4.5, Math.max(2.5, halfSpan * 0.55));
  ctx.beginPath();
  ctx.moveTo(flare, -(halfSpan + 2.6));
  ctx.lineTo(0, -halfSpan);
  ctx.quadraticCurveTo(-2.2, 0, 0, halfSpan);
  ctx.lineTo(flare, halfSpan + 2.6);
  ctx.stroke();
  ctx.restore();
}

function drawTunnelSegment(ctx, f, dense, showDecorations = true) {
  if (dense.length < 2) return;
  const st = ROAD_STYLES[f.type];
  const isUnopened = !!f.props?.unopened;
  const halfW = st ? st.outerW * 0.46 : f.type === 'rail_single' ? 2.4 : 2.8;
  const { left, right } = buildOffsetPolylines(dense, halfW);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  if (isUnopened) ctx.globalAlpha = 0.72;

  ctx.strokeStyle = 'rgba(252, 252, 247, 0.56)';
  ctx.lineWidth = halfW * 1.9;
  traceDensePoints(ctx, dense);
  ctx.stroke();

  const wallColor = st ? '#334155' : f.type === 'rail_subway' ? (f.props?.color || '#9333ea') : f.type === 'rail_hsr' ? '#1d4ed8' : '#1f2937';
  ctx.strokeStyle = wallColor;
  ctx.lineWidth = st ? Math.max(1.05, (st.outerW - st.innerW) * 0.42) : 1.1;
  ctx.setLineDash([6, 4.5]);
  traceDensePoints(ctx, left);
  ctx.stroke();
  traceDensePoints(ctx, right);
  ctx.stroke();

  if (f.type === 'road_expressway' || !st) {
    ctx.strokeStyle = st ? '#64748b' : wallColor;
    ctx.lineWidth = st ? 1.0 : 1.4;
    ctx.setLineDash(st ? [6, 4.5] : [4, 5]);
    traceDensePoints(ctx, dense);
    ctx.stroke();
  }

  const p0 = dense[0];
  const p1 = dense[1];
  const pn = dense[dense.length - 1];
  const pPrev = dense[dense.length - 2];
  const startOutAngle = Math.atan2(p0.y - p1.y, p0.x - p1.x);
  const endOutAngle = Math.atan2(pn.y - pPrev.y, pn.x - pPrev.x);
  drawTunnelPortal(ctx, p0.x, p0.y, startOutAngle, halfW, '#1e293b');
  drawTunnelPortal(ctx, pn.x, pn.y, endOutAngle, halfW, '#1e293b');

  if (showDecorations) {
    if (f.props?.routeNo && st) {
      const sp = getRoadShieldPose(f);
      drawRouteShield(ctx, f.type, String(f.props.routeNo), sp.x, sp.y, f.props?.shieldStyle, f.props?.shieldScale);
    }
    if (f.props?.label) {
      drawRoadNameText(ctx, f, '#1e293b', 11.5, '700');
    }
  }

  ctx.restore();
}

function drawAllTunnels(ctx, features) {
  const lines = features.filter(
    (f) => f.kind === 'line' && f.points?.length >= 2 && (ROAD_STYLES[f.type] || f.type?.startsWith('rail_'))
  );
  if (lines.length === 0) return;

  for (const f of lines) {
    if (f.props?.tunnel) {
      const smooth = f.props?.smooth !== false;
      const dense = flattenCurvePoints(f.points, smooth, 14);
      drawTunnelSegment(ctx, f, dense, true);
    } else if (Array.isArray(f.props?.tunnelSpans) && f.props.tunnelSpans.length > 0) {
      const smooth = f.props?.smooth !== false;
      const dense = flattenCurvePoints(f.points, smooth, 16);
      if (dense.length < 2) continue;
      const cum = computeCumArc(dense);
      const totalLen = cum[cum.length - 1] || 0;
      if (totalLen < 6) continue;
      for (const sp of f.props.tunnelSpans) {
        const sA = Math.max(0, Number(sp.t0) || 0) * totalLen;
        const sB = Math.min(1, Number(sp.t1) || 0) * totalLen;
        if (sB - sA < 4) continue;
        const spanDense = sliceArcPoints(dense, cum, sA, sB);
        drawTunnelSegment(ctx, f, spanDense, false);
      }
    }
  }
}

function drawRoadPassGroup(ctx, roads, isUnopened) {
  if (roads.length === 0) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = isUnopened ? 'butt' : 'round';
  ctx.setLineDash(isUnopened ? [12, 8] : []);
  if (isUnopened) ctx.globalAlpha = 0.85;

  // Pass 1: Outer Casings
  for (const r of roads) {
    const st = ROAD_STYLES[r.type];
    ctx.lineCap = r._buttCap ? 'butt' : isUnopened ? 'butt' : 'round';
    ctx.strokeStyle = st.outer;
    ctx.lineWidth = st.outerW;
    tracePolyline(ctx, r.points, r.props?.smooth !== false, false);
    ctx.stroke();
  }

  // Pass 2: Inner Road Cores
  for (const r of roads) {
    const st = ROAD_STYLES[r.type];
    ctx.lineCap = r._buttCap ? 'butt' : isUnopened ? 'butt' : 'round';
    ctx.strokeStyle = isUnopened ? '#fcfcf7' : st.inner;
    ctx.lineWidth = st.innerW;
    tracePolyline(ctx, r.points, r.props?.smooth !== false, false);
    ctx.stroke();
  }

  // Pass 3: Expressway Center Line
  for (const r of roads) {
    const st = ROAD_STYLES[r.type];
    if (!st.center) continue;
    ctx.lineCap = r._buttCap ? 'butt' : isUnopened ? 'butt' : 'round';
    ctx.strokeStyle = st.center;
    ctx.lineWidth = st.centerW;
    tracePolyline(ctx, r.points, r.props?.smooth !== false, false);
    ctx.stroke();
  }

  ctx.restore();
}

function computeCumArc(dense) {
  const cum = [0];
  for (let i = 1; i < dense.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  return cum;
}

function sliceArcPoints(dense, cum, sStart, sEnd) {
  const total = cum[cum.length - 1] || 0;
  const sA = Math.max(0, Math.min(total, sStart));
  const sB = Math.max(sA, Math.min(total, sEnd));
  const sampleAt = (target) => {
    for (let i = 0; i < cum.length - 1; i++) {
      if (target <= cum[i + 1] || i === cum.length - 2) {
        const span = cum[i + 1] - cum[i];
        const t = span > 1e-6 ? Math.max(0, Math.min(1, (target - cum[i]) / span)) : 0;
        return {
          x: dense[i].x + (dense[i + 1].x - dense[i].x) * t,
          y: dense[i].y + (dense[i + 1].y - dense[i].y) * t
        };
      }
    }
    return dense[dense.length - 1];
  };
  const out = [sampleAt(sA)];
  for (let i = 1; i < dense.length - 1; i++) {
    if (cum[i] > sA + 0.5 && cum[i] < sB - 0.5) out.push(dense[i]);
  }
  out.push(sampleAt(sB));
  return out;
}

function drawRoadBridgeSpans(ctx, feature, onlyOverpass = false, skipOverpass = false) {
  const rawSpans = feature.props?.bridgeSpans;
  if (!Array.isArray(rawSpans) || rawSpans.length === 0) return;
  const spans = rawSpans.filter((sp) => {
    if (onlyOverpass && !sp.overpass) return false;
    if (skipOverpass && sp.overpass) return false;
    return true;
  });
  if (spans.length === 0) return;
  const pts = feature._fullPoints || feature.points;
  const smooth = feature._fullSmooth != null ? feature._fullSmooth : feature.props?.smooth !== false;
  const dense = flattenCurvePoints(pts, smooth, 18);
  if (dense.length < 2) return;
  const cum = computeCumArc(dense);
  const totalLen = cum[cum.length - 1];
  if (totalLen < 6) return;

  const st = ROAD_STYLES[feature.type];
  const halfW = (st ? st.outerW * 0.5 : 2.6) + 1.4;

  ctx.save();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  for (const sp of spans) {
    const sA = Math.max(0, Number(sp.t0) || 0) * totalLen;
    const sB = Math.min(1, Number(sp.t1) || 0) * totalLen;
    if (sB - sA < 4) continue;
    const spanDense = sliceArcPoints(dense, cum, sA, sB);
    if (spanDense.length < 2) continue;

    const { left, right } = buildOffsetPolylines(spanDense, halfW);
    const n = spanDense.length;
    const t0x = spanDense[1].x - spanDense[0].x;
    const t0y = spanDense[1].y - spanDense[0].y;
    const l0 = Math.hypot(t0x, t0y) || 1;
    const u0x = t0x / l0;
    const u0y = t0y / l0;
    const n0x = -u0y;
    const n0y = u0x;

    const t1x = spanDense[n - 1].x - spanDense[n - 2].x;
    const t1y = spanDense[n - 1].y - spanDense[n - 2].y;
    const l1 = Math.hypot(t1x, t1y) || 1;
    const u1x = t1x / l1;
    const u1y = t1y / l1;
    const n1x = -u1y;
    const n1y = u1x;

    const wf = 3.5;
    const fh = Math.min(4.2, Math.max(2, halfW * 0.4));

    ctx.beginPath();
    // Left parapet (locked to road's left edge + wing flares)
    ctx.moveTo(left[0].x - u0x * wf + n0x * fh, left[0].y - u0y * wf + n0y * fh);
    ctx.lineTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
    ctx.lineTo(left[n - 1].x + u1x * wf + n1x * fh, left[n - 1].y + u1y * wf + n1y * fh);

    // Right parapet (locked to road's right edge + wing flares)
    ctx.moveTo(right[0].x - u0x * wf - n0x * fh, right[0].y - u0y * wf - n0y * fh);
    ctx.lineTo(right[0].x, right[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(right[i].x, right[i].y);
    ctx.lineTo(right[n - 1].x + u1x * wf - n1x * fh, right[n - 1].y + u1y * wf - n1y * fh);
    ctx.stroke();

    if (sp.label) {
      const mid = getPolylineMidpoint(spanDense);
      drawHaloText(ctx, sp.label, mid.x, mid.y - (halfW + 10), '#111827', 11.5, '700');
    }
  }
  ctx.restore();
}

function drawSteepRoadWarnings(ctx, features, terrain, zoom) {
  for (const f of features) {
    if (f.kind !== 'line' || f.props?.tunnel || !f.points || f.points.length < 2) continue;
    if (!ROAD_STYLES[f.type] && !f.type?.startsWith('rail_')) continue;
    const dense = flattenCurvePoints(f.points, f.props?.smooth !== false, 16);
    const cum = computeCumArc(dense);
    const totalLen = cum[cum.length - 1] || 0;
    if (totalLen < 12) continue;

    const { steepSpans } = evaluateRoadGradeSpans(terrain, f, dense, cum);
    if (!steepSpans.length) continue;

    const st = ROAD_STYLES[f.type];
    const baseW = st ? st.outerW : 4;

    ctx.save();
    for (const sp of steepSpans) {
      const seg = sliceArcPoints(dense, cum, sp.t0 * totalLen, sp.t1 * totalLen);
      if (seg.length < 2) continue;

      // Red warning glow + dashed center highlight directly along the steep curve span
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
      ctx.lineWidth = baseW + 6 / zoom;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([]);
      traceDensePoints(ctx, seg);
      ctx.stroke();

      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.6 / zoom;
      ctx.setLineDash([7 / zoom, 5 / zoom]);
      traceDensePoints(ctx, seg);
      ctx.stroke();

      const mid = getPolylineMidpoint(seg);
      ctx.setLineDash([]);
      const lbl = t('gradeWarnBadge', { pct: sp.maxPct });
      drawHaloText(ctx, lbl, mid.x, mid.y - (baseW * 0.5 + 11 / zoom), '#dc2626', 11 / zoom, '700');
    }
    ctx.restore();
  }
}

function getSurfaceIntervals(tunnelSpans = []) {
  const sorted = tunnelSpans
    .filter((sp) => sp && Number.isFinite(sp.t0) && Number.isFinite(sp.t1) && sp.t1 > sp.t0)
    .map((sp) => ({ t0: Math.max(0, sp.t0), t1: Math.min(1, sp.t1) }))
    .sort((a, b) => a.t0 - b.t0);
  const intervals = [];
  let cursor = 0;
  for (const sp of sorted) {
    if (sp.t0 > cursor + 0.002) {
      intervals.push({ t0: cursor, t1: sp.t0 });
    }
    cursor = Math.max(cursor, sp.t1);
  }
  if (cursor < 0.998) {
    intervals.push({ t0: cursor, t1: 1 });
  }
  return intervals;
}

function drawSurfaceTransportation(ctx, features) {
  const surfaceLines = features.filter(
    (f) => f.kind === 'line' && !f.props?.tunnel && f.points?.length >= 2 && (ROAD_STYLES[f.type] || f.type?.startsWith('rail_'))
  );
  if (surfaceLines.length === 0) return;

  const levelBuckets = new Map();
  const pushToBucket = (z, item) => {
    if (!levelBuckets.has(z)) levelBuckets.set(z, []);
    levelBuckets.get(z).push(item);
  };

  for (const f of surfaceLines) {
    const sz = Number(f.props?.startZ ?? f.props?.zLevel) || 0;
    const ez = Number(f.props?.endZ ?? f.props?.zLevel) || 0;
    const tunnelSpans = Array.isArray(f.props?.tunnelSpans) ? f.props.tunnelSpans : [];

    if (tunnelSpans.length > 0) {
      const dense = flattenCurvePoints(f.points, f.props?.smooth !== false, 16);
      const cum = computeCumArc(dense);
      const totalLen = cum[cum.length - 1] || 0;
      const intervals = getSurfaceIntervals(tunnelSpans);
      intervals.forEach((iv, idx) => {
        const sub = sliceArcPoints(dense, cum, iv.t0 * totalLen, iv.t1 * totalLen);
        if (sub.length < 2) return;
        const z = (iv.t0 + iv.t1) * 0.5 < 0.5 ? sz : ez;
        const isLast = idx === intervals.length - 1;
        pushToBucket(z, {
          ...f,
          points: sub,
          props: { ...f.props, smooth: false },
          _buttCap: true,
          _drawLabel: isLast,
          _fullPoints: f.points,
          _fullSmooth: f.props?.smooth !== false
        });
      });
      continue;
    }

    if (sz === ez) {
      pushToBucket(sz, { ...f, _drawLabel: true, _fullPoints: f.points, _fullSmooth: f.props?.smooth !== false });
    } else {
      const dense = flattenCurvePoints(f.points, f.props?.smooth !== false, 16);
      const mid = Math.max(1, Math.floor(dense.length / 2));
      pushToBucket(sz, {
        ...f,
        points: dense.slice(0, mid + 1),
        props: { ...f.props, smooth: false },
        _drawLabel: false
      });
      pushToBucket(ez, {
        ...f,
        points: dense.slice(mid),
        props: { ...f.props, smooth: false },
        _drawLabel: true,
        _fullPoints: f.points,
        _fullSmooth: f.props?.smooth !== false
      });
    }
  }

  const zLevels = [...levelBuckets.keys()].sort((a, b) => a - b);
  const overpassItems = [];

  for (const z of zLevels) {
    const inLevel = levelBuckets.get(z);
    const roads = inLevel
      .filter((f) => ROAD_STYLES[f.type])
      .sort((a, b) => (ROAD_HIERARCHY[a.type] || 0) - (ROAD_HIERARCHY[b.type] || 0));

    if (roads.length > 0) {
      drawRoadPassGroup(ctx, roads.filter((r) => !!r.props?.unopened), true);
      drawRoadPassGroup(ctx, roads.filter((r) => !r.props?.unopened), false);

      for (const r of roads) {
        if (r._drawLabel && r.props?.bridgeSpans?.length) {
          drawRoadBridgeSpans(ctx, r, false, true);
          if (r.props.bridgeSpans.some((sp) => sp.overpass)) {
            overpassItems.push(r);
          }
        }
      }

      ctx.save();
      for (const r of roads) {
        if (!r._drawLabel) continue;
        const routeNo = r.props?.routeNo;
        const label = r.props?.label;
        if (routeNo) {
          const sp = getRoadShieldPose(r);
          drawRouteShield(ctx, r.type, String(routeNo), sp.x, sp.y, r.props?.shieldStyle, r.props?.shieldScale);
        }
        if (label) {
          drawRoadNameText(ctx, r, '#334155', 11, '600');
        }
      }
      ctx.restore();
    }

    for (const f of inLevel) {
      if (f.type && f.type.startsWith('rail_')) {
        drawRailway(ctx, f);
        if (f._drawLabel && f.props?.bridgeSpans?.length) {
          drawRoadBridgeSpans(ctx, f, false, true);
          if (f.props.bridgeSpans.some((sp) => sp.overpass)) {
            overpassItems.push(f);
          }
        }
      }
    }
  }

  // Render elevated overpass bridge spans cleanly above intersecting lower lines
  if (overpassItems.length > 0) {
    for (const f of overpassItems) {
      const pts = f._fullPoints || f.points;
      const smooth = f._fullSmooth != null ? f._fullSmooth : f.props?.smooth !== false;
      const dense = flattenCurvePoints(pts, smooth, 18);
      if (dense.length < 2) continue;
      const cum = computeCumArc(dense);
      const totalLen = cum[cum.length - 1] || 0;
      const spans = (f.props?.bridgeSpans || []).filter((sp) => sp.overpass);
      const sliceFeats = [];
      for (const sp of spans) {
        const sA = Math.max(0, Number(sp.t0) || 0) * totalLen;
        const sB = Math.min(1, Number(sp.t1) || 0) * totalLen;
        if (sB - sA < 4) continue;
        const sub = sliceArcPoints(dense, cum, sA, sB);
        if (sub.length < 2) continue;
        sliceFeats.push({ ...f, points: sub, props: { ...f.props, smooth: false }, _buttCap: true });
      }
      if (sliceFeats.length > 0) {
        if (ROAD_STYLES[f.type]) {
          drawRoadPassGroup(ctx, sliceFeats, !!f.props?.unopened);
        } else {
          for (const sf of sliceFeats) drawRailway(ctx, sf);
        }
        drawRoadBridgeSpans(ctx, f, true, false);
      }
    }
  }
}

export function resolveShieldStyle(roadType, shieldStyle) {
  if (shieldStyle && shieldStyle !== 'auto') return shieldStyle;
  if (roadType === 'road_expressway' || roadType === 'road_expressway_oneway') return 'expressway';
  if (roadType === 'road_national') return 'national';
  return 'local';
}

function octagonPath(ctx, x, y, w, h, cut) {
  const c = Math.min(cut, w * 0.35, h * 0.35);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

export function drawRouteShield(ctx, roadType, code, x, y, shieldStyle = 'auto', shieldScale = 1) {
  const style = resolveShieldStyle(roadType, shieldStyle);
  const sc = Math.max(0.5, Math.min(3.0, Number(shieldScale) || 1));
  ctx.save();
  ctx.translate(x, y);
  if (sc !== 1) ctx.scale(sc, sc);
  ctx.font = 'bold 10px sans-serif';
  const tw = Math.max(19, ctx.measureText(code).width + 8);
  const th = 14;

  if (style === 'expressway') {
    // Classic red-top / blue-bottom expressway shield
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    roundRect(ctx, -tw / 2, -th / 2, tw, th, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, -tw / 2, -th / 2, tw, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
  } else if (style === 'city_express') {
    // Si/Do Motorway-only road: chamfered octagon with red header band, white body, blue border & digits
    const ow = Math.max(22, tw + 2);
    const oh = 17;
    const cut = 4.2;
    octagonPath(ctx, -ow / 2, -oh / 2, ow, oh, cut);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.save();
    octagonPath(ctx, -ow / 2, -oh / 2, ow, oh, cut);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-ow / 2, -oh / 2, ow, oh);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-ow / 2, -oh / 2, ow, 4.3);
    ctx.restore();
    octagonPath(ctx, -ow / 2, -oh / 2, ow, oh, cut);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.font = 'bold 9.5px sans-serif';
    ctx.fillStyle = '#1d4ed8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, 0, 2);
    ctx.restore();
    return;
  } else if (style === 'city_normal') {
    // Si/Do General road: chamfered white octagon with blue outline & blue digits
    const ow = Math.max(22, tw + 2);
    const oh = 16;
    const cut = 4.2;
    octagonPath(ctx, -ow / 2, -oh / 2, ow, oh, cut);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
  } else if (style === 'local_express') {
    // Local Highway / Expressway: yellow rect with crisp white frame & dark green digits
    const lw = Math.max(21, tw + 2);
    const lh = 15;
    roundRect(ctx, -lw / 2, -lh / 2, lw, lh, 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.fillStyle = '#15803d';
  } else if (style === 'national_oval') {
    // Modern Korean National Highway blue oval shield
    const rx = Math.max(12, tw * 0.56);
    const ry = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#0369a1';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
  } else if (style === 'national') {
    // Classic Korean yellow/blue rect shield like 315 in Image 2
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.4;
    roundRect(ctx, -tw / 2, -th / 2, tw, th, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.2;
    roundRect(ctx, -tw / 2, -th / 2, tw, th, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 0, 1);
  ctx.restore();
}

function drawRailway(ctx, f) {
  if (!f.points || f.points.length < 2) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  const smooth = f.props?.smooth !== false;
  const isUnopened = !!f.props?.unopened;

  if (f.type === 'rail_hsr') {
    if (isUnopened) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4.8;
      ctx.setLineDash([10, 7]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();

      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 4;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 10]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
    }
  } else if (f.type === 'rail_double') {
    if (isUnopened) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4.6;
      ctx.setLineDash([10, 7]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();

      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([10, 7]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();

      ctx.strokeStyle = '#fcfcf7';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([10, 7]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3.6;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 9]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
    }
  } else if (f.type === 'rail_single') {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    if (isUnopened) ctx.setLineDash([10, 7]);
    tracePolyline(ctx, f.points, smooth, false);
    ctx.stroke();
    ctx.setLineDash([]);

    const curvePts = flattenCurvePoints(f.points, smooth);
    const samples = isUnopened ? samplePolyline(curvePts, 17, 5) : samplePolyline(curvePts, 10);
    ctx.beginPath();
    ctx.lineWidth = 1.3;
    for (const s of samples) {
      const nx = -Math.sin(s.angle) * 3.5;
      const ny = Math.cos(s.angle) * 3.5;
      ctx.moveTo(s.x - nx, s.y - ny);
      ctx.lineTo(s.x + nx, s.y + ny);
    }
    ctx.stroke();
  } else if (f.type === 'rail_subway') {
    const color = f.props?.color || '#9333ea';
    ctx.lineCap = isUnopened ? 'butt' : 'round';
    if (isUnopened) ctx.setLineDash([10, 7]);
    // Crisp white casing under subway line so any chosen line color stays legible
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 4.6;
    tracePolyline(ctx, f.points, smooth, false);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.8;
    tracePolyline(ctx, f.points, smooth, false);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  if (f.props?.label) {
    const mid = getPolylineMidpoint(f.points);
    drawHaloText(ctx, f.props.label, mid.x, mid.y - 10, '#1e293b', 11, '600');
  }
  ctx.restore();
}

function drawSpecialLine(ctx, f) {
  if (!f.points || f.points.length < 2) return;
  ctx.save();
  const smooth = f.props?.smooth !== false;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (f.type) {
    case 'levee': {
      ctx.strokeStyle = '#c26d1f';
      ctx.lineWidth = 2;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      const samples = samplePolyline(f.points, 7);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const s of samples) {
        const nx = -Math.sin(s.angle) * 3.5;
        const ny = Math.cos(s.angle) * 3.5;
        ctx.moveTo(s.x - nx, s.y - ny);
        ctx.lineTo(s.x + nx, s.y + ny);
      }
      ctx.stroke();
      break;
    }
    case 'wall': {
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.8;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      const samples = samplePolyline(f.points, 12);
      ctx.fillStyle = '#374151';
      for (const s of samples) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillRect(-3, -4.5, 6, 4.5);
        ctx.restore();
      }
      break;
    }
    case 'route_sea':
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'route_air':
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([9, 5]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'pipe_oil':
    case 'pipe_gas': {
      ctx.strokeStyle = f.type === 'pipe_gas' ? '#e11d48' : '#111827';
      ctx.lineWidth = 1.6;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      const samples = samplePolyline(f.points, 18);
      ctx.beginPath();
      for (const s of samples) {
        const nx = -Math.sin(s.angle) * 4;
        const ny = Math.cos(s.angle) * 4;
        ctx.moveTo(s.x - nx, s.y - ny);
        ctx.lineTo(s.x + nx, s.y + ny);
      }
      ctx.stroke();
      break;
    }
  }
  ctx.setLineDash([]);
  if (f.props?.label) {
    const mid = getPolylineMidpoint(f.points);
    drawHaloText(ctx, f.props.label, mid.x, mid.y - 10, '#334155', 11, '600');
  }
  ctx.restore();
}

function drawBoundary(ctx, f) {
  if (!f.points || f.points.length < 2) return;
  ctx.save();
  const smooth = f.props?.smooth !== false;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';

  switch (f.type) {
    case 'bound_national':
      ctx.strokeStyle = 'rgba(190, 24, 93, 0.22)';
      ctx.lineWidth = 9;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([14, 4, 3, 4]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'bound_province':
      ctx.strokeStyle = 'rgba(147, 51, 234, 0.14)';
      ctx.lineWidth = 6.5;
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      ctx.strokeStyle = '#7e22ce';
      ctx.lineWidth = 2;
      ctx.setLineDash([11, 3, 2, 3, 2, 3]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'bound_city':
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([9, 3, 2, 3]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'bound_town':
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 2.5, 1.5, 2.5, 1.5, 2.5]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'bound_disputed':
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
    case 'bound_state':
      ctx.strokeStyle = '#9333ea';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      tracePolyline(ctx, f.points, smooth, false);
      ctx.stroke();
      break;
  }

  ctx.setLineDash([]);
  ctx.restore();
}

function drawPointFeature(ctx, f) {
  ctx.save();
  const isCustomBridge = f.type === 'sym_bridge' && (f.props?.length != null || f.props?.width != null);
  const scale = isCustomBridge ? 1 : (Number(f.props?.scale) || 1.15);
  const rot = Number(f.props?.rotation) || 0;
  drawPointSymbol(ctx, f.type, f.x, f.y, scale, rot, f.props || {});

  if (f.props?.label) {
    const isElev = f.type === 'sym_spot_elev' || f.type === 'sym_triangulation';
    const color = f.type === 'sym_spot_elev' ? '#dc2626' : '#111827';
    const offsetX = isElev ? 10 : 0;
    const offsetY = isElev
      ? 1
      : f.type === 'sym_station'
      ? 14
      : f.type === 'sym_bridge'
      ? Math.max(15, (Number(f.props?.width) || 12) * 0.5 + 10)
      : 15;
    const align = isElev ? 'left' : 'center';
    const weight = f.type === 'sym_station' ? '700' : '600';
    drawHaloText(ctx, f.props.label, f.x + offsetX, f.y + offsetY, color, isElev ? 11 : 11.5, weight, align);
  }
  ctx.restore();
}

function drawLabelFeature(ctx, f) {
  const text = f.props?.label || '지명';
  const style = f.props?.labelStyle || 'area';
  const fontSize = Number(f.props?.fontSize) || 15;
  const rot = Number(f.props?.rotation) || 0;

  ctx.save();
  ctx.translate(f.x, f.y);
  if (rot) ctx.rotate((rot * Math.PI) / 180);

  let color = '#1f2937';
  let weight = '700';
  if (style === 'water') {
    color = '#16669c';
    weight = 'italic 700';
  } else if (style === 'mountain') {
    color = '#2b3a2e';
    weight = '700';
  } else if (style === 'facility') {
    color = '#111827';
    weight = '600';
  }

  drawHaloText(ctx, text, 0, 0, color, fontSize, weight, 'center');
  ctx.restore();
}

function drawHaloText(ctx, text, x, y, color = '#111827', size = 12, weight = '600', align = 'center') {
  ctx.save();
  ctx.font = `${weight} ${size}px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(252, 252, 247, 0.94)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function getRoadShieldPose(f) {
  const code = String(f?.props?.routeNo || '');
  const style = resolveShieldStyle(f?.type, f?.props?.shieldStyle);
  const sc = Math.max(0.5, Math.min(3.0, Number(f?.props?.shieldScale) || 1));
  const w = Math.max(22, code.length * 8 + 12) * sc;
  const h = (style === 'city_express' || style === 'city_normal' ? 18 : 16) * sc;
  if (f?.props?.shieldPos && Number.isFinite(Number(f.props.shieldPos.x)) && Number.isFinite(Number(f.props.shieldPos.y))) {
    return { x: Number(f.props.shieldPos.x), y: Number(f.props.shieldPos.y), w, h };
  }
  const pts = f?._fullPoints || f?.points || [];
  const smooth = f?._fullSmooth != null ? f._fullSmooth : f?.props?.smooth !== false;
  const dense = flattenCurvePoints(pts, smooth, 16);
  const mid = getPolylineMidpoint(dense);
  return { x: mid.x, y: mid.y, w, h };
}

export function getRoadLabelFontSize(f, defaultSize = 11) {
  const raw = Number(f?.props?.labelSize);
  return Number.isFinite(raw) && raw > 0 ? Math.max(7, Math.min(36, raw)) : defaultSize;
}

export function getRoadLabelPose(f) {
  const text = String(f?.props?.label || '');
  const fontSize = getRoadLabelFontSize(f, 11);
  const scale = fontSize / 11;
  const hw = Math.max(16, text.length * 5.6 * scale + 6);
  const hh = Math.max(7.5, fontSize * 0.77);
  const rot = Number(f?.props?.labelRot) || 0;
  if (f?.props?.labelPos && Number.isFinite(Number(f.props.labelPos.x)) && Number.isFinite(Number(f.props.labelPos.y))) {
    return { x: Number(f.props.labelPos.x), y: Number(f.props.labelPos.y), rot, hw, hh };
  }
  const pts = f?._fullPoints || f?.points || [];
  const smooth = f?._fullSmooth != null ? f._fullSmooth : f?.props?.smooth !== false;
  const dense = flattenCurvePoints(pts, smooth, 16);
  if (dense.length < 2) {
    return { x: pts[0]?.x || 0, y: (pts[0]?.y || 0) - 13, rot, hw, hh };
  }
  const cum = computeCumArc(dense);
  const totalLen = cum[cum.length - 1] || 0;
  const targetS = totalLen * 0.35;
  let pt = dense[0];
  let ang = 0;
  for (let i = 0; i < cum.length - 1; i++) {
    if (targetS <= cum[i + 1] || i === cum.length - 2) {
      const span = cum[i + 1] - cum[i];
      const tProj = span > 1e-6 ? Math.max(0, Math.min(1, (targetS - cum[i]) / span)) : 0;
      pt = {
        x: dense[i].x + (dense[i + 1].x - dense[i].x) * tProj,
        y: dense[i].y + (dense[i + 1].y - dense[i].y) * tProj
      };
      ang = Math.atan2(dense[i + 1].y - dense[i].y, dense[i + 1].x - dense[i].x);
      break;
    }
  }
  let nx = -Math.sin(ang);
  let ny = Math.cos(ang);
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: pt.x + nx * 13, y: pt.y + ny * 13, rot, hw, hh };
}

export function getRoadLabelRotateHandle(f, zoom = 1) {
  const pose = getRoadLabelPose(f);
  const rad = (pose.rot * Math.PI) / 180;
  const dist = pose.hh + 4 / zoom + 16 / zoom;
  return {
    x: pose.x + Math.sin(rad) * dist,
    y: pose.y - Math.cos(rad) * dist
  };
}

function drawRoadNameText(ctx, f, color = '#334155', size = 11, weight = '600') {
  const pose = getRoadLabelPose(f);
  const fontSize = getRoadLabelFontSize(f, size);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  if (pose.rot) ctx.rotate((pose.rot * Math.PI) / 180);
  drawHaloText(ctx, f.props.label, 0, 0, color, fontSize, weight, 'center');
  ctx.restore();
}

export function getBridgeHalfSize(f) {
  const hasCustom = f?.props?.length != null || f?.props?.width != null;
  if (!hasCustom) {
    const sc = Number(f?.props?.scale) || 1.15;
    return { hl: 8.5 * sc, hw: 5.5 * sc };
  }
  return {
    hl: Math.max(4, (Number(f.props.length) || 22) * 0.5),
    hw: Math.max(2, (Number(f.props.width) || 12) * 0.5) + 3
  };
}

export function getBuildingRotateHandle(f, zoom = 1) {
  const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
  let hh = (f.h || 14) / 2;
  if (f.type === 'sym_bridge') {
    const bend = Number(f.props?.bend) || 0;
    hh = getBridgeHalfSize(f).hw + Math.max(0, -bend);
  } else if (f.kind !== 'building') {
    hh = 14;
  }
  const dist = hh + 22 / zoom;
  // Local top direction (0, -dist) rotated by rad
  return {
    x: f.x + Math.sin(rad) * dist,
    y: f.y - Math.cos(rad) * dist
  };
}

export function getBridgeResizeHandle(f, zoom = 1) {
  const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
  const { hl, hw } = getBridgeHalfSize(f);
  const bend = Number(f.props?.bend) || 0;
  const lx = hl + 4 / zoom;
  const ly = hw + 4 / zoom + Math.max(0, bend);
  return {
    x: f.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: f.y + lx * Math.sin(rad) + ly * Math.cos(rad)
  };
}

export function getBridgeBendHandle(f) {
  const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
  const bend = Number(f.props?.bend) || 0;
  return {
    x: f.x - bend * Math.sin(rad),
    y: f.y + bend * Math.cos(rad)
  };
}

export function getBuildingResizeHandles(f, zoom = 1) {
  const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = (f.w || 26) / 2 + 4 / zoom;
  const hh = (f.h || 14) / 2 + 4 / zoom;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ].map(([sx, sy]) => {
    const lx = sx * hw;
    const ly = sy * hh;
    return {
      sx,
      sy,
      x: f.x + lx * cos - ly * sin,
      y: f.y + lx * sin + ly * cos
    };
  });
}

function drawRotateHandleControl(ctx, hh, stemLen, zoom) {
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.lineTo(0, -hh - stemLen);
  ctx.strokeStyle = '#dd732c';
  ctx.lineWidth = 1.6 / zoom;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -hh - stemLen, 6.5 / zoom, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#dd732c';
  ctx.lineWidth = 2 / zoom;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -hh - stemLen, 3 / zoom, -Math.PI * 0.7, Math.PI * 0.6);
  ctx.strokeStyle = '#dd732c';
  ctx.lineWidth = 1.3 / zoom;
  ctx.stroke();
}

function drawSelectionHighlight(ctx, f, zoom, showHandles = true) {
  ctx.save();
  ctx.strokeStyle = '#dd732c';
  ctx.lineWidth = 2 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);

  const isRotatableBox =
    f.kind === 'building' || f.type === 'sym_bridge' || f.type === 'sym_dam' || f.kind === 'label';

  if (isRotatableBox) {
    const pad = 4 / zoom;
    const stemLen = 18 / zoom;
    let hw = 14 + pad;
    let hh = 14 + pad;
    let minY = -hh;
    let maxY = hh;
    const bend = f.type === 'sym_bridge' ? Number(f.props?.bend) || 0 : 0;
    if (f.kind === 'building') {
      hw = (f.w || 26) / 2 + pad;
      hh = (f.h || 14) / 2 + pad;
      minY = -hh;
      maxY = hh;
    } else if (f.type === 'sym_bridge') {
      const sz = getBridgeHalfSize(f);
      hw = sz.hl + pad;
      hh = sz.hw + pad;
      minY = -hh + Math.min(0, bend);
      maxY = hh + Math.max(0, bend);
    }

    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.props?.rotation) ctx.rotate((Number(f.props.rotation) * Math.PI) / 180);
    ctx.strokeRect(-hw, minY, hw * 2, maxY - minY);

    if (showHandles) {
      drawRotateHandleControl(ctx, -minY, stemLen, zoom);

      if (f.kind === 'building') {
        const s = 8 / zoom;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dd732c';
        ctx.lineWidth = 1.8 / zoom;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const cx = sx * hw;
          const cy = sy * hh;
          ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
          ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
        }
      } else if (f.type === 'sym_bridge') {
        const s = 9 / zoom;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dd732c';
        ctx.lineWidth = 2 / zoom;
        ctx.fillRect(hw - s / 2, maxY - s / 2, s, s);
        ctx.strokeRect(hw - s / 2, maxY - s / 2, s, s);

        // Center cyan diamond handle for curve bend
        const ds = 6.5 / zoom;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(0, bend - ds);
        ctx.lineTo(ds, bend);
        ctx.lineTo(0, bend + ds);
        ctx.lineTo(-ds, bend);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2 / zoom;
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (f.kind === 'point') {
    ctx.strokeRect(f.x - 16, f.y - 16, 32, 32);
  } else if (f.points && f.points.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(f.points[0].x, f.points[0].y);
    for (let i = 1; i < f.points.length; i++) {
      ctx.lineTo(f.points[i].x, f.points[i].y);
    }
    if (f.kind === 'polygon') ctx.closePath();
    ctx.stroke();

    ctx.setLineDash([]);
    for (const p of f.points) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dd732c';
      ctx.lineWidth = 1.8 / zoom;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (showHandles && f.kind === 'line') {
      if (f.props?.routeNo && ROAD_STYLES[f.type]) {
        const sp = getRoadShieldPose(f);
        const p = 3 / zoom;
        ctx.save();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6 / zoom;
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.strokeRect(sp.x - sp.w * 0.5 - p, sp.y - sp.h * 0.5 - p, sp.w + p * 2, sp.h + p * 2);
        ctx.restore();
      }
      if (f.props?.label) {
        const lp = getRoadLabelPose(f);
        const p = 3 / zoom;
        const hw = lp.hw + p;
        const hh = lp.hh + p;
        ctx.save();
        ctx.translate(lp.x, lp.y);
        if (lp.rot) ctx.rotate((lp.rot * Math.PI) / 180);
        ctx.strokeStyle = '#dd732c';
        ctx.lineWidth = 1.6 / zoom;
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
        drawRotateHandleControl(ctx, hh, 16 / zoom, zoom);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function drawActivePreview(ctx, activeDraw, hoverWorld, zoom, gradeCheck = null) {
  ctx.save();
  if (activeDraw.mode === 'building' && activeDraw.start && hoverWorld) {
    const cx = (activeDraw.start.x + hoverWorld.x) / 2;
    const cy = (activeDraw.start.y + hoverWorld.y) / 2;
    const rawW = Math.max(10, Math.abs(hoverWorld.x - activeDraw.start.x));
    const rawH = Math.max(10, Math.abs(hoverWorld.y - activeDraw.start.y));
    const shape = activeDraw.shape || 'rect';
    const side = shape === 'circle' ? Math.max(rawW, rawH) : rawW;
    const hSide = shape === 'circle' ? side : rawH;
    const temp = { x: cx, y: cy, w: side, h: hSide, props: { shape, rotation: activeDraw.rotation || 0 } };

    ctx.translate(cx, cy);
    if (temp.props.rotation) ctx.rotate((Number(temp.props.rotation) * Math.PI) / 180);
    traceLocalBuildingPath(ctx, temp);
    ctx.fillStyle = 'rgba(79, 90, 105, 0.55)';
    ctx.strokeStyle = '#dd732c';
    ctx.lineWidth = 1.5 / zoom;
    ctx.fill('evenodd');
    ctx.stroke();
    ctx.restore();
    return;
  }

  const committed = activeDraw.points || [];
  if (committed.length >= 2) {
    ctx.strokeStyle = '#dd732c';
    ctx.lineWidth = 2.2 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    tracePolyline(ctx, committed, activeDraw.smooth, activeDraw.mode === 'polygon' && !hoverWorld && committed.length >= 3);
    ctx.stroke();
  }

  if (hoverWorld && committed.length >= 1) {
    const last = committed[committed.length - 1];
    let segColor = '#dd732c';
    if (gradeCheck?.blocked) segColor = '#dc2626';
    else if (gradeCheck?.needsBridge) segColor = '#0284c7';

    ctx.strokeStyle = segColor;
    ctx.lineWidth = (gradeCheck?.blocked ? 3 : 2.2) / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(hoverWorld.x, hoverWorld.y);
    ctx.stroke();

    if (gradeCheck && !gradeCheck.isTunnel) {
      let msg;
      let msgCol = '#15803d';
      if (gradeCheck.blocked) {
        msg = t('gradeSteepPreviewMsg', { pct: gradeCheck.effectiveGradePct, max: gradeCheck.maxGrade });
        msgCol = '#dc2626';
      } else if (gradeCheck.needsBridge) {
        msg = t('gradeBridgeMsg', { pct: gradeCheck.gradePct });
        msgCol = '#0369a1';
      } else {
        msg = t('gradeOkMsg', { pct: gradeCheck.effectiveGradePct, max: gradeCheck.maxGrade });
      }
      ctx.setLineDash([]);
      ctx.font = `bold ${11.5 / zoom}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3.5 / zoom;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeText(msg, hoverWorld.x, hoverWorld.y - 14 / zoom);
      ctx.fillStyle = msgCol;
      ctx.fillText(msg, hoverWorld.x, hoverWorld.y - 14 / zoom);
    }
  }

  ctx.setLineDash([]);
  for (const p of committed) {
    ctx.fillStyle = '#dd732c';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 / zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Compute dynamic scale bar values directly from the map's km scale (pxPerKm) and current zoom.
 */
export function computeScaleBarInfo(pxPerKm, zoom) {
  const screenPxPerKm = Math.max(0.01, pxPerKm * zoom);

  // Choose a nice round total distance around 100..250 screen px
  const candidatesKm = [0.05, 0.1, 0.2, 0.4, 0.5, 1, 2, 3, 5, 10, 20, 30, 50, 100, 200];
  let bestKm = 3;
  let bestDiff = Infinity;
  for (const km of candidatesKm) {
    const px = km * screenPxPerKm;
    const diff = Math.abs(px - 170);
    if (px >= 85 && px <= 260 && diff < bestDiff) {
      bestDiff = diff;
      bestKm = km;
    }
  }
  const barPx = Math.round(bestKm * screenPxPerKm);
  // True physical screen scale at 96 DPI (37.795 px/cm; 1 km = 100,000 cm -> 3,779,527 px)
  const effectiveRatio = Math.max(100, Math.round(3779527 / screenPxPerKm));

  const fmt = (km) => (km < 1 ? `${Math.round(km * 1000)}m` : `${km}km`);
  return {
    barPx: Math.max(70, Math.min(280, barPx)),
    halfLabel: fmt(bestKm / 2),
    fullLabel: fmt(bestKm),
    ratioText: `1 : ${effectiveRatio.toLocaleString('en-US')}`
  };
}
