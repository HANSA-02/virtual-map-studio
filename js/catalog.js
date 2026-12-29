import { t } from './i18n.js?v=25';

/**
 * Korean Cartographic Symbol Catalog (우리나라 기호 · 공통 기호 · 세계 기호)
 * Faithful to National Geographic Information Institute (국토지리정보원) topographic standards.
 */

export const UNOPENED_ELIGIBLE_TYPES = new Set([
  'road_expressway',
  'road_expressway_oneway',
  'road_national',
  'road_local',
  'road_major',
  'rail_hsr',
  'rail_double',
  'rail_single',
  'rail_subway'
]);

export const SUBWAY_COLORS = [
  { name: '1호선', color: '#0052A4' },
  { name: '2호선', color: '#00A84D' },
  { name: '3호선', color: '#EF7C1C' },
  { name: '4호선', color: '#00A4E3' },
  { name: '5호선', color: '#996CAC' },
  { name: '6호선', color: '#CD7C2F' },
  { name: '7호선', color: '#747F00' },
  { name: '8호선', color: '#E6186C' },
  { name: '9호선', color: '#BDB092' },
  { name: '분당선', color: '#F5A200' },
  { name: '신분당선', color: '#D4003B' },
  { name: '자주', color: '#9333EA' }
];

export const CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'basic', label: '그리기' },
  { id: 'line', label: '노선·도로' },
  { id: 'boundary', label: '경계' },
  { id: 'korea', label: '우리나라' },
  { id: 'common', label: '공통·세계' }
];

