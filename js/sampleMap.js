/**
 * Generates a realistic Korean planned new-town & metro basin sample map
 * (Pangyo / Bundang inspired: river basin, flanking mountains, JCT/IC expressway ramps,
 * Bundang-style arterial grid, 3 intersecting rail lines, apartment & R&D blocks, parks & lakes).
 */

function sculptRealisticBasinTerrain(terrain) {
  terrain.clearFlat(24);

  const cols = terrain.gridCols;
  const rows = terrain.gridRows;
  const cell = terrain.gridCell;
  const rand = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + 91.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const noise = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = rand(ix, iy);
    const b = rand(ix + 1, iy);
    const c = rand(ix, iy + 1);
    const d = rand(ix + 1, iy + 1);
    return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
  };

  for (let r = 0; r < rows; r++) {
    const wy = r * cell;
    for (let c = 0; c < cols; c++) {
      const wx = c * cell;
      const n1 = noise(wx / 280, wy / 280) * 6;
      const n2 = noise(wx / 100, wy / 100) * 2.5;
      terrain.heights[r * cols + c] = 20 + n1 + n2;
    }
  }

  // Western Mountains kept clear of NW expressway & Pangyo-ro corridors so roads have realistic smooth grades
  terrain.applyBrush(335, 110, 145, 130, { shape: 'ellipse', angle: -12, aspect: 1.7 });
  terrain.applyBrush(335, 110, 78, 60, { shape: 'circle' }); // ~218m Bongbawi-san

  terrain.applyBrush(82, 650, 125, 72, { shape: 'ellipse', angle: 24, aspect: 1.7 });
  terrain.applyBrush(115, 1510, 270, 175, { shape: 'ellipse', angle: -22, aspect: 1.5 });
  terrain.applyBrush(105, 1525, 135, 78, { shape: 'circle' }); // ~285m Taebong-san
  terrain.applyBrush(315, 1695, 175, 80, { shape: 'ellipse', angle: 10, aspect: 1.9 });

  // Central-North Park Knoll (Sasong-san) clear of arterial avenues
  terrain.applyBrush(1435, 95, 155, 65, { shape: 'ellipse', angle: 8, aspect: 1.8 });

  // Eastern Mountain Range: Yeongjang-san (414.2m) & Yuldong Park hills
  terrain.applyLineBrush(2185, 530, 2245, 1440, 320, 172);
  terrain.applyBrush(2185, 955, 270, 158, { shape: 'ellipse', angle: 14, aspect: 1.5 });
  terrain.applyBrush(2185, 955, 128, 66, { shape: 'circle' }); // ~414m
  terrain.applyBrush(1945, 835, 190, 75, { shape: 'ellipse', angle: -20, aspect: 1.8 });
  terrain.applyBrush(1845, 1275, 185, 84, { shape: 'ellipse', angle: 18, aspect: 1.6 });
  terrain.applyBrush(1720, 1555, 200, 80, { shape: 'ellipse', angle: -18, aspect: 1.7 });

  // Gently carve Tancheon & Unjungcheon valley floor and keep minimum inland floor >= 10m
  terrain.applyLineBrush(1065, 0, 1045, 1180, 220, -10);
  terrain.applyLineBrush(1045, 1180, 720, 1800, 210, -10);
  terrain.applyLineBrush(220, 720, 1040, 730, 140, -6);

  // Smooth expressway / arterial corridors in NW & NE so engineered highways meet < 4% slope standard
  const flattenCorridor = (x1, y1, x2, y2, halfW, targetH = 24) => {
    const minC = Math.max(0, Math.floor((Math.min(x1, x2) - halfW) / cell));
    const maxC = Math.min(cols - 1, Math.ceil((Math.max(x1, x2) + halfW) / cell));
    const minR = Math.max(0, Math.floor((Math.min(y1, y2) - halfW) / cell));
    const maxR = Math.min(rows - 1, Math.ceil((Math.max(y1, y2) + halfW) / cell));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    for (let r = minR; r <= maxR; r++) {
      const py = r * cell;
      for (let c = minC; c <= maxC; c++) {
        const px = c * cell;
        const t = len2 > 1e-4 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
        const d = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
        if (d >= halfW) continue;
        const blend = 0.5 * (1 + Math.cos((Math.PI * d) / halfW));
        const idx = r * cols + c;
        terrain.heights[idx] = terrain.heights[idx] * (1 - blend) + targetH * blend;
      }
    }
  };
  flattenCorridor(15, 525, 1260, 15, 75, 25);
  flattenCorridor(145, 465, 225, 15, 65, 25);
  flattenCorridor(420, 15, 695, 420, 75, 25);
  flattenCorridor(20, 540, 1960, 540, 60, 24);
  flattenCorridor(1730, 15, 2385, 345, 70, 28);
  flattenCorridor(1400, 1460, 2040, 1730, 65, 26);
  flattenCorridor(1400, 120, 1400, 280, 55, 24);
  flattenCorridor(140, 660, 260, 960, 60, 24);
  flattenCorridor(1142, 1785, 1140, 340, 55, 22);
  flattenCorridor(1140, 340, 1165, 15, 55, 22);
  flattenCorridor(825, 760, 1680, 735, 65, 21);

  for (let i = 0; i < terrain.heights.length; i++) {
    if (terrain.heights[i] < 10) terrain.heights[i] = 10;
  }

  terrain.seaLevel = 0;
  terrain.contourInterval = 10;
  terrain.dirty = true;
}

