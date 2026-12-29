// Localized User Manual content for Virtual Map Studio (Beta 0.2.0)

export const APP_VERSION = 'Beta 0.2.0';

const MANUAL_DATA = {
  ko: {
    tabs: [
      { id: 'all', label: '전체 보기' },
      { id: 'basics', label: '화면 · 이동' },
      { id: 'terrain', label: '지형 · 등고선' },
      { id: 'roads', label: '도로 · 교량 · 경사' },
      { id: 'objects', label: '건물 · 노선기호' },
      { id: 'files', label: '저장 · 외부 지도' },
      { id: 'shortcuts', label: '단축키' }
    ],
    sections: [
      {
        id: 'basics',
        badge: '01',
        title: '화면 구성 및 지도 이동',
        summary: '왼쪽 팔레트에서 기호·노선을 고르고 오른쪽 백지도에 그리며, 우측 하단 축척 바로 실제 거리감을 확인할 수 있습니다.',
        items: [
          { label: '팔레트 접기 · 펼치기', text: '상단 왼쪽 <b>☰ 팔레트</b> 버튼이나 지도 왼쪽 가장자리 <b>◀/▶</b> 탭을 눌러 팔레트를 숨기고 넓은 화면(태블릿·모바일 포함)으로 작업할 수 있습니다.' },
          { label: '지도 이동 · 확대', text: '마우스 휠이나 핀치 제스처로 확대·축소하고, Mac 트랙패드 두 손가락 스크롤, <b>손</b> 도구, 또는 <b>Space + 드래그</b>로 이동합니다. <b>노선을 그리는 중에도</b> 두 손가락 이동이 끊기지 않습니다.' },
          { label: '지도 크기(km) 설정', text: '상단 <b>지도 크기</b> 버튼에서 가로·세로 km(예: 12×9 km, 프리셋 3×2.25 km ~ 100×75 km)를 변경할 수 있으며, 우측 하단 축척 막대와 비율(1 : N)이 실시간 연동됩니다.' },
          { label: '레이어 표시 전환', text: '상단 체크박스에서 해안·수계, 등고선, 구역, 건물, 도로·철도, 경계, 기호·지명, 도엽격자를 개별적으로 켜고 끌 수 있습니다.' }
        ]
      },
      {
        id: 'terrain',
        badge: '02',
        title: '지형 · 해안선 · 등고선 제어',
        summary: '해수면 조절과 브러시 조각으로 해안선, 산지, 계곡, 평야의 등고선을 실시간 생성합니다.',
        items: [
          { label: '해안선 상승 / 하락', text: '전체 해수면 높이를 <b>5m</b>(1m · 5m · 10m · 20m 선택 가능) 단위로 조절해 해안선과 섬, 내륙 저수지·호수의 윤곽을 즉시 바꿉니다.' },
          { label: '등고선 상승 / 하락 브러시', text: '지도를 클릭·드래그해 산을 솟아오르게 하거나 골짜기를 파냅니다. 설명란에서 브러시 크기·강도와 <b>원형 / 타원형(각도·비율) / 직선형(능선·계곡 드래그)</b> 모양을 고를 수 있습니다.' },
          { label: '등고선 간격 · 수동 등고선', text: '등고선 간격을 <b>5m / 10m / 20m / 50m</b>로 변경하거나, 팔레트의 <b>수동등고선</b> 도구로 원하는 고도선의 등고선을 직접 그릴 수 있습니다.' },
          { label: '자동 지형(지형 유형 선택) · 평탄화', text: '<b>온대·산악·사막·열대·해안지형</b> 중 원하는 유형을 골라 <b>자동 지형</b>으로 생성할 수 있습니다. 지도 크기(예: 100×75 km)가 커질수록 능선과 해안선 밀도가 오밀조밀하게 자동 확장되며, <b>지형 평탄화</b>로 백지 상태로 되돌립니다.' }
        ]
      },
      {
        id: 'roads',
        badge: '03',
        title: '도로 · 철도 · 입체교차 · 경사 관리',
        summary: '곡선/직선 노선 작도부터 입체교차 Z-순서, 하천 교량, 경사 경고 및 고가 처리까지 실제 토목·지도 스타일을 구현합니다.',
        items: [
          { label: '곡선 · 직선 및 이어 그리기', text: '클릭으로 경로점을 추가하고 더블클릭 또는 <b>Enter</b>로 완료합니다. 도로를 선택한 뒤 설명란의 <b>시작점/끝점에서 이어 그리기</b>로 끊긴 구간을 연결할 수 있으며, 다른 도로 종별끼리도 끝점에 스냅 연결됩니다.' },
          { label: '편도 고속국도 · 입체교차', text: '<b>편도고속</b>으로 나들목(IC)·분기점(JCT) 램프를 그리고, 설명란에서 도로의 <b>위아래 순서(Z-Order)</b>와 <b>시작점/끝점 고도</b>를 조절해 입체 교차로를 구성할 수 있습니다.' },
          { label: '미개통 · 터널 구간', text: '상단 HUD 또는 설명란에서 <b>미개통(점선)</b>과 <b>터널(점선·갱구)</b> 상태를 전환할 수 있습니다.' },
          { label: '지형 경사 제한 & 고가 처리', text: '고속국도 평지 4% · 산지 6% 등 허용 경사를 초과한 구간은 작도 완료 후 빨간색으로 강조되며, 하단 알림에서 클릭 한 번으로 해당 구간만 <b>고가교로 처리</b>하거나 그대로 유지할 수 있습니다.' },
          { label: '하천 교량 · 철도 교차 · 해안 처리', text: '도로가 하천을 건너면 교량이 자동 생성되며, 철도와 도로가 만날 때도 <b>고가교 · 터널 · 철도건널목(경고 표지 포함)</b> 중 원하는 형태로 선택 처리할 수 있습니다. 하천은 해안선에 닿으면 바다 쪽 선이 자동으로 사라집니다.' },
          { label: '교량 회전 · 크기 · 곡률 핸들', text: '교량 선택 시 <b>주황색 원형 핸들</b>로 회전, <b>우하단 사각 핸들</b>로 길이·폭 조절, <b>중앙 파란 다이아몬드 핸들</b>로 커브 도로에 맞춘 굽힘(곡률)을 직관적으로 맞출 수 있습니다.' },
          { label: '지하철 색상 & 역 배치', text: '지하철 노선의 색상을 자유롭게 변경하고, <b>지하철역</b> 팔레트 도구를 노선 위에 클릭해 원형 일반역·이중원 환승역·사각 정거장을 배치할 수 있습니다.' }
        ]
      },
      {
        id: 'objects',
        badge: '04',
        title: '건물 · 노선 번호 표지 · 도로명',
        summary: '다양한 건물 형태와 병합 기능, 한국 도로표지판 규칙에 맞는 노선 기호와 자유 배치를 지원합니다.',
        items: [
          { label: '다양한 건물 & 병합', text: '사각형, L자형, 원형, 타원형 등 다양한 건물을 배치하고, 배치 후에도 모서리·회전 핸들로 크기와 각도를 조절합니다. 겹쳐진 건물들은 선택 후 <b>Ctrl/Cmd + M</b> 또는 병합 버튼으로 하나의 복합 건물로 합칠 수 있습니다.' },
          { label: '노선 번호 & 기호 표기 선택', text: '설명란에서 노선 번호를 입력하고, <b>노선 기호 표기</b>에서 도로 성격에 맞는 방패 표지를 고를 수 있습니다.<br>• <b>국도</b>: 기본 / 일반국도(파란 타원) / <b>시·도(일반)</b><br>• <b>고속국도·편도고속</b>: 기본 / <b>시·도(자동차전용도로)</b> / <b>지방도(고속화도로)</b>' },
          { label: '노선 마크 · 도로명 위치/회전/크기', text: '캔버스에서 노선 마크(방패)나 도로명 텍스트를 직접 드래그해 옮기고 주황색 핸들로 회전할 수 있으며, 설명란에서 <b>도로 기호 크기</b>와 <b>도로명 크기</b>도 자유롭게 조절할 수 있습니다.' },
          { label: '자동 건물 생성 단지 & 밀도(여유~과밀)', text: '<b>아파트단지(#c48b52) · 주택단지(#FFCC99) · 상업단지(#5357b5)</b> 영역을 그리면 지도 축척과 도로에 맞춰 건물이 자동 배치됩니다. 건물 밀도(<b>여유 · 보통 · 조밀 · 과밀</b>), 영역 색상 끄기, <b>단지 내 시내도로</b> 켜기/끄기, <b>건물 다시 만들기</b>를 지원합니다.' },
          { label: '공원 · 주차장 · 공공기관 기호', text: '<b>근린공원</b>(녹색 영역 + 녹색 삼각형 기호)과 <b>주차장</b>을 비롯해 <b>소방서 · 경찰서 · 도서관 · 정부기관 · 병원 · 우체국</b> 기호를 배치할 수 있습니다.' }
        ]
      },
      {
        id: 'files',
        badge: '05',
        title: '저장 · 내보내기 · 외부 지도 불러오기',
        summary: '프로젝트 저장부터 고해상도 이미지 출력, 외부 GIS 및 게임 맵 가져오기까지 한 번에 처리합니다.',
        items: [
          { label: '.vrmap 저장 및 열기', text: '지형·객체·노선 스타일을 포함한 전체 프로젝트를 <code>.vrmap</code> 파일로 저장하고, 버튼 또는 캔버스 드래그 앤 드롭으로 다시 불러옵니다.' },
          { label: '고해상도 PNG 내보내기', text: '현재 지도 전체(지형·기호·노선·지명 포함)를 고해상도 PNG 이미지 파일로 저장합니다.' },
          { label: '외부 지도 가져오기 (QGIS · 시티즈 · OpenTTD)', text: '상단 <b>외부 지도</b> 버튼에서 QGIS 벡터/DEM(<code>.geojson, .kml, .gpx, .asc</code>), 시티즈 스카이라인 높이맵(<code>.png</code> 8/16-bit), OpenTTD 세이브(<code>.sav, .scn</code> — <b>OTTS(zstd) · OTTZ(zlib) · OTTN</b> 지원)를 불러오거나 현재 지형을 높이맵 PNG로 내보낼 수 있습니다.' }
        ]
      },
      {
        id: 'shortcuts',
        badge: '06',
        title: '키보드 단축키 & 제스처',
        summary: '자주 쓰는 편집 동작을 단축키로 빠르게 실행하세요.',
        shortcuts: [
          ['V', '선택 및 편집 모드로 전환'],
          ['E', '지우개 도구로 전환'],
          ['Esc', '현재 기호·노선 그리기 종료 후 선택 모드로 복귀 / 열린 창 닫기'],
          ['Enter', '경로(도로·철도·하천) 또는 구역 다각형 작도 완료'],
          ['Space + 드래그', '캔버스 이동 (손 도구 임시 활성화)'],
          ['Ctrl / Cmd + Z', '실행 취소 (Undo)'],
          ['Ctrl / Cmd + Shift + Z', '다시 실행 (Redo)'],
          ['Ctrl / Cmd + C / V', '선택한 건물·도로·기호 복사 및 붙여넣기'],
          ['Ctrl / Cmd + M', '겹쳐진 건물들을 하나의 건물로 병합'],
          ['Delete / Backspace', '선택한 객체 삭제'],
          ['두 손가락 이동 / 핀치', 'Mac 트랙패드·터치 화면 이동 및 확대/축소']
        ]
      }
    ]
  },
  en: {
    tabs: [
      { id: 'all', label: 'All Topics' },
      { id: 'basics', label: 'Workspace' },
      { id: 'terrain', label: 'Terrain' },
      { id: 'roads', label: 'Roads & Bridges' },
      { id: 'objects', label: 'Buildings & Shields' },
      { id: 'files', label: 'Save & Import' },
      { id: 'shortcuts', label: 'Shortcuts' }
    ],
    sections: [
      {
        id: 'basics',
        badge: '01',
        title: 'Workspace & Navigation',
        summary: 'Pick symbols and routes from the left palette, draw on the map canvas on the right, and track real scale at the bottom-right.',
        items: [
          { label: 'Collapsible Palette', text: 'Use <b>☰ Palette</b> on the top-left or the <b>◀/▶</b> edge tab to hide/show the palette for tablet, phone, or wide-canvas editing.' },
          { label: 'Pan & Zoom', text: 'Zoom with wheel or pinch. Pan using two-finger trackpad scroll, <b>Pan</b> tool, or <b>Space + Drag</b>. Two-finger panning works seamlessly even while drawing a road or rail line.' },
          { label: 'Map Size (km)', text: 'Click <b>Map Size</b> in the toolbar to set width and height in km (presets from 3×2.25 km to 100×75 km). The bottom-right scale bar updates automatically.' },
          { label: 'Layer Visibility', text: 'Toggle Coast/Water, Contours, Zones, Buildings, Roads/Rail, Boundaries, Symbols/Labels, and Grid lines independently.' }
        ]
      },
      {
        id: 'terrain',
        badge: '02',
        title: 'Terrain, Coastline & Contours',
        summary: 'Sculpt realistic mountains, valleys, and coastlines in real time.',
        items: [
          { label: 'Sea Level Rise / Drop', text: 'Shift global sea level by <b>5m</b> (selectable 1m / 5m / 10m / 20m) to expand or shrink seas, bays, islands, and inland lakes.' },
          { label: 'Contour Sculpting Brushes', text: 'Click and drag to raise peaks or carve valleys. Switch brush shapes between <b>Circle, Ellipse (angle & ratio), and Linear</b> ridge/valley drags.' },
          { label: 'Contour Interval & Manual Contours', text: 'Change contour spacing (<b>5m / 10m / 20m / 50m</b>) or draw custom contour lines manually with the palette tool.' },
          { label: 'Generate Biomes & Flatten', text: 'Choose <b>Temperate, Mountain, Desert, Tropical, or Coastal</b> and click <b>Auto Terrain</b>. Terrain detail scales automatically with map km size so large 100×75 km maps remain richly detailed; click <b>Flatten</b> to reset.' }
        ]
      },
      {
        id: 'roads',
        badge: '03',
        title: 'Roads, Rail, Bridges & Grades',
        summary: 'Draw smooth or straight alignments, multi-level interchanges, river crossings, and grade-checked viaducts.',
        items: [
          { label: 'Curve / Straight & Continue', text: 'Click points and double-click or press <b>Enter</b> to finish. Select an existing road to <b>Continue from Start / End</b>, or snap endpoints across different road types with independent start/end elevations and Z-order.' },
          { label: 'One-Way Expressway & Interchanges', text: 'Use <b>1-Way Expressway</b> for IC/JCT ramps and adjust layer priority and tunnel mode in the Inspector.' },
          { label: 'Slope Limit & Viaduct Prompt', text: 'Segments exceeding highway grade limits (4% flat / 6% mountain) highlight in red after drawing so you can convert steep spans into bridges with one click.' },
          { label: 'Rivers, Rail Crossings & Bridge Handles', text: 'River crossings add bridges automatically, and road-rail intersections prompt to set <b>Overpass, Tunnel, or Level Crossing</b> (with crossing sign). Rivers clip cleanly at coastlines.' },
          { label: 'Subway Lines & Stations', text: 'Customize line colors and click along subway paths with the Station tool for regular, transfer, or rectangular stations.' }
        ]
      },
      {
        id: 'objects',
        badge: '04',
        title: 'Buildings, Route Shields & Road Labels',
        summary: 'Place and merge building footprints, choose authentic route shields, and position shields and road names freely.',
        items: [
          { label: 'Buildings & Merge', text: 'Draw rectangles, L-shapes, circles, or ellipses, resize/rotate after placement, and merge overlapping footprints via <b>Ctrl/Cmd + M</b>.' },
          { label: 'Route Shield Styles', text: 'Assign <b>City/Prov. (General)</b> to National Highways, or <b>City/Prov. (Motorway Only)</b> and <b>Provincial Expressway</b> shields to Expressways via <b>Route Shield Style</b>.' },
          { label: 'Draggable Shields & Label Sizing', text: 'Drag route shields and road names on the canvas, rotate road names with the orange handle, and adjust <b>Shield Scale</b> and <b>Road Name Size</b> in the Inspector.' },
          { label: 'Auto-Building Districts & Density Presets', text: 'Draw <b>Apartment (#c48b52), Housing (#FFCC99), or Commercial (#5357b5)</b> zones with <b>Sparse / Normal / Dense / Ultra (과밀)</b> density, optional internal streets, zone color toggles, and regeneration.' }
        ]
      },
      {
        id: 'files',
        badge: '05',
        title: 'Save, Export & External Map Import',
        summary: 'Save editable projects, export crisp PNGs, and import GIS or city-builder maps.',
        items: [
          { label: '.vrmap Project Files', text: 'Export or open <code>.vrmap</code> project files (or drag & drop directly onto the canvas).' },
          { label: 'PNG & Heightmap Export', text: 'Export high-resolution cartographic PNG maps or grayscale elevation heightmap PNGs.' },
          { label: 'External Map Import', text: 'Import QGIS vector/DEM (<code>.geojson, .kml, .gpx, .asc</code>), Cities: Skylines heightmaps (<code>.png</code>), and OpenTTD saves (<code>.sav, .scn</code> in OTTS/zstd, OTTZ/zlib, and OTTN).' }
        ]
      },
      {
        id: 'shortcuts',
        badge: '06',
        title: 'Keyboard & Touch Shortcuts',
        summary: 'Quick keys for faster map drafting.',
        shortcuts: [
          ['V', 'Switch to Select tool'],
          ['E', 'Switch to Eraser tool'],
          ['Esc', 'Finish/exit active drawing tool back to Select, or close modal'],
          ['Enter', 'Finish active line or polygon'],
          ['Space + Drag', 'Pan canvas'],
          ['Ctrl / Cmd + Z', 'Undo'],
          ['Ctrl / Cmd + Shift + Z', 'Redo'],
          ['Ctrl / Cmd + C / V', 'Copy & paste selected buildings or roads'],
          ['Ctrl / Cmd + M', 'Merge overlapping selected buildings'],
          ['Delete / Backspace', 'Delete selected feature'],
          ['2-Finger Scroll / Pinch', 'Pan and zoom on trackpad or touch screen']
        ]
      }
    ]
  },
  ja: {
    tabs: [
      { id: 'all', label: 'すべて表示' },
      { id: 'basics', label: '画面・移動' },
      { id: 'terrain', label: '地形・等高線' },
      { id: 'roads', label: '道路・橋・勾配' },
      { id: 'objects', label: '建物・路線記号' },
      { id: 'files', label: '保存・外部地図' },
      { id: 'shortcuts', label: 'ショートカット' }
    ],
    sections: [
      {
        id: 'basics',
        badge: '01',
        title: '画面構成と地図の移動',
        summary: '左のパレットから記号・路線を選び、右の白地図キャンバスに描き、右下の縮尺バーで実距離を確認できます。',
        items: [
          { label: 'パレットの開閉', text: '左上の<b>☰ パレット</b>ボタンやキャンバス左端の<b>◀/▶</b>タブでパレットを折りたたみ、タブレットやスマホでも広く作業できます。' },
          { label: '移動と拡大・縮小', text: 'ホイールやピンチ操作で拡大縮小、トラックパッドの2本指操作・<b>手のひら</b>ツール・<b>Space+ドラッグ</b>で移動できます。路線描画中でも2本指移動が途切れません。' },
          { label: '地図サイズ (km) とレイヤー', text: '<b>地図サイズ</b>からkm単位で範囲を設定でき、上部のレイヤーチェックボックスで地物ごとの表示を切り替えられます。' }
        ]
      },
      {
        id: 'terrain',
        badge: '02',
        title: '地形・海岸線・等高線コントロール',
        summary: '海面昇降とブラシ彫刻で海岸線や山の等高線をリアルタイムに生成します。',
        items: [
          { label: '海岸線の上昇・下降', text: '海面高度を<b>5m</b>(1m / 5m / 10m / 20m切替可)単位で動かし、海・島・湖の輪郭を即座に変化させます。' },
          { label: '地形タイプ別 自動地形・平坦化', text: '<b>温帯・山岳・砂漠・熱帯・海岸地形</b>を選択し、マップ規模(km)に応じた緻密な地形を<b>自動地形</b>でワンクリック生成できます。<b>地形平坦化</b>で白地図に戻ります。' }
        ]
      },
      {
        id: 'roads',
        badge: '03',
        title: '道路・鉄道・立体交差・勾配制御',
        summary: '曲線/直線モード、Z順序、河川橋梁、急勾配の高架化まで対応しています。',
        items: [
          { label: '描き続け・異種道路接続', text: '既存道路の始点・終点から描き続けたり、異なる道路種別の端点同士を接続し、始点・終点の高さや上下関係(Z-Order)を調整できます。' },
          { label: '勾配制限と高架化プロンプト', text: '許容勾配を超える急区間は作図後に赤く強調され、ワンクリックで高架橋区間に変換できます。' },
          { label: '橋梁ハンドル・海底トンネル', text: '河川交差で自動配置された橋梁はオレンジ(回転)・四角(サイズ)・水色ダイヤ(曲率)ハンドルで曲線道路に合わせられ、海底トンネルへ変更も可能です。' }
        ]
      },
      {
        id: 'objects',
        badge: '04',
        title: '建物・路線番号記号・道路名',
        summary: '建物の統合や多彩な路線番号スタイル、自由な位置調整が可能です。',
        items: [
          { label: '建物形状と結合', text: '四角・L字・円・楕円などの建物を配置後にリサイズ/回転でき、重なった建物は<b>Ctrl/Cmd+M</b>で1つに統合できます。' },
          { label: '路線記号スタイル', text: '国道では<b>市・道(一般)</b>や<b>一般国道(青楕円)</b>、高速国道では<b>市・道(自動車専用道路)</b>や<b>地方道(高速化道路)</b>の盾形記号を選択できます。' },
          { label: '記号と道路名の移動・回転', text: '路線記号と道路名はキャンバス上で直接ドラッグ移動でき、道路名はオレンジのハンドルで道路に沿って傾けられます。' }
        ]
      },
      {
        id: 'files',
        badge: '05',
        title: '保存・書き出し・外部地図読み込み',
        summary: 'プロジェクト保存、PNG出力、GIS・ゲームマップ読み込みに対応しています。',
        items: [
          { label: '.vrmap と PNG 書き出し', text: '<code>.vrmap</code>形式で全データを保存/再開でき、高解像度PNG画像としても保存できます。' },
          { label: '外部地図読み込み', text: 'QGIS(<code>.geojson, .kml, .gpx, .asc</code>)、Cities: Skylines ハイトマップ(<code>.png</code>)、OpenTTD(<code>.sav, .scn</code>)に対応しています。' }
        ]
      },
      {
        id: 'shortcuts',
        badge: '06',
        title: 'ショートカット一覧',
        summary: 'よく使う編集操作の一覧です。',
        shortcuts: [
          ['V / E', '選択 / 消しゴムツールに切替'],
          ['Esc', '作図を終了して選択モードへ戻る / モーダルを閉じる'],
          ['Enter', '路線・区域の作図を完了'],
          ['Space + ドラッグ', '地図の移動'],
          ['Ctrl / Cmd + Z / Shift+Z', '元に戻す / やり直す'],
          ['Ctrl / Cmd + C / V', '選択した建物や道路のコピー＆貼り付け'],
          ['Ctrl / Cmd + M', '重なった建物を結合'],
          ['Delete / Backspace', '選択中の要素を削除']
        ]
      }
    ]
  }
};