export const SYMBOL_CATALOG = [
  // === BASIC DRAWING ===
  {
    id: 'label',
    name: '지명·텍스트',
    shortName: '지명',
    category: 'basic',
    origin: '기본 도구',
    drawMode: 'label',
    defaultProps: { label: '청명산', labelStyle: 'area', fontSize: 15, rotation: 0 },
    description: '지도 위에 산, 동네, 저수지, 시설 등의 지명을 배치합니다. 실제 지도처럼 흰색 테두리(후광)가 적용되어 등고선이나 도로 위에서도 선명하게 읽힙니다.'
  },
  {
    id: 'building',
    name: '건물·단지',
    shortName: '건물',
    category: 'basic',
    origin: '기본 도구',
    drawMode: 'building',
    defaultProps: { label: '', shape: 'rect', rotation: 0 },
    description: '사각형·원형·타원형·ㄱ자·ㄷ자·십자·ㅁ자 중정형 건물을 배치합니다. 건물들을 겹쳐 배치하거나 Shift+클릭으로 여러 개 선택해 하나로 병합할 수도 있습니다.'
  },
  {
    id: 'zone_urban',
    name: '시가지 구역',
    shortName: '시가지',
    category: 'basic',
    origin: '우리나라 기호',
    drawMode: 'polygon',
    defaultProps: { label: '영통동' },
    description: '클릭하여 시가지(도시·주거·상업 밀집 구역) 다각형을 그립니다. 더블클릭 또는 Enter로 완료합니다.'
  },
  {
    id: 'zone_apartment',
    name: '아파트단지 (자동 건물)',
    shortName: '아파트단지',
    category: 'basic',
    origin: '자동 단지',
    drawMode: 'polygon',
    defaultProps: { label: '', density: 'normal', buildingScale: 1, hideColor: false },
    description: '영역을 그리면 지도 축척과 단지 크기에 맞추어 판상형·ㄱ자·탑상형 아파트 동을 자동 배치합니다. 영역 색상(#c48b52)을 끄거나 건물 배치를 다시 만들 수 있습니다.'
  },
  {
    id: 'zone_housing',
    name: '주택·빌라단지 (자동 건물)',
    shortName: '주택단지',
    category: 'basic',
    origin: '자동 단지',
    drawMode: 'polygon',
    defaultProps: { label: '', density: 'normal', buildingScale: 1, hideColor: false },
    description: '영역을 그리면 인접 및 내부 도로 방향에 맞춰 축척 비례 연립·다세대·빌라 건물을 자동 생성합니다. 영역 색상(#FFCC99) 끄기 및 재생성을 지원합니다.'
  },
  {
    id: 'zone_commercial',
    name: '상업단지 (자동 건물)',
    shortName: '상업단지',
    category: 'basic',
    origin: '자동 단지',
    drawMode: 'polygon',
    defaultProps: { label: '', density: 'normal', buildingScale: 1, hideColor: false },
    description: '영역을 그리면 지도 축척과 주변 도로축에 맞춰 상가·오피스·복합 건물을 자동 배치합니다. 영역 색상(#5357b5) 끄기 및 재생성을 지원합니다.'
  },
  {
    id: 'zone_park',
    name: '근린공원 (숲 영역)',
    shortName: '근린공원',
    category: 'basic',
    origin: '우리나라 기호',
    drawMode: 'polygon',
    defaultProps: { label: '근린공원', hideColor: false },
    description: '녹색 공원 영역과 숲(수목) 기호가 함께 표기되는 일반 근린공원·도시 숲 구역을 그립니다.'
  },
  {
    id: 'zone_water',
    name: '저수지·호수',
    shortName: '저수지',
    category: 'basic',
    origin: '우리나라 기호',
    drawMode: 'polygon',
    defaultProps: { label: '신갈저수지' },
    description: '지형 해수면과 별개로 내륙의 호수·저수지·연못 수역을 다각형으로 직접 그립니다.'
  },
  {
    id: 'manual_contour',
    name: '등고선(수동)',
    shortName: '수동등고선',
    category: 'basic',
    origin: '기본 도구',
    drawMode: 'line',
    defaultProps: { elevation: 150, indexContour: true, smooth: true },
    description: '자동 지형 브러시 외에 사용자가 직접 등고선 곡선을 그립니다. 계곡선 여부를 체크하면 고도 수치가 함께 표시됩니다.'
  },

  // === ROADS, RAILWAYS & LINES ===
  {
    id: 'road_expressway',
    name: '고속국도',
    shortName: '고속국도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { routeNo: '1', label: '경부고속도로', smooth: true },
    description: '주황색 외곽선과 노란색 내부 채움, 중앙선으로 표현되는 고속국도 노선입니다. 노선 번호를 입력하면 도로 번호판이 자동으로 붙습니다.'
  },
  {
    id: 'road_expressway_oneway',
    name: '편도 고속국도 (IC·램프)',
    shortName: '편도고속',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { routeNo: '', label: '', smooth: true },
    description: '기존 고속국도의 절반 폭으로 중앙선 없이 그려지는 편도 고속도로·나들목(IC) 연결로입니다. 다른 도로의 끝점·노선 위와 자연스럽게 이어집니다.'
  },
  {
    id: 'road_national',
    name: '국도',
    shortName: '국도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { routeNo: '315', label: '', smooth: true },
    description: '진한 주황-녹청/황색 이중선과 노선 번호 표지(예: 315)로 표현되는 일반 국도입니다. 교차로에서 자연스럽게 병합됩니다.'
  },
  {
    id: 'road_local',
    name: '지방도',
    shortName: '지방도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { routeNo: '317', label: '', smooth: true },
    description: '연한 황토색/분홍 테두리의 지방도입니다. 도심과 외곽을 잇는 간선 도로를 그릴 때 사용합니다.'
  },
  {
    id: 'road_major',
    name: '주요·시내도로',
    shortName: '시내도로',
    category: 'line',
    origin: '공통/세계 기호',
    drawMode: 'line',
    defaultProps: { routeNo: '', label: '', smooth: false },
    description: '단지 내부 도로, 이면도로, 주요 도로를 그립니다. 직선 격자 도심을 그릴 때는 곡선 보간을 끄면 깔끔합니다.'
  },
  {
    id: 'rail_hsr',
    name: '고속철도',
    shortName: '고속철도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '경부고속철도', smooth: true },
    description: '파란색과 흰색이 교차하는 고속철도(KTX/SRT) 노선입니다.'
  },
  {
    id: 'rail_double',
    name: '복선철도',
    shortName: '복선철도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '검은색과 흰색이 굵게 교차하는 복선 철도 노선입니다.'
  },
  {
    id: 'rail_single',
    name: '단선철도',
    shortName: '단선철도',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '검은 실선에 침목 눈금이 교차하는 단선 철도입니다.'
  },
  {
    id: 'rail_subway',
    name: '지하철 노선',
    shortName: '지하철',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '분당선', color: '#9333EA', smooth: true },
    description: '색상을 자유롭게 지정할 수 있는 도시철도/지하철 노선입니다. 노선을 그린 뒤 [지하철역] 기호로 노선 위 원하는 위치에 역을 설치하세요.'
  },
  {
    id: 'sym_station',
    name: '지하철역',
    shortName: '지하철역',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '영통역', color: '#9333EA', stationStyle: 'circle', rotation: 0 },
    description: '지하철·철도 노선 위를 클릭하면 노선에 정확히 맞춰 역이 설치되며 노선 색상이 자동 적용됩니다. 일반역·환승역·사각역 모양과 색상을 자유롭게 변경할 수 있습니다.'
  },
  {
    id: 'river',
    name: '하천',
    shortName: '하천',
    category: 'line',
    origin: '공통 기호',
    drawMode: 'line',
    defaultProps: { label: '원천리천', smooth: true, width: 3 },
    description: '푸른색 곡선으로 강·하천·계곡 물줄기를 그립니다. 굵기(폭)를 조절해 대하천과 소하천을 구분할 수 있습니다.'
  },
  {
    id: 'canal',
    name: '운하',
    shortName: '운하',
    category: 'line',
    origin: '공통 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '수직 눈금이 붙은 인공 수로(운하)를 그립니다.'
  },
  {
    id: 'levee',
    name: '제방',
    shortName: '제방',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '하천이나 해안을 따라 축조된 둑·제방을 그립니다.'
  },
  {
    id: 'wall',
    name: '성곽',
    shortName: '성곽',
    category: 'line',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '수원화성', smooth: true },
    description: '요철(성가퀴) 모양의 역사적 성곽·산성 선을 그립니다.'
  },
  {
    id: 'route_sea',
    name: '항로',
    shortName: '항로',
    category: 'line',
    origin: '공통 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '해상 선박 이동 경로(항로)를 파란색 점선/실선으로 그립니다.'
  },
  {
    id: 'route_air',
    name: '항공로',
    shortName: '항공로',
    category: 'line',
    origin: '공통 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '항공기 비행 노선(항공로)을 분홍색 선으로 그립니다.'
  },
  {
    id: 'pipe_oil',
    name: '원유 파이프라인',
    shortName: '원유관',
    category: 'line',
    origin: '세계 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '눈금이 있는 검은색 원유 수송관 노선입니다.'
  },
  {
    id: 'pipe_gas',
    name: '가스 파이프라인',
    shortName: '가스관',
    category: 'line',
    origin: '세계 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '눈금이 있는 붉은색 천연가스 수송관 노선입니다.'
  },

  // === BOUNDARIES ===
  {
    id: 'bound_national',
    name: '국계',
    shortName: '국계',
    category: 'boundary',
    origin: '우리나라/세계 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '국가 간 국경선을 표현하는 가장 굵은 1점 쇄선(자주색 후광 포함)입니다.'
  },
  {
    id: 'bound_province',
    name: '특별시·광역시·도계',
    shortName: '시·도계',
    category: 'boundary',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '특별시, 광역시, 도의 행정 경계를 나타내는 보라색 2점 쇄선입니다.'
  },
  {
    id: 'bound_city',
    name: '시·군·구계',
    shortName: '시군구계',
    category: 'boundary',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '시·군·구 기초자치단체 경계를 나타내는 1점 쇄선입니다.'
  },
  {
    id: 'bound_town',
    name: '읍·면·동계',
    shortName: '읍면동계',
    category: 'boundary',
    origin: '우리나라 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '읍·면·동 행정동 경계를 나타내는 가는 쇄선입니다.'
  },
  {
    id: 'bound_disputed',
    name: '분쟁 중인 국계',
    shortName: '분쟁국계',
    category: 'boundary',
    origin: '세계 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '영유권 분쟁 지역이나 휴전선 등 미확정 국경을 나타내는 붉은 점선입니다.'
  },
  {
    id: 'bound_state',
    name: '주성계',
    shortName: '주성계',
    category: 'boundary',
    origin: '세계 기호',
    drawMode: 'line',
    defaultProps: { label: '', smooth: true },
    description: '외국의 주(State)·성(Province) 경계를 나타내는 가는 보라 점선입니다.'
  },

  // === KOREA SYMBOLS & ZONES ===
  {
    id: 'sym_gov',
    name: '중앙청·정부청사',
    shortName: '정부청사',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '정부청사' },
    description: '중앙행정기관, 부청, 도청 및 정부청사 위치를 나타냅니다.'
  },
  {
    id: 'sym_cityhall',
    name: '시청',
    shortName: '시청',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '수원시청' },
    description: '시청 또는 특별·광역시청 위치를 나타내는 이중 동심원(중심 채움) 기호입니다.'
  },
  {
    id: 'sym_county',
    name: '군청',
    shortName: '군청',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '군청' },
    description: '군청 및 구청 소재지를 나타내는 이중 동심원 기호입니다.'
  },
  {
    id: 'sym_dong',
    name: '동 주민센터',
    shortName: '주민센터',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '영통1동' },
    description: '읍·면·동 행정복지센터(주민센터)를 나타내는 작은 원 기호입니다.'
  },
  {
    id: 'sym_bridge',
    name: '고개 및 교량',
    shortName: '교량·고개',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '하갈교', rotation: 0, length: 22, width: 12 },
    description: '하천이나 도로 교차 지점의 다리(교량)·고개를 표시합니다. 길이·폭·회전 핸들로 입체 교차로와 도로 폭에 자유롭게 맞출 수 있습니다.'
  },
  {
    id: 'sym_school',
    name: '학교',
    shortName: '학교',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '영동초교' },
    description: '초등학교, 중·고등학교, 대학교 등 교육기관 기호입니다.'
  },
  {
    id: 'sym_religion',
    name: '종교시설',
    shortName: '종교시설',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '반야사' },
    description: '사찰, 교회, 성당 등 종교시설을 나타냅니다.'
  },
  {
    id: 'sym_hospital',
    name: '병원',
    shortName: '병원',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '병원' },
    description: '종합병원 및 의료기관 기호입니다.'
  },
  {
    id: 'sym_post',
    name: '우체국',
    shortName: '우체국',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '우체국' },
    description: '우체국(우편취급국) 위치를 표시합니다.'
  },
  {
    id: 'sym_fire',
    name: '소방서',
    shortName: '소방서',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '소방서' },
    description: '소방서 및 119안전센터 위치를 붉은 불꽃 기호로 표시합니다.'
  },
  {
    id: 'sym_police',
    name: '경찰서',
    shortName: '경찰서',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '경찰서' },
    description: '경찰서·지구대·파출소 위치를 파란 방패와 별 기호로 표시합니다.'
  },
  {
    id: 'sym_library',
    name: '도서관',
    shortName: '도서관',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '도서관' },
    description: '시립·구립·공공 도서관 위치를 펼쳐진 책 기호로 표시합니다.'
  },
  {
    id: 'sym_agency',
    name: '정부기관',
    shortName: '정부기관',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '정부기관' },
    description: '공공기관, 행정·사법기관 및 공공청사 위치를 기둥 청사 기호로 표시합니다.'
  },
  {
    id: 'sym_parking',
    name: '주차장',
    shortName: '주차장',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '주차장' },
    description: '공영주차장·노외주차장·환승주차장 위치를 파란 원형 P 기호로 표시합니다.'
  },
  {
    id: 'sym_crossing',
    name: '철도건널목',
    shortName: '건널목',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '', scale: 0.9 },
    description: '철도와 도로가 평면 교차하는 지점에 세우는 삼각형 철도건널목 주의 표지입니다.'
  },
  {
    id: 'sym_heritage',
    name: '명승 고적',
    shortName: '명승고적',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '사적지' },
    description: '문화재, 명승지, 고적지 위치를 표시하는 삼점(∴) 기호입니다.'
  },
  {
    id: 'sym_tomb',
    name: '능묘',
    shortName: '능묘',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '왕릉' },
    description: '왕릉, 고분, 주요 묘역을 나타냅니다.'
  },
  {
    id: 'sym_hotspring',
    name: '온천',
    shortName: '온천',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '온천' },
    description: '온천지 및 온천욕장을 나타냅니다.'
  },
  {
    id: 'sym_hydro',
    name: '수력 발전소',
    shortName: '수력발전',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '수력발전소' },
    description: '댐·하천 유량을 이용하는 수력 발전소 기호입니다.'
  },
  {
    id: 'sym_thermal',
    name: '화력 발전소',
    shortName: '화력발전',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '화력발전소' },
    description: '화력·복합화력 발전소 기호입니다.'
  },
  {
    id: 'sym_beach',
    name: '해수욕장',
    shortName: '해수욕장',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '해수욕장' },
    description: '해안가의 해수욕장을 파라솔 기호로 표시합니다.'
  },
  {
    id: 'sym_factory',
    name: '공장',
    shortName: '공장',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '공업단지' },
    description: '제조 공장 및 산업시설 위치를 톱니바퀴 기호로 표시합니다.'
  },
  {
    id: 'zone_natpark',
    name: '국립 공원',
    shortName: '국립공원',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'polygon',
    defaultProps: { label: '국립공원' },
    description: '주황색 점선 경계와 연한 음영으로 국립공원 지정 구역을 그립니다.'
  },
  {
    id: 'zone_provpark',
    name: '도립 공원',
    shortName: '도립공원',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'point',
    defaultProps: { label: '도립공원' },
    description: '도립공원 위치를 녹색 산형 기호로 표시합니다.'
  },
  {
    id: 'zone_greenbelt',
    name: '개발 제한 구역',
    shortName: '그린벨트',
    category: 'korea',
    origin: '우리나라 기호',
    drawMode: 'polygon',
    defaultProps: { label: '개발제한구역' },
    description: '녹색 점선과 연녹색 채움으로 개발제한구역(그린벨트)을 그립니다.'
  },

  // === COMMON & WORLD SYMBOLS ===
  {
    id: 'sym_triangulation',
    name: '삼각점 (△)',
    shortName: '삼각점',
    category: 'common',
    origin: '지형도 기호',
    drawMode: 'point',
    defaultProps: { label: '190.1' },
    description: '측량 기준점인 삼각점(△)과 해발 고도(예: 190.1)를 표시합니다.'
  },
  {
    id: 'sym_spot_elev',
    name: '표고점 (×)',
    shortName: '표고점',
    category: 'common',
    origin: '지형도 기호',
    drawMode: 'point',
    defaultProps: { label: '146' },
    description: '지표면 주요 지점의 해발 고도를 붉은 × 표시와 숫자로 표기합니다.'
  },
  {
    id: 'sym_mountain',
    name: '산 봉우리 (▲)',
    shortName: '산',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '매미산 157m' },
    description: '주요 산 정상 봉우리를 검은 삼각형(▲)으로 표시합니다.'
  },
  {
    id: 'sym_volcano',
    name: '화산',
    shortName: '화산',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '백두산' },
    description: '화산 및 휴화산 봉우리를 붉은 삼각형으로 표시합니다.'
  },
  {
    id: 'sym_port',
    name: '항구',
    shortName: '항구',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '무역항' },
    description: '항구 및 포구 위치를 닻(⚓) 기호로 표시합니다.'
  },
  {
    id: 'sym_lighthouse',
    name: '등대',
    shortName: '등대',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '등대' },
    description: '해안 및 도서 지역의 등대 위치를 표시합니다.'
  },
  {
    id: 'sym_airport',
    name: '비행장·공항',
    shortName: '비행장',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '국제공항' },
    description: '공항 및 비행장 위치를 원 안의 비행기 기호로 표시합니다.'
  },
  {
    id: 'sym_dam',
    name: '댐',
    shortName: '댐',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '다목적댐', rotation: 0 },
    description: '하천을 가로막는 댐 시설 기호입니다.'
  },
  {
    id: 'sym_waterfall',
    name: '폭포',
    shortName: '폭포',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '폭포' },
    description: '하천·계곡의 폭포 위치를 표시합니다.'
  },
  {
    id: 'sym_mine',
    name: '광산',
    shortName: '광산',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'point',
    defaultProps: { label: '광산' },
    description: '광물 채굴 광산 위치를 교차 곡괭이 기호로 표시합니다.'
  },
  {
    id: 'sym_capital',
    name: '수도',
    shortName: '수도',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '서울' },
    description: '국가 수도 위치를 자주색 이중 사각형으로 표시합니다.'
  },
  {
    id: 'sym_city_3m',
    name: '300만 이상 도시',
    shortName: '대도시',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '부산' },
    description: '인구 300만 이상 거대 도시 기호입니다.'
  },
  {
    id: 'sym_city_1m',
    name: '100~300만 도시',
    shortName: '100만도시',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '수원' },
    description: '인구 100만~300만 도시 기호입니다.'
  },
  {
    id: 'sym_city_500k',
    name: '50~100만 도시',
    shortName: '50만도시',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '용인' },
    description: '인구 50만~100만 도시 기호입니다.'
  },
  {
    id: 'sym_oil',
    name: '유전',
    shortName: '유전',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '유전' },
    description: '석유 시추 유전 기호입니다.'
  },
  {
    id: 'sym_gas',
    name: '천연 가스',
    shortName: '천연가스',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '가스전' },
    description: '천연가스 산지 기호입니다.'
  },
  {
    id: 'sym_refinery',
    name: '정유소',
    shortName: '정유소',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'point',
    defaultProps: { label: '정유소' },
    description: '석유 정제 시설(정유소) 기호입니다.'
  },
  {
    id: 'zone_wetland',
    name: '습지',
    shortName: '습지',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'polygon',
    defaultProps: { label: '습지' },
    description: '습지·늪지대 구역을 물결/수초 무늬로 그립니다.'
  },
  {
    id: 'zone_desert',
    name: '사막',
    shortName: '사막',
    category: 'common',
    origin: '공통 기호',
    drawMode: 'polygon',
    defaultProps: { label: '사막' },
    description: '사막·사구 지대를 점묘 무늬로 그립니다.'
  },
  {
    id: 'zone_glacier',
    name: '빙하',
    shortName: '빙하',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'polygon',
    defaultProps: { label: '빙하' },
    description: '만년설 및 빙하 지대를 하늘색 물결 경계로 그립니다.'
  },
  {
    id: 'zone_coral',
    name: '산호초',
    shortName: '산호초',
    category: 'common',
    origin: '세계 기호',
    drawMode: 'polygon',
    defaultProps: { label: '산호초' },
    description: '해안의 산호초 지대를 붉은 점선 테두리로 그립니다.'
  }
];