export function buildSampleMap(terrain) {
  sculptRealisticBasinTerrain(terrain);

  let seq = 1;
  const id = () => `smp_${seq++}`;

  const features = [
    // === 1. GREENBELTS & FORESTED PARK ZONES (tint only; clean explicit labels below) ===
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_greenbelt',
      points: [
        { x: 180, y: 20 },
        { x: 475, y: 20 },
        { x: 470, y: 195 },
        { x: 335, y: 235 },
        { x: 170, y: 180 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_greenbelt',
      points: [
        { x: 20, y: 1220 },
        { x: 265, y: 1245 },
        { x: 375, y: 1460 },
        { x: 430, y: 1780 },
        { x: 20, y: 1780 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_greenbelt',
      points: [
        { x: 1765, y: 420 },
        { x: 2380, y: 420 },
        { x: 2380, y: 1780 },
        { x: 1580, y: 1780 },
        { x: 1620, y: 1360 },
        { x: 1720, y: 1080 },
        { x: 1665, y: 740 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_greenbelt',
      points: [
        { x: 445, y: 585 },
        { x: 645, y: 585 },
        { x: 645, y: 740 },
        { x: 445, y: 740 }
      ],
      props: { label: '' }
    },

    // === 2. URBAN BUILT-UP ZONES ===
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_urban',
      points: [
        { x: 660, y: 360 },
        { x: 965, y: 360 },
        { x: 965, y: 1180 },
        { x: 660, y: 1180 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_urban',
      points: [
        { x: 185, y: 610 },
        { x: 560, y: 610 },
        { x: 560, y: 1180 },
        { x: 245, y: 1180 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_urban',
      points: [
        { x: 1165, y: 160 },
        { x: 1720, y: 160 },
        { x: 1720, y: 1080 },
        { x: 1580, y: 1480 },
        { x: 1090, y: 1480 },
        { x: 1140, y: 820 }
      ],
      props: { label: '' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_urban',
      points: [
        { x: 665, y: 1220 },
        { x: 1040, y: 1220 },
        { x: 1020, y: 1740 },
        { x: 665, y: 1740 }
      ],
      props: { label: '' }
    },

    // === 3. PARK LAKES / RESERVOIRS ===
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_water',
      points: [
        { x: 505, y: 620 },
        { x: 585, y: 615 },
        { x: 605, y: 670 },
        { x: 565, y: 710 },
        { x: 495, y: 685 }
      ],
      props: { label: '생태호수' }
    },
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_water',
      points: [
        { x: 1650, y: 1190 },
        { x: 1735, y: 1160 },
        { x: 1765, y: 1245 },
        { x: 1725, y: 1320 },
        { x: 1645, y: 1280 }
      ],
      props: { label: '분당호' }
    },

    // === 4. ADMINISTRATIVE BOUNDARIES ===
    {
      id: id(),
      kind: 'line',
      type: 'bound_city',
      points: [
        { x: 20, y: 310 },
        { x: 480, y: 245 },
        { x: 980, y: 185 },
        { x: 1460, y: 125 },
        { x: 2050, y: 220 },
        { x: 2380, y: 290 }
      ],
      props: { smooth: true }
    },

    // === 5. RIVERS & STREAMS ===
    {
      id: id(),
      kind: 'line',
      type: 'river',
      points: [
        { x: 740, y: 1785 },
        { x: 865, y: 1520 },
        { x: 970, y: 1270 },
        { x: 1055, y: 1010 },
        { x: 1065, y: 730 },
        { x: 1075, y: 420 },
        { x: 1055, y: 160 },
        { x: 1045, y: 15 }
      ],
      props: { width: 6, label: '탄천', labelPos: { x: 1098, y: 645 }, labelRot: -88, smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'river',
      points: [
        { x: 60, y: 785 },
        { x: 280, y: 735 },
        { x: 495, y: 685 },
        { x: 605, y: 670 },
        { x: 840, y: 710 },
        { x: 1065, y: 730 }
      ],
      props: { width: 3, label: '', smooth: true }
    },

    // === 6. CITY ARTERIAL GRID & NEIGHBORHOOD STREETS ===
    ...[
      [{ x: 340, y: 540 }, { x: 340, y: 1220 }],
      [{ x: 500, y: 540 }, { x: 500, y: 1220 }],
      [{ x: 825, y: 360 }, { x: 825, y: 1740 }],
      [{ x: 960, y: 360 }, { x: 960, y: 1260 }],
      [{ x: 1240, y: 60 }, { x: 1240, y: 1460 }],
      [{ x: 1400, y: 160 }, { x: 1400, y: 1460 }],
      [{ x: 1560, y: 180 }, { x: 1560, y: 1380 }],
      [{ x: 1720, y: 160 }, { x: 1720, y: 1040 }]
    ].map((pts) => ({
      id: id(),
      kind: 'line',
      type: 'road_major',
      points: pts,
      props: { smooth: false, zLevel: 0 }
    })),

    ...[
      [{ x: 1150, y: 185 }, { x: 1760, y: 185 }],
      [{ x: 685, y: 360 }, { x: 1720, y: 360 }],
      [{ x: 685, y: 760 }, { x: 1720, y: 760 }],
      [{ x: 240, y: 920 }, { x: 960, y: 920 }],
      [{ x: 1070, y: 920 }, { x: 1720, y: 920 }],
      [{ x: 250, y: 1080 }, { x: 1720, y: 1080 }],
      [{ x: 685, y: 1260 }, { x: 1620, y: 1260 }],
      [{ x: 685, y: 1460 }, { x: 1560, y: 1460 }],
      [{ x: 685, y: 1640 }, { x: 1380, y: 1640 }]
    ].map((pts) => ({
      id: id(),
      kind: 'line',
      type: 'road_major',
      points: pts,
      props: { smooth: false, zLevel: 0 }
    })),

    {
      id: id(),
      kind: 'line',
      type: 'road_major',
      points: [
        { x: 140, y: 660 },
        { x: 240, y: 750 },
        { x: 260, y: 960 },
        { x: 295, y: 1160 },
        { x: 460, y: 1240 },
        { x: 685, y: 1260 }
      ],
      props: { smooth: true, zLevel: 0 }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_major',
      points: [
        { x: 1400, y: 1460 },
        { x: 1560, y: 1540 },
        { x: 1780, y: 1620 },
        { x: 2040, y: 1730 }
      ],
      props: { smooth: true, zLevel: 0 }
    },

    // === 7. NATIONAL, LOCAL & EXPRESSWAY ROADS + INTERCHANGE RAMPS ===
    // Local Highway 57 (판교로 - 시·도 일반)
    {
      id: id(),
      kind: 'line',
      type: 'road_local',
      points: [
        { x: 20, y: 540 },
        { x: 420, y: 540 },
        { x: 825, y: 540 },
        { x: 1140, y: 540 },
        { x: 1560, y: 540 },
        { x: 1960, y: 540 }
      ],
      props: {
        routeNo: '57',
        shieldStyle: 'city_normal',
        shieldPos: { x: 420, y: 540 },
        label: '판교로',
        labelPos: { x: 1480, y: 526 },
        smooth: false,
        zLevel: 0
      }
    },

    // National Highway 3 (경충대로 - 일반국도 파란 타원)
    {
      id: id(),
      kind: 'line',
      type: 'road_national',
      points: [
        { x: 1730, y: 15 },
        { x: 1980, y: 145 },
        { x: 2210, y: 270 },
        { x: 2385, y: 345 }
      ],
      props: {
        routeNo: '3',
        shieldStyle: 'national_oval',
        shieldPos: { x: 2070, y: 194 },
        label: '경충대로',
        labelPos: { x: 1910, y: 92 },
        labelRot: 28,
        smooth: true,
        zLevel: 0
      }
    },

    // Provincial Expressway 23 (대왕판교로 - 지방도 고속화도로)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway',
      points: [
        { x: 695, y: 1785 },
        { x: 685, y: 1260 },
        { x: 685, y: 760 },
        { x: 695, y: 420 },
        { x: 560, y: 220 },
        { x: 420, y: 15 }
      ],
      props: {
        routeNo: '23',
        shieldStyle: 'local_express',
        shieldPos: { x: 685, y: 1175 },
        label: '대왕판교로',
        labelPos: { x: 705, y: 1365 },
        labelRot: -88,
        smooth: true,
        zLevel: 0
      }
    },

    // City Motorway 88 (분당수서로 - 시·도 자동차전용도로)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway',
      points: [
        { x: 1142, y: 1785 },
        { x: 1135, y: 1280 },
        { x: 1135, y: 760 },
        { x: 1140, y: 340 },
        { x: 1165, y: 15 }
      ],
      props: {
        routeNo: '88',
        shieldStyle: 'city_express',
        shieldPos: { x: 1136, y: 615 },
        label: '분당수서로',
        labelPos: { x: 1152, y: 450 },
        labelRot: -88,
        smooth: true,
        zLevel: 1
      }
    },

    // Gyeongbu Expressway (Route 1 - zLevel 1)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway',
      points: [
        { x: 625, y: 1785 },
        { x: 615, y: 1260 },
        { x: 605, y: 760 },
        { x: 625, y: 350 },
        { x: 655, y: 170 },
        { x: 700, y: 15 }
      ],
      props: {
        routeNo: '1',
        shieldPos: { x: 610, y: 970 },
        label: '경부고속도로',
        labelPos: { x: 590, y: 830 },
        labelRot: -88,
        smooth: true,
        zLevel: 1
      }
    },

    // Capital Region 1st Beltway (Route 100 - zLevel 2 crossing over Gyeongbu at Pangyo JC)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway',
      points: [
        { x: 15, y: 525 },
        { x: 310, y: 390 },
        { x: 628, y: 295 },
        { x: 930, y: 155 },
        { x: 1260, y: 15 }
      ],
      props: {
        routeNo: '100',
        shieldPos: { x: 365, y: 364 },
        label: '수도권제1순환고속도로',
        labelPos: { x: 420, y: 325 },
        labelRot: -22,
        smooth: true,
        zLevel: 2
      }
    },

    // One-Way Interchange Loop Ramps (판교JC · 동판교IC · 금토JC)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway_oneway',
      points: [
        { x: 510, y: 325 },
        { x: 545, y: 245 },
        { x: 635, y: 230 },
        { x: 645, y: 315 }
      ],
      props: { smooth: true, zLevel: 0 }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway_oneway',
      points: [
        { x: 625, y: 365 },
        { x: 720, y: 360 },
        { x: 735, y: 275 },
        { x: 660, y: 265 }
      ],
      props: { smooth: true, zLevel: 0 }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway_oneway',
      points: [
        { x: 455, y: 345 },
        { x: 540, y: 425 },
        { x: 615, y: 475 }
      ],
      props: { smooth: true, zLevel: 1 }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway_oneway',
      points: [
        { x: 655, y: 165 },
        { x: 735, y: 195 },
        { x: 820, y: 210 }
      ],
      props: { smooth: true, zLevel: 1 }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway_oneway',
      points: [
        { x: 145, y: 465 },
        { x: 205, y: 315 },
        { x: 215, y: 165 },
        { x: 225, y: 15 }
      ],
      props: { smooth: true, zLevel: 1 }
    },

    // === 8. SUBWAY & REGIONAL RAIL LINES + TUNNEL ===
    {
      id: id(),
      kind: 'line',
      type: 'rail_subway',
      points: [
        { x: 755, y: 1785 },
        { x: 760, y: 1520 },
        { x: 795, y: 1140 },
        { x: 825, y: 760 },
        { x: 800, y: 360 },
        { x: 750, y: 15 }
      ],
      props: { label: '신분당선', labelPos: { x: 840, y: 925 }, labelRot: -86, color: '#D4003B', smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'rail_subway',
      points: [
        { x: 745, y: 1785 },
        { x: 760, y: 1520 },
        { x: 885, y: 1260 },
        { x: 1090, y: 1030 },
        { x: 1240, y: 760 },
        { x: 1255, y: 360 },
        { x: 1275, y: 15 }
      ],
      props: { label: '수인·분당선', labelPos: { x: 1280, y: 565 }, labelRot: -88, color: '#F5A200', smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'rail_subway',
      points: [
        { x: 825, y: 760 },
        { x: 1005, y: 760 },
        { x: 1240, y: 760 },
        { x: 1680, y: 735 }
      ],
      props: { label: '경강선', labelPos: { x: 1555, y: 748 }, labelRot: -3, color: '#0052A4', smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'rail_subway',
      points: [
        { x: 1680, y: 735 },
        { x: 2060, y: 695 },
        { x: 2385, y: 660 }
      ],
      props: { label: '', color: '#0052A4', tunnel: true, smooth: true }
    },

    // Subway Stations (clean separation from bridges & hospitals)
    { id: id(), kind: 'point', type: 'sym_station', x: 825, y: 760, props: { label: '판교역', color: '#D4003B', stationStyle: 'transfer', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 998, y: 760, props: { label: '성남역', color: '#0052A4', stationStyle: 'transfer', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 1240, y: 760, props: { label: '이매역', color: '#F5A200', stationStyle: 'transfer', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 1255, y: 360, props: { label: '야탑역', color: '#F5A200', stationStyle: 'circle', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 1090, y: 1030, props: { label: '서현역', color: '#F5A200', stationStyle: 'circle', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 885, y: 1260, props: { label: '수내역', color: '#F5A200', stationStyle: 'circle', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 760, y: 1520, props: { label: '정자역', color: '#D4003B', stationStyle: 'transfer', rotation: 0 } },

    // === 9. RIVER BRIDGES ===
    { id: id(), kind: 'point', type: 'sym_bridge', x: 1074, y: 360, props: { label: '하탑교', rotation: 0, length: 24, width: 12 } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 1070, y: 540, props: { label: '방아교', rotation: 0, length: 24, width: 12 } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 1068, y: 760, props: { label: '매송교', rotation: 0, length: 24, width: 12 } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 1030, y: 1080, props: { label: '서현교', rotation: 14, length: 24, width: 12 } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 970, y: 1260, props: { label: '수내교', rotation: 18, length: 24, width: 12 } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 892, y: 1460, props: { label: '정자교', rotation: 22, length: 24, width: 12 } },

    // === 10. REALISTIC URBAN BUILDINGS ===
    { id: id(), kind: 'building', type: 'building', x: 755, y: 445, w: 68, h: 48, props: { shape: 'courtyard', rotation: 0, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 890, y: 445, w: 62, h: 44, props: { shape: 'u_shape', rotation: 180, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 755, y: 635, w: 64, h: 46, props: { shape: 'u_shape', rotation: 0, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 890, y: 640, w: 58, h: 46, props: { shape: 'l_shape', rotation: 90, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 760, y: 830, w: 54, h: 38, props: { shape: 'courtyard', rotation: 0, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 890, y: 830, w: 66, h: 42, props: { shape: 'rect', rotation: 0, label: '현대백화점' } },

    // Tancheon Sports Complex
    { id: id(), kind: 'building', type: 'building', x: 1015, y: 420, w: 54, h: 72, props: { shape: 'ellipse', rotation: 0, label: '탄천종합운동장' } },
    { id: id(), kind: 'building', type: 'building', x: 1015, y: 500, w: 34, h: 34, props: { shape: 'circle', rotation: 0, label: '' } },

    // Civic & Hospital Footprints (labeled cleanly via symbols below)
    { id: id(), kind: 'building', type: 'building', x: 910, y: 1155, w: 56, h: 40, props: { shape: 'u_shape', rotation: 0, label: '' } },
    { id: id(), kind: 'building', type: 'building', x: 1192, y: 865, w: 46, h: 42, props: { shape: 'cross', rotation: 0, label: '' } },

    // Apartment Tower Clusters across Superblocks
    ...[
      // 봇들마을
      [735, 695, 42, 13, 0], [785, 695, 42, 13, 0], [865, 695, 42, 13, 0], [915, 695, 42, 13, 0],
      // 판교원마을 / 백현마을 (West)
      [230, 665, 46, 14, 0], [295, 665, 46, 14, 0], [230, 710, 46, 14, 0], [295, 710, 46, 14, 0],
      [390, 645, 48, 14, 0], [390, 690, 48, 14, 0], [390, 825, 52, 14, 0], [455, 825, 44, 14, 0],
      [390, 990, 50, 14, 0], [455, 990, 44, 14, 0], [390, 1035, 50, 14, 0], [455, 1035, 44, 14, 0],
      [740, 985, 48, 14, 0], [805, 985, 48, 14, 0], [740, 1030, 48, 14, 0], [805, 1030, 48, 14, 0],
      // 야탑 · 탑마을
      [1300, 240, 48, 14, 0], [1365, 240, 48, 14, 0], [1300, 285, 48, 14, 0], [1365, 285, 48, 14, 0],
      [1465, 240, 50, 14, 0], [1530, 240, 50, 14, 0], [1465, 285, 50, 14, 0], [1530, 285, 50, 14, 0],
      [1300, 430, 52, 14, 0], [1365, 430, 44, 14, 0], [1300, 475, 52, 14, 0], [1365, 475, 44, 14, 0],
      [1465, 430, 48, 14, -18], [1530, 455, 48, 14, -18], [1465, 495, 48, 14, -18],
      // 이매촌
      [1295, 625, 50, 14, 0], [1360, 625, 46, 14, 0], [1295, 675, 50, 14, 0], [1360, 675, 46, 14, 0],
      [1465, 625, 48, 14, 0], [1530, 625, 48, 14, 0], [1465, 675, 48, 14, 0], [1530, 675, 48, 14, 0],
      [1305, 825, 48, 14, 20], [1365, 855, 48, 14, 20], [1465, 830, 50, 14, 0], [1530, 830, 44, 14, 0],
      // 서현 시범단지 & 효자촌
      [1295, 990, 52, 14, 0], [1360, 990, 46, 14, 0], [1295, 1035, 52, 14, 0], [1360, 1035, 46, 14, 0],
      [1295, 1150, 50, 14, 0], [1360, 1150, 50, 14, 0], [1295, 1200, 50, 14, 0], [1360, 1200, 50, 14, 0],
      [1465, 1150, 48, 14, -22], [1530, 1175, 48, 14, -22], [1465, 1215, 48, 14, -22],
      [1295, 1340, 52, 14, 0], [1365, 1340, 48, 14, 0], [1295, 1390, 52, 14, 0], [1365, 1390, 48, 14, 0],
      [1465, 1340, 48, 14, 24], [1530, 1370, 48, 14, 24],
      // 수내 · 정자
      [740, 1335, 48, 14, 0], [805, 1335, 44, 14, 0], [740, 1385, 48, 14, 0], [805, 1385, 44, 14, 0],
      [980, 1335, 50, 14, 0], [1045, 1335, 46, 14, 0], [1140, 1335, 50, 14, 0],
      [980, 1525, 50, 14, 0], [1045, 1525, 46, 14, 0], [980, 1575, 50, 14, 0], [1045, 1575, 46, 14, 0],
      [740, 1695, 48, 14, 0], [805, 1695, 48, 14, 0], [920, 1695, 50, 14, 0], [985, 1695, 48, 14, 0]
    ].map(([x, y, w, h, rotation]) => ({
      id: id(),
      kind: 'building',
      type: 'building',
      x,
      y,
      w,
      h,
      props: { shape: 'rect', rotation, label: '' }
    })),

    // === 11. CARTOGRAPHIC POINT SYMBOLS ===
    { id: id(), kind: 'point', type: 'sym_triangulation', x: 2185, y: 955, props: { label: '414.2' } },
    { id: id(), kind: 'point', type: 'sym_triangulation', x: 335, y: 110, props: { label: '218.4' } },
    { id: id(), kind: 'point', type: 'sym_triangulation', x: 115, y: 1525, props: { label: '285.0' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 1435, y: 95, props: { label: '115' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 1845, y: 1275, props: { label: '138' } },

    { id: id(), kind: 'point', type: 'sym_county', x: 910, y: 1118, props: { label: '분당구청' } },
    { id: id(), kind: 'point', type: 'sym_hospital', x: 1192, y: 830, props: { label: '분당제생병원' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 568, y: 492, props: { label: '성균관대 판교캠퍼스' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 1485, y: 710, props: { label: '이매고' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 1320, y: 1098, props: { label: '서현중' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 335, y: 900, props: { label: '판교초' } },
    { id: id(), kind: 'point', type: 'sym_post', x: 1185, y: 245, props: { label: '성남종합터미널' } },
    { id: id(), kind: 'point', type: 'sym_dong', x: 865, y: 575, props: { label: '삼평동' } },
    { id: id(), kind: 'point', type: 'sym_dong', x: 1625, y: 650, props: { label: '이매1동' } },
    { id: id(), kind: 'point', type: 'sym_dong', x: 805, y: 1585, props: { label: '정자1동' } },
    { id: id(), kind: 'point', type: 'sym_tomb', x: 1960, y: 635, props: { label: '분당메모리얼파크' } },
    { id: id(), kind: 'point', type: 'sym_heritage', x: 1845, y: 1205, props: { label: '율동공원' } },

    // === 12. PLACE NAME LABELS ===
    { id: id(), kind: 'label', type: 'label', x: 335, y: 76, props: { label: '봉바위산', labelStyle: 'mountain', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 115, y: 1488, props: { label: '태봉산', labelStyle: 'mountain', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 2185, y: 918, props: { label: '영장산', labelStyle: 'mountain', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 245, y: 732, props: { label: '운중천', labelStyle: 'water', fontSize: 12, rotation: -11 } },
    { id: id(), kind: 'label', type: 'label', x: 565, y: 266, props: { label: '판교JC', labelStyle: 'facility', fontSize: 12, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 475, y: 208, props: { label: '대왕판교IC', labelStyle: 'facility', fontSize: 11, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 205, y: 420, props: { label: '금토JC', labelStyle: 'facility', fontSize: 11, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 822, y: 502, props: { label: '판교테크노밸리', labelStyle: 'area', fontSize: 14, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 410, y: 775, props: { label: '판교동', labelStyle: 'area', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 455, y: 1115, props: { label: '백현동', labelStyle: 'area', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 1365, y: 345, props: { label: '야탑동', labelStyle: 'area', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 1465, y: 785, props: { label: '이매동', labelStyle: 'area', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 1385, y: 1115, props: { label: '서현동', labelStyle: 'area', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 1015, y: 1405, props: { label: '수내동', labelStyle: 'area', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 855, y: 1640, props: { label: '정자동', labelStyle: 'area', fontSize: 16, rotation: 0 } }
  ];

  return features;
}