export function renderManualModalContent(containerEl, tabsEl, lang, activeTab = 'all', onSelectTab = null) {
  const data = MANUAL_DATA[lang] || MANUAL_DATA.ko;
  if (tabsEl) {
    tabsEl.innerHTML = '';
    for (const tab of data.tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `manual-tab-btn ${tab.id === activeTab ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        if (onSelectTab) onSelectTab(tab.id);
      });
      tabsEl.appendChild(btn);
    }
  }

  if (!containerEl) return;
  containerEl.innerHTML = '';
  const visibleSections = activeTab === 'all' ? data.sections : data.sections.filter((s) => s.id === activeTab);

  for (const sec of visibleSections) {
    const card = document.createElement('section');
    card.className = 'manual-section-card';
    card.innerHTML = `
      <div class="manual-sec-head">
        <span class="manual-sec-badge">${sec.badge}</span>
        <div>
          <h3 class="manual-sec-title">${sec.title}</h3>
          <p class="manual-sec-summary">${sec.summary}</p>
        </div>
      </div>
    `;

    if (sec.items && sec.items.length) {
      const list = document.createElement('div');
      list.className = 'manual-items-list';
      for (const item of sec.items) {
        const row = document.createElement('div');
        row.className = 'manual-item-row';
        row.innerHTML = `
          <div class="manual-item-label">${item.label}</div>
          <div class="manual-item-text">${item.text}</div>
        `;
        list.appendChild(row);
      }
      card.appendChild(list);
    }

    if (sec.shortcuts && sec.shortcuts.length) {
      const grid = document.createElement('div');
      grid.className = 'manual-shortcut-grid';
      for (const [keyCombo, desc] of sec.shortcuts) {
        const row = document.createElement('div');
        row.className = 'manual-shortcut-row';
        row.innerHTML = `<kbd class="manual-kbd">${keyCombo}</kbd><span>${desc}</span>`;
        grid.appendChild(row);
      }
      card.appendChild(grid);
    }

    containerEl.appendChild(card);
  }
}