export const SYMBOL_MAP = Object.fromEntries(SYMBOL_CATALOG.map((s) => [s.id, s]));

/**
 * Draw a crisp vector preview of any symbol onto a thumbnail canvas (e.g., 34x30 or 38x32)
 */
export function drawSymbolThumbnail(ctx, symbolId, width, height) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;

  const sym = SYMBOL_MAP[symbolId];
  if (!sym) {
    ctx.restore();
    return;
  }

  if (sym.drawMode === 'label') {
    const sample = t('thumbLabelSample');
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(sample, cx, cy);
    ctx.fillStyle = '#1f2937';
    ctx.fillText(sample, cx, cy);
    ctx.restore();
    return;
  }

  if (sym.drawMode === 'building') {
    ctx.fillStyle = '#4b5563';
    // Rect + L-shape + Circle preview
    ctx.fillRect(cx - 11, cy - 8, 10, 6);
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 8);
    ctx.lineTo(cx + 6, cy - 8);
    ctx.lineTo(cx + 6, cy - 2);
    ctx.lineTo(cx + 11, cy - 2);
    ctx.lineTo(cx + 11, cy + 2);
    ctx.lineTo(cx + 2, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 5, cy + 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (sym.drawMode === 'line') {
    drawLinePreview(ctx, symbolId, 4, cy, width - 4, cy);
    ctx.restore();
    return;
  }

  if (sym.drawMode === 'polygon') {
    drawZonePreview(ctx, symbolId, cx, cy, width * 0.36, height * 0.32);
    ctx.restore();
    return;
  }

  // Point symbol
  drawPointSymbol(ctx, symbolId, cx, cy, 1.0);
  ctx.restore();
}

