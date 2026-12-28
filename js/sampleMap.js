/**
 * Generates a realistic Korean 1:25,000 topographic sample map inspired by Image 2
 * (urban grid on west, hills & contours in center, reservoir/coastline on east, roads, rail, boundaries, symbols).
 */

export function buildSampleMap(terrain) {
  terrain.generateNaturalTerrain(4219);
  terrain.seaLevel = 0;
  terrain.contourInterval = 10;
  terrain.dirty = true;

  let seq = 1;
  const id = () => `smp_${seq++}`;

  const features = [
    // Urban Zone on West
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_urban',
      points: [
        { x: 140, y: 120 },
        { x: 960, y: 120 },
        { x: 1080, y: 680 },
        { x: 960, y: 920 },
        { x: 160, y: 920 }
      ],
      props: { label: '' }
    },
    // Greenbelt / Park zone on north hill
    {
      id: id(),
      kind: 'polygon',
      type: 'zone_greenbelt',
      points: [
        { x: 1120, y: 110 },
        { x: 1620, y: 110 },
        { x: 1680, y: 540 },
        { x: 1180, y: 540 }
      ],
      props: { label: '' }
    },

    // Administrative Boundaries (도계 / 시군구계)
    {
      id: id(),
      kind: 'line',
      type: 'bound_province',
      points: [
        { x: 1090, y: 20 },
        { x: 1120, y: 220 },
        { x: 1180, y: 460 },
        { x: 1210, y: 760 },
        { x: 1160, y: 920 },
        { x: 980, y: 1120 },
        { x: 740, y: 1380 },
        { x: 460, y: 1750 }
      ],
      props: { smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'bound_city',
      points: [
        { x: 160, y: 1360 },
        { x: 380, y: 1390 },
        { x: 510, y: 1560 },
        { x: 640, y: 1760 }
      ],
      props: { smooth: true }
    },

    // Minor City Street Grid (West urban area)
    ...[
      [{ x: 180, y: 260 }, { x: 880, y: 260 }],
      [{ x: 180, y: 420 }, { x: 960, y: 420 }],
      [{ x: 180, y: 580 }, { x: 1020, y: 580 }],
      [{ x: 200, y: 740 }, { x: 980, y: 740 }],
      [{ x: 320, y: 140 }, { x: 320, y: 880 }],
      [{ x: 520, y: 140 }, { x: 520, y: 900 }],
      [{ x: 720, y: 140 }, { x: 720, y: 900 }],
      [{ x: 890, y: 160 }, { x: 890, y: 860 }]
    ].map((pts) => ({
      id: id(),
      kind: 'line',
      type: 'road_major',
      points: pts,
      props: { smooth: false }
    })),

    // Local Arterial Roads (지방도)
    {
      id: id(),
      kind: 'line',
      type: 'road_local',
      points: [
        { x: 2280, y: 420 },
        { x: 2240, y: 840 },
        { x: 2270, y: 1280 },
        { x: 2220, y: 1720 }
      ],
      props: { routeNo: '317', smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'road_local',
      points: [
        { x: 620, y: 180 },
        { x: 850, y: 440 },
        { x: 1040, y: 690 },
        { x: 1050, y: 1180 },
        { x: 1120, y: 1620 }
      ],
      props: { smooth: true }
    },

    // National Highway 315 (국도) crossing ridge & reservoir bridge
    {
      id: id(),
      kind: 'line',
      type: 'road_national',
      points: [
        { x: 60, y: 1080 },
        { x: 460, y: 1020 },
        { x: 880, y: 900 },
        { x: 1280, y: 840 },
        { x: 1660, y: 740 },
        { x: 1860, y: 480 },
        { x: 1960, y: 260 },
        { x: 2340, y: 360 }
      ],
      props: { routeNo: '315', smooth: true }
    },

    // Expressway (고속국도)
    {
      id: id(),
      kind: 'line',
      type: 'road_expressway',
      points: [
        { x: 140, y: 1740 },
        { x: 340, y: 1320 },
        { x: 560, y: 920 },
        { x: 820, y: 540 },
        { x: 1060, y: 180 },
        { x: 1220, y: 20 }
      ],
      props: { routeNo: '1', label: '경부고속도로', smooth: true }
    },

    // High-Speed Rail / Subway (고속철도 + 지하철)
    {
      id: id(),
      kind: 'line',
      type: 'rail_hsr',
      points: [
        { x: 1840, y: 20 },
        { x: 1920, y: 320 },
        { x: 1880, y: 660 },
        { x: 1740, y: 960 }
      ],
      props: { label: '수인·분당선', smooth: true }
    },
    {
      id: id(),
      kind: 'line',
      type: 'rail_subway',
      points: [
        { x: 40, y: 1060 },
        { x: 520, y: 980 },
        { x: 960, y: 880 },
        { x: 1440, y: 820 },
        { x: 1760, y: 710 },
        { x: 1980, y: 320 }
      ],
      props: { label: '수인·분당선', color: '#F5A200', smooth: true }
    },
    { id: id(), kind: 'point', type: 'sym_station', x: 520, y: 980, props: { label: '영통역', color: '#F5A200', stationStyle: 'circle', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 960, y: 880, props: { label: '청명역', color: '#F5A200', stationStyle: 'circle', rotation: 0 } },
    { id: id(), kind: 'point', type: 'sym_station', x: 1760, y: 710, props: { label: '신갈역', color: '#F5A200', stationStyle: 'transfer', rotation: 0 } },

    // Stream flowing into reservoir
    {
      id: id(),
      kind: 'line',
      type: 'river',
      points: [
        { x: 1340, y: 520 },
        { x: 1560, y: 640 },
        { x: 1780, y: 690 },
        { x: 1940, y: 720 }
      ],
      props: { width: 3, label: '', smooth: true }
    },

    // Urban Apartment / Campus Building Clusters (matching Image 2 realism)
    ...[
      // West grid blocks
      [230, 310, 44, 18, 0], [290, 310, 44, 18, 0], [230, 360, 44, 18, 0], [290, 360, 44, 18, 0],
      [380, 295, 55, 16, 0], [455, 295, 42, 16, 0], [380, 340, 55, 16, 0], [455, 340, 42, 16, 0],
      [380, 385, 90, 16, 0],
      [580, 295, 54, 16, 0], [655, 295, 45, 16, 0], [580, 340, 54, 16, 0], [655, 340, 45, 16, 0],
      [230, 470, 50, 16, 0], [300, 470, 50, 16, 0], [230, 515, 50, 16, 0], [300, 515, 50, 16, 0],
      [400, 465, 58, 18, -22], [465, 505, 58, 18, -22], [580, 465, 46, 20, 35], [640, 505, 46, 20, 35],
      [770, 475, 56, 18, -32], [835, 515, 56, 18, -32], [770, 545, 48, 16, 0],
      [240, 640, 52, 18, 0], [310, 640, 52, 18, 0], [240, 690, 52, 18, 0], [310, 690, 52, 18, 0],
      [560, 635, 62, 18, 25], [635, 675, 62, 18, 25], [760, 640, 50, 18, -25], [825, 675, 50, 18, -25],
      [570, 785, 46, 16, 0], [635, 785, 46, 16, 0], [740, 785, 58, 18, 0],
      // University / Campus cluster south of road 315
      [1150, 960, 72, 24, 0], [1150, 1020, 56, 20, 90], [1235, 1010, 68, 22, 0],
      [1160, 1100, 82, 24, 0], [1265, 1145, 48, 22, 90], [1085, 1210, 64, 20, 0]
    ].map(([x, y, w, h, rotation]) => ({
      id: id(),
      kind: 'building',
      type: 'building',
      x,
      y,
      w,
      h,
      props: { rotation, label: '' }
    })),

    // Cartographic Point Symbols
    { id: id(), kind: 'point', type: 'sym_triangulation', x: 1380, y: 270, props: { label: '190.1' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 640, y: 390, props: { label: '108' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 1510, y: 440, props: { label: '153' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 1470, y: 1000, props: { label: '146' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 1480, y: 1430, props: { label: '157' } },
    { id: id(), kind: 'point', type: 'sym_spot_elev', x: 2140, y: 690, props: { label: '84' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 430, y: 550, props: { label: '영동초교' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 1120, y: 940, props: { label: '한국대학교' } },
    { id: id(), kind: 'point', type: 'sym_school', x: 1210, y: 330, props: { label: '신성고교' } },
    { id: id(), kind: 'point', type: 'sym_religion', x: 1220, y: 280, props: { label: '반야사' } },
    { id: id(), kind: 'point', type: 'sym_dong', x: 750, y: 610, props: { label: '영통1동' } },
    { id: id(), kind: 'point', type: 'sym_hospital', x: 350, y: 780, props: { label: '성모병원' } },
    { id: id(), kind: 'point', type: 'sym_bridge', x: 1935, y: 300, props: { label: '하갈교', rotation: 30 } },
    { id: id(), kind: 'point', type: 'sym_mountain', x: 1495, y: 1410, props: { label: '매미산' } },
    { id: id(), kind: 'point', type: 'sym_port', x: 2040, y: 1160, props: { label: '선착장' } },

    // Place Name Labels (지명)
    { id: id(), kind: 'label', type: 'label', x: 1380, y: 225, props: { label: '청명산 (清明山)', labelStyle: 'mountain', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', type: 'label', x: 560, y: 455, props: { label: '영통동 (靈通洞)', labelStyle: 'area', fontSize: 17, rotation: 0 } },
    { id: id(), kind: 'label', x: 1720, y: 980, type: 'label', props: { label: '하갈동', labelStyle: 'area', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', x: 640, y: 1480, type: 'label', props: { label: '서천동 (書川洞)', labelStyle: 'area', fontSize: 16, rotation: 0 } },
    { id: id(), kind: 'label', x: 2020, y: 760, type: 'label', props: { label: '신갈저수지 (新葛貯水池)', labelStyle: 'water', fontSize: 15, rotation: 0 } },
    { id: id(), kind: 'label', x: 2020, y: 1520, type: 'label', props: { label: '신갈저수지', labelStyle: 'water', fontSize: 18, rotation: 0 } },
    { id: id(), kind: 'label', x: 1320, y: 810, type: 'label', props: { label: '쑥고개', labelStyle: 'mountain', fontSize: 12, rotation: -12 } }
  ];

  return features;
}