function drawLinePreview(ctx, id, x1, y1, x2, y2) {
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  const line = (color, w, dash = []) => {
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  switch (id) {
    case 'manual_contour':
      ctx.beginPath();
      ctx.strokeStyle = '#5c8e5b';
      ctx.lineWidth = 1.6;
      ctx.moveTo(x1, y1 + 4);
      ctx.bezierCurveTo(x1 + 8, y1 - 6, x2 - 8, y1 - 6, x2, y1 + 4);
      ctx.stroke();
      break;
    case 'road_expressway':
      line('#d97706', 6);
      line('#fde047', 3.4);
      line('#d97706', 0.8);
      break;
    case 'road_expressway_oneway':
      line('#d97706', 3.5);
      line('#fde047', 1.9);
      break;
    case 'road_national':
      line('#ea580c', 5);
      line('#fed7aa', 2.6);
      break;
    case 'road_local':
      line('#d97706', 3.6);
      line('#fef9c3', 1.8);
      break;
    case 'road_major':
      line('#64748b', 3.2);
      line('#ffffff', 1.6);
      break;
    case 'rail_hsr':
      line('#1d4ed8', 3.2);
      line('#ffffff', 1.8, [5, 5]);
      break;
    case 'rail_double':
      line('#111827', 3);
      line('#ffffff', 1.6, [5, 5]);
      break;
    case 'rail_single':
      line('#111827', 1.4);
      for (let x = x1 + 4; x < x2 - 2; x += 6) {
        ctx.beginPath();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.2;
        ctx.moveTo(x, y1 - 3);
        ctx.lineTo(x, y1 + 3);
        ctx.stroke();
      }
      break;
    case 'rail_subway':
      line('#9333ea', 2);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#9333ea';
      ctx.lineWidth = 1.4;
      ctx.fillRect((x1 + x2) / 2 - 4, y1 - 2.5, 8, 5);
      ctx.strokeRect((x1 + x2) / 2 - 4, y1 - 2.5, 8, 5);
      break;
    case 'river':
      ctx.beginPath();
      ctx.strokeStyle = '#3b9ae1';
      ctx.lineWidth = 2.6;
      ctx.moveTo(x1, y1 + 3);
      ctx.bezierCurveTo(x1 + 8, y1 - 5, x2 - 8, y1 + 5, x2, y1 - 3);
      ctx.stroke();
      break;
    case 'canal':
      line('#0284c7', 2);
      for (let x = x1 + 3; x < x2 - 2; x += 5) {
        ctx.beginPath();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1;
        ctx.moveTo(x, y1 - 3.5);
        ctx.lineTo(x, y1);
        ctx.stroke();
      }
      break;
    case 'levee':
      line('#d97706', 1.8);
      for (let x = x1 + 3; x < x2 - 2; x += 4) {
        ctx.beginPath();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1;
        ctx.moveTo(x, y1 - 3);
        ctx.lineTo(x, y1 + 3);
        ctx.stroke();
      }
      break;
    case 'wall':
      ctx.beginPath();
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.4;
      let step = 4;
      ctx.moveTo(x1, y1 + 2);
      for (let x = x1; x < x2; x += step * 2) {
        ctx.lineTo(x, y1 - 2);
        ctx.lineTo(x + step, y1 - 2);
        ctx.lineTo(x + step, y1 + 2);
        ctx.lineTo(Math.min(x2, x + step * 2), y1 + 2);
      }
      ctx.stroke();
      break;
    case 'route_sea':
      line('#2563eb', 1.5, [4, 3]);
      break;
    case 'route_air':
      line('#ec4899', 1.5, [5, 3]);
      break;
    case 'pipe_oil':
      line('#111827', 1.4);
      for (let x = x1 + 5; x < x2 - 2; x += 7) {
        ctx.beginPath();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.2;
        ctx.moveTo(x, y1 - 3);
        ctx.lineTo(x, y1 + 3);
        ctx.stroke();
      }
      break;
    case 'pipe_gas':
      line('#e11d48', 1.4);
      for (let x = x1 + 5; x < x2 - 2; x += 7) {
        ctx.beginPath();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.2;
        ctx.moveTo(x, y1 - 3);
        ctx.lineTo(x, y1 + 3);
        ctx.stroke();
      }
      break;
    case 'bound_national':
      line('rgba(190, 24, 93, 0.25)', 6);
      line('#831843', 2, [7, 2, 2, 2]);
      break;
    case 'bound_province':
      line('rgba(147, 51, 234, 0.16)', 4.5);
      line('#7e22ce', 1.8, [6, 2, 1.5, 2, 1.5, 2]);
      break;
    case 'bound_city':
      line('#4c1d95', 1.4, [5, 2, 1.5, 2]);
      break;
    case 'bound_town':
      line('#6b7280', 1.1, [4, 2, 1, 2, 1, 2]);
      break;
    case 'bound_disputed':
      line('#dc2626', 1.8, [2, 2]);
      break;
    case 'bound_state':
      line('#9333ea', 1.4, [2, 2]);
      break;
    default:
      line('#334155', 2);
  }
  ctx.setLineDash([]);
}

function drawZonePreview(ctx, id, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  switch (id) {
    case 'zone_urban':
      ctx.fillStyle = 'rgba(244, 182, 210, 0.55)';
      ctx.fill();
      ctx.strokeStyle = '#db2777';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.6, cy);
      ctx.lineTo(cx + rx * 0.6, cy);
      ctx.moveTo(cx, cy - ry * 0.6);
      ctx.lineTo(cx, cy + ry * 0.6);
      ctx.stroke();
      break;
    case 'zone_apartment':
      ctx.fillStyle = 'rgba(196, 139, 82, 0.45)';
      ctx.fill();
      ctx.strokeStyle = '#c48b52';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 6.5, cy - 4.5, 6, 2.3);
      ctx.fillRect(cx + 1, cy - 3.5, 5.5, 2.3);
      ctx.fillRect(cx - 5, cy + 1, 7, 2.3);
      break;
    case 'zone_housing':
      ctx.fillStyle = 'rgba(255, 204, 153, 0.62)';
      ctx.fill();
      ctx.strokeStyle = '#d99b52';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 6, cy - 4, 3.2, 2.6);
      ctx.fillRect(cx - 1.5, cy - 4, 3.2, 2.6);
      ctx.fillRect(cx + 3, cy - 4, 3.2, 2.6);
      ctx.fillRect(cx - 6, cy + 1, 3.2, 2.6);
      ctx.fillRect(cx - 1.5, cy + 1, 3.2, 2.6);
      ctx.fillRect(cx + 3, cy + 1, 3.2, 2.6);
      break;
    case 'zone_commercial':
      ctx.fillStyle = 'rgba(83, 87, 181, 0.42)';
      ctx.fill();
      ctx.strokeStyle = '#5357b5';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 6, cy - 4.5, 5, 4);
      ctx.fillRect(cx + 0.5, cy - 4.5, 5.5, 3);
      ctx.fillRect(cx - 4, cy + 0.8, 8, 3.6);
      break;
    case 'zone_park':
      ctx.fillStyle = 'rgba(176, 224, 152, 0.65)';
      ctx.fill();
      ctx.strokeStyle = '#5c9c4a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#3f7d34';
      [
        [cx - 4.5, cy - 1.5],
        [cx + 4.5, cy - 1.2],
        [cx, cy + 2.2]
      ].forEach(([tx, ty]) => {
        ctx.beginPath();
        ctx.arc(tx, ty - 1.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(tx - 0.5, ty + 0.4, 1, 2);
      });
      break;
    case 'zone_water':
      ctx.fillStyle = '#bce2f7';
      ctx.fill();
      ctx.strokeStyle = '#2e6da4';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    case 'zone_natpark':
      ctx.fillStyle = 'rgba(253, 186, 116, 0.45)';
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    case 'zone_greenbelt':
      ctx.fillStyle = 'rgba(134, 239, 172, 0.45)';
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    case 'zone_wetland':
      ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 5 - 3, cy + (i % 2) * 3);
        ctx.lineTo(cx + i * 5 + 3, cy + (i % 2) * 3);
        ctx.stroke();
      }
      break;
    case 'zone_desert':
      ctx.fillStyle = 'rgba(253, 230, 138, 0.55)';
      ctx.fill();
      ctx.fillStyle = '#92400e';
      for (let dx = -6; dx <= 6; dx += 4) {
        for (let dy = -3; dy <= 3; dy += 3) {
          ctx.fillRect(cx + dx, cy + dy, 1.2, 1.2);
        }
      }
      break;
    case 'zone_glacier':
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    case 'zone_coral':
      ctx.fillStyle = 'rgba(254, 205, 211, 0.35)';
      ctx.fill();
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    default:
      ctx.strokeStyle = '#475569';
      ctx.stroke();
  }
  ctx.setLineDash([]);
}

/**
 * Draw any point symbol centered at (x, y) with given scale.
 */
export function drawPointSymbol(ctx, id, x, y, scale = 1, rotationDeg = 0, props = {}) {
  ctx.save();
  ctx.translate(x, y);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  // Helper for white halo under crisp symbols
  const strokeColor = '#111827';

  switch (id) {
    case 'sym_station': {
      const col = props.color || '#9333EA';
      const st = props.stationStyle || 'circle';
      if (st === 'rect') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.fillRect(-5.5, -3.5, 11, 7);
        ctx.strokeRect(-5.5, -3.5, 11, 7);
      } else if (st === 'transfer') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'sym_gov':
    case 'sym_capital': {
      ctx.fillStyle = '#be185d';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-5.5, -5.5, 11, 11);
      ctx.strokeRect(-5.5, -5.5, 11, 11);
      ctx.strokeRect(-2.5, -2.5, 5, 5);
      break;
    }
    case 'sym_cityhall': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      break;
    }
    case 'sym_county': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'sym_dong': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'sym_bridge': {
      const hasCustomSize = props.length != null || props.width != null;
      const hl = hasCustomSize ? Math.max(4, (Number(props.length) || 22) * 0.5) : 7.5;
      const hw = hasCustomSize ? Math.max(2, (Number(props.width) || 12) * 0.5) : 3.8;
      const fl = Math.min(5, Math.max(2, hl * 0.22));
      const fh = Math.min(5, Math.max(1.8, hw * 0.42));
      const bend = hasCustomSize ? (Number(props.bend) || 0) : 0;

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = hasCustomSize ? 1.8 : 1.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();

      if (Math.abs(bend) < 0.4) {
        ctx.moveTo(-hl, -(hw + fh));
        ctx.lineTo(-hl + fl, -hw);
        ctx.lineTo(hl - fl, -hw);
        ctx.lineTo(hl, -(hw + fh));
        ctx.moveTo(-hl, hw + fh);
        ctx.lineTo(-hl + fl, hw);
        ctx.lineTo(hl - fl, hw);
        ctx.lineTo(hl, hw + fh);
      } else {
        const steps = 18;
        const topPts = [];
        const botPts = [];
        const tangents = [];
        const normals = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = (2 * t - 1) * hl;
          const y = 4 * t * (1 - t) * bend;
          const dx = 2 * hl;
          const dy = 4 * (1 - 2 * t) * bend;
          const len = Math.hypot(dx, dy) || 1;
          const tx = dx / len;
          const ty = dy / len;
          const nx = -ty;
          const ny = tx;
          tangents.push({ x: tx, y: ty });
          normals.push({ x: nx, y: ny });
          topPts.push({ x: x - nx * hw, y: y - ny * hw });
          botPts.push({ x: x + nx * hw, y: y + ny * hw });
        }

        const t0 = tangents[0], n0 = normals[0];
        const t1 = tangents[steps], n1 = normals[steps];
        const wf = fl * 0.85;

        // Top curved parapet + tangent-aligned wing flares
        ctx.moveTo(topPts[0].x - t0.x * wf - n0.x * fh, topPts[0].y - t0.y * wf - n0.y * fh);
        ctx.lineTo(topPts[0].x, topPts[0].y);
        for (let i = 1; i <= steps; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
        ctx.lineTo(topPts[steps].x + t1.x * wf - n1.x * fh, topPts[steps].y + t1.y * wf - n1.y * fh);

        // Bottom curved parapet + tangent-aligned wing flares
        ctx.moveTo(botPts[0].x - t0.x * wf + n0.x * fh, botPts[0].y - t0.y * wf + n0.y * fh);
        ctx.lineTo(botPts[0].x, botPts[0].y);
        for (let i = 1; i <= steps; i++) ctx.lineTo(botPts[i].x, botPts[i].y);
        ctx.lineTo(botPts[steps].x + t1.x * wf + n1.x * fh, botPts[steps].y + t1.y * wf + n1.y * fh);
      }
      ctx.stroke();
      break;
    }
    case 'sym_school': {
      ctx.fillStyle = strokeColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      // Flagpole + pennant + school base
      ctx.beginPath();
      ctx.moveTo(-5, 5);
      ctx.lineTo(5, 5);
      ctx.lineTo(5, 1.5);
      ctx.lineTo(-5, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1, 1.5);
      ctx.lineTo(-1, -6.5);
      ctx.lineTo(5, -4);
      ctx.lineTo(-1, -1.5);
      ctx.stroke();
      ctx.fill();
      break;
    }
    case 'sym_religion': {
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 1, 4.5, Math.PI, 0);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cross on top
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(0, -3);
      ctx.moveTo(-2, -5);
      ctx.lineTo(2, -5);
      ctx.stroke();
      break;
    }
    case 'sym_hospital': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-1.3, -3.6, 2.6, 7.2);
      ctx.fillRect(-3.6, -1.3, 7.2, 2.6);
      break;
    }
    case 'sym_post': {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(6, -3);
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -3);
      ctx.lineTo(0, 5);
      ctx.stroke();
      break;
    }
    case 'sym_fire': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(0, -4.1);
      ctx.bezierCurveTo(2.8, -1.8, 3.3, 1.0, 2.2, 2.9);
      ctx.quadraticCurveTo(0, 4.3, -2.2, 2.9);
      ctx.bezierCurveTo(-3.3, 1.0, -2.6, -1.6, 0, -4.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -1.0);
      ctx.quadraticCurveTo(1.3, 0.8, 0.7, 2.2);
      ctx.quadraticCurveTo(0, 2.8, -0.7, 2.2);
      ctx.quadraticCurveTo(-1.3, 0.8, 0, -1.0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_police': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4.8, -3.8);
      ctx.lineTo(4.2, 1.6);
      ctx.quadraticCurveTo(3.2, 4.3, 0, 5.8);
      ctx.quadraticCurveTo(-3.2, 4.3, -4.2, 1.6);
      ctx.lineTo(-4.8, -3.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 2.7 : 1.15;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const sx = Math.cos(a) * r;
        const sy = 0.2 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_library': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -3.2);
      ctx.quadraticCurveTo(-2.8, -4.4, -5.4, -3.4);
      ctx.lineTo(-5.4, 3.6);
      ctx.quadraticCurveTo(-2.8, 2.7, 0, 4.1);
      ctx.quadraticCurveTo(2.8, 2.7, 5.4, 3.6);
      ctx.lineTo(5.4, -3.4);
      ctx.quadraticCurveTo(2.8, -4.4, 0, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -3.2);
      ctx.lineTo(0, 4.1);
      ctx.moveTo(-3.8, -1.3);
      ctx.lineTo(-1.3, -1.0);
      ctx.moveTo(-3.8, 0.7);
      ctx.lineTo(-1.3, 1.0);
      ctx.moveTo(1.3, -1.0);
      ctx.lineTo(3.8, -1.3);
      ctx.moveTo(1.3, 1.0);
      ctx.lineTo(3.8, 0.7);
      ctx.stroke();
      break;
    }
    case 'sym_agency': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -5.4);
      ctx.lineTo(5.4, -2.1);
      ctx.lineTo(-5.4, -2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-4.4, -2.1, 8.8, 5.7);
      ctx.beginPath();
      ctx.moveTo(-3.2, -2.1);
      ctx.lineTo(-3.2, 3.6);
      ctx.moveTo(0, -2.1);
      ctx.lineTo(0, 3.6);
      ctx.moveTo(3.2, -2.1);
      ctx.lineTo(3.2, 3.6);
      ctx.moveTo(-5.4, 3.6);
      ctx.lineTo(5.4, 3.6);
      ctx.moveTo(-5.8, 5.1);
      ctx.lineTo(5.8, 5.1);
      ctx.stroke();
      break;
    }
    case 'sym_parking': {
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 7.6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', 0.2, 0.5);
      break;
    }
    case 'sym_crossing': {
      // Korean railroad crossing warning sign (red-bordered yellow rounded triangle + steam locomotive)
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -6.4);
      ctx.lineTo(6.2, 4.5);
      ctx.lineTo(-6.2, 4.5);
      ctx.closePath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, -4.1);
      ctx.lineTo(4.0, 3.0);
      ctx.lineTo(-4.0, 3.0);
      ctx.closePath();
      ctx.fillStyle = '#facc15';
      ctx.fill();

      // Miniature black steam locomotive + smoke silhouette
      ctx.fillStyle = '#111827';
      ctx.fillRect(-2.1, 0.3, 3.3, 1.5); // boiler
      ctx.fillRect(0.6, -0.5, 1.4, 2.3); // cab
      ctx.fillRect(-1.7, -0.8, 0.7, 1.2); // smokestack
      // wheels
      [-1.5, -0.3, 1.1].forEach((wx) => {
        ctx.beginPath();
        ctx.arc(wx, 2.1, 0.52, 0, Math.PI * 2);
        ctx.fill();
      });
      // puffing smoke trail
      [
        [-1.1, -1.5, 0.5],
        [-0.3, -2.0, 0.65],
        [0.6, -2.1, 0.55]
      ].forEach(([sx, sy, sr]) => {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'sym_heritage': {
      ctx.fillStyle = '#db2777';
      [
        [0, -3.5],
        [-3.5, 2.5],
        [3.5, 2.5]
      ].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'sym_tomb': {
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-5, -4);
      ctx.lineTo(5, -4);
      ctx.moveTo(-2.5, -4);
      ctx.lineTo(-2.5, 5);
      ctx.moveTo(2.5, -4);
      ctx.lineTo(2.5, 5);
      ctx.stroke();
      break;
    }
    case 'sym_hotspring': {
      ctx.strokeStyle = '#db2777';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 3.5, 5.5, 2.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      [-2.8, 0, 2.8].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(ox, 1);
        ctx.quadraticCurveTo(ox - 1.5, -2, ox + 0.5, -5);
        ctx.stroke();
      });
      break;
    }
    case 'sym_hydro':
    case 'sym_thermal': {
      const col = id === 'sym_hydro' ? '#0284c7' : '#db2777';
      ctx.strokeStyle = col;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6.5, 4);
      ctx.lineTo(6.5, -4);
      ctx.moveTo(0, -6.5);
      ctx.lineTo(0, 6.5);
      ctx.stroke();
      break;
    }
    case 'sym_beach': {
      ctx.fillStyle = '#ec4899';
      ctx.strokeStyle = '#be185d';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 1, 6, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, 6.5);
      ctx.stroke();
      break;
    }
    case 'sym_factory': {
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4.2, Math.sin(a) * 4.2);
        ctx.lineTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
        ctx.stroke();
      }
      break;
    }
    case 'zone_provpark': {
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(-5.5, 4);
      ctx.lineTo(5.5, 4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_triangulation': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(-5, 4);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(0, 1.2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sym_spot_elev': {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-3, -3);
      ctx.lineTo(3, 3);
      ctx.moveTo(3, -3);
      ctx.lineTo(-3, 3);
      ctx.stroke();
      break;
    }
    case 'sym_mountain':
    case 'sym_volcano': {
      ctx.fillStyle = id === 'sym_volcano' ? '#dc2626' : '#111827';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(-5, 4.5);
      ctx.lineTo(5, 4.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_port': {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -4, 1.8, 0, Math.PI * 2);
      ctx.moveTo(0, -2.2);
      ctx.lineTo(0, 5.5);
      ctx.moveTo(-3.5, 0);
      ctx.lineTo(3.5, 0);
      ctx.moveTo(-5, 2.5);
      ctx.quadraticCurveTo(0, 7.5, 5, 2.5);
      ctx.stroke();
      break;
    }
    case 'sym_lighthouse': {
      ctx.strokeStyle = '#dc2626';
      ctx.fillStyle = '#dc2626';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3.2, Math.sin(a) * 3.2);
        ctx.lineTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
        ctx.stroke();
      }
      break;
    }
    case 'sym_airport': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(1.2, -1);
      ctx.lineTo(5, 1);
      ctx.lineTo(5, 2.2);
      ctx.lineTo(1.2, 1.2);
      ctx.lineTo(1.2, 3.8);
      ctx.lineTo(2.5, 4.8);
      ctx.lineTo(-2.5, 4.8);
      ctx.lineTo(-1.2, 3.8);
      ctx.lineTo(-1.2, 1.2);
      ctx.lineTo(-5, 2.2);
      ctx.lineTo(-5, 1);
      ctx.lineTo(-1.2, -1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_dam': {
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.moveTo(-6.5, 3.5);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(4, -3.5);
      ctx.lineTo(6.5, 3.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sym_waterfall': {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-5.5, -3.5, 11, 2.5);
      ctx.fillRect(-3.5, 0.5, 2, 4);
      ctx.fillRect(1.5, 0.5, 2, 4);
      break;
    }
    case 'sym_mine': {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, 5);
      ctx.lineTo(5, -5);
      ctx.moveTo(-5, -5);
      ctx.lineTo(5, 5);
      ctx.moveTo(-3.5, -6);
      ctx.quadraticCurveTo(0, -3.5, 3.5, -6);
      ctx.stroke();
      break;
    }
    case 'sym_city_3m': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.3;
      ctx.fillRect(-5.5, -5.5, 11, 11);
      ctx.strokeRect(-5.5, -5.5, 11, 11);
      ctx.strokeRect(-2.5, -2.5, 5, 5);
      break;
    }
    case 'sym_city_1m': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      break;
    }
    case 'sym_city_500k': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'sym_oil':
    case 'sym_gas': {
      const col = id === 'sym_gas' ? '#db2777' : '#111827';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4, 5);
      ctx.lineTo(-1.5, -5);
      ctx.lineTo(1.5, -5);
      ctx.lineTo(4, 5);
      ctx.closePath();
      ctx.moveTo(-3, 1);
      ctx.lineTo(3, 1);
      ctx.stroke();
      break;
    }
    case 'sym_refinery': {
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-5, -1, 5, 6);
      ctx.strokeRect(-5, -1, 5, 6);
      ctx.fillRect(1, -5, 3.5, 10);
      ctx.strokeRect(1, -5, 3.5, 10);
      break;
    }
    default: {
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
