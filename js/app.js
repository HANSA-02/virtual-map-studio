import { CATEGORIES, SYMBOL_CATALOG, SYMBOL_MAP, SUBWAY_COLORS, UNOPENED_ELIGIBLE_TYPES, drawSymbolThumbnail } from './catalog.js?v=26';
import { TerrainEngine } from './terrain.js?v=10';
import { renderMapScene, computeScaleBarInfo, flattenCurvePoints, getBuildingRotateHandle, getBridgeHalfSize, getBridgeResizeHandle, getBuildingResizeHandles, getBridgeBendHandle, getRoadShieldPose, getRoadLabelPose, getRoadLabelRotateHandle } from './renderer.js?v=28';
import { buildSampleMap } from './sampleMap.js?v=4';
import { getLang, setLang, t, getSymbolText } from './i18n.js?v=28';
import { renderManualModalContent } from './manualContent.js?v=22';
import { BUILDING_SHAPES, findOverlappingBuildingCluster, mergeBuildings, isPointInBuilding } from './buildingGeometry.js?v=3';
import { AUTO_BUILDING_ZONE_TYPES, generateZoneContent } from './zoneGenerator.js?v=7';
import { ROAD_GRADE_STANDARDS, ROAD_DECK_WIDTHS, evaluateRoadSegmentGrade, evaluateRoadGradeSpans, mergeBridgeSpans } from './grade.js?v=17';
import {
  detectExternalFileKind,
  decodePngHeightmap,
  parseAsciiDem,
  parseVectorText,
  parseOpenTtdSave
} from './importers.js?v=5';

class VirtualMapApp {
  constructor() {
    this.terrain = new TerrainEngine();
    this.features = [];
    this.nextId = 1;

    this.layers = {
      terrain: true,
      contours: true,
      zones: true,
      buildings: true,
      roads: true,
      boundaries: true,
      symbols: true,
      grid: true
    };

    // Editor Tool State
    this.activeCategory = 'all';
    this.activeTool = 'road_national'; // 'select' | 'pan' | 'eraser' | 'terrain-up' | 'terrain-down' | <symbolId>
    this.manualTab = 'all';
    this.selectedId = null;
    this.selectedIds = [];
    this.activeDraw = null;
    this.hoverWorld = null;
    this.hoverSnap = null;
    this.hoverEndpointSnap = null;
    this.brushCursor = null;

    // Default properties for next created feature
    this.draftProps = {};
    this.hiddenZoneColors = {
      zone_apartment: false,
      zone_housing: false,
      zone_commercial: false
    };
    this.gradeLimitEnabled = true;
    this.seaLevelStep = 5;
    this.brushRadius = 90;
    this.brushStrength = 14;
    this.brushShape = 'circle'; // 'circle' | 'ellipse' | 'line'
    this.brushAngle = 0;
    this.brushAspect = 2.4;
    this.terrainLineStart = null;
    this.pendingImport = null;

    // Viewport / Camera State
    this.zoom = 0.65;
    this.panX = 40;
    this.panY = 30;

    // Undo / Redo Stacks & Clipboard
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 35;
    this.clipboard = [];
    this.pasteCount = 0;

    // Interaction state
    this.isPanning = false;
    this.spaceHeld = false;
    this.panStart = null;
    this.isBrushing = false;
    this.brushSnapshotTaken = false;
    this.dragState = null; // dragging selected feature or vertex

    this.dom = this._cacheDOM();
    this._bindEvents();
    this.applyLanguage(getLang());
    this._selectSymbolTool('road_national');
    this.setSidebarCollapsed(window.innerWidth <= 640);

    // Initial fit after layout settles + keep canvas synced on viewport resize
    this._didInitialFit = false;
    const ro = new ResizeObserver(() => {
      this._resizeCanvas();
      if (!this._didInitialFit && this.viewW > 50 && this.viewH > 50) {
        this._didInitialFit = true;
        this.fitToViewport();
      } else {
        this._syncViewportUI();
      }
      this.render();
    });
    ro.observe(this.dom.viewport);

    requestAnimationFrame(() => {
      this._resizeCanvas();
      if (!this._didInitialFit && this.viewW > 50 && this.viewH > 50) {
        this._didInitialFit = true;
        this.fitToViewport();
      }
      this.render();
    });
  }

  _cacheDOM() {
    return {
      canvas: document.getElementById('map-canvas'),
      viewport: document.getElementById('canvas-viewport'),
      sidebar: document.querySelector('.sidebar'),
      btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
      btnSidebarEdgeTab: document.getElementById('btn-sidebar-edge-tab'),
      sidebarBackdrop: document.getElementById('sidebar-backdrop'),
      symbolGrid: document.getElementById('symbol-grid'),
      categoryTabs: document.getElementById('category-tabs'),
      descBody: document.getElementById('description-body'),
      activeToolBadge: document.getElementById('active-tool-badge'),
      terrainReadout: document.getElementById('terrain-readout'),
      cursorTelemetry: document.getElementById('cursor-telemetry'),
      zoomLabel: document.getElementById('zoom-label'),
      drawHud: document.getElementById('draw-hud'),
      drawHudText: document.getElementById('draw-hud-text'),
      hudModeGroup: document.getElementById('hud-mode-group'),
      btnHudCurve: document.getElementById('btn-hud-curve'),
      btnHudStraight: document.getElementById('btn-hud-straight'),
      hudStatusGroup: document.getElementById('hud-status-group'),
      btnHudOpened: document.getElementById('btn-hud-opened'),
      btnHudUnopened: document.getElementById('btn-hud-unopened'),
      btnHudTunnel: document.getElementById('btn-hud-tunnel'),
      btnHudGrade: document.getElementById('btn-hud-grade'),
      gradePromptBar: document.getElementById('grade-prompt-bar'),
      gradePromptText: document.getElementById('grade-prompt-text'),
      btnPromptViaduct: document.getElementById('btn-prompt-viaduct'),
      btnPromptDismiss: document.getElementById('btn-prompt-dismiss'),
      crossingPromptBar: document.getElementById('crossing-prompt-bar'),
      crossingPromptText: document.getElementById('crossing-prompt-text'),
      btnCrossingOverpass: document.getElementById('btn-crossing-overpass'),
      btnCrossingTunnel: document.getElementById('btn-crossing-tunnel'),
      btnCrossingLevel: document.getElementById('btn-crossing-level'),
      btnCrossingDismiss: document.getElementById('btn-crossing-dismiss'),
      scaleRatioText: document.getElementById('scale-ratio-text'),
      scaleSegments: document.getElementById('scale-segments'),
      scaleLabels: document.getElementById('scale-labels'),
      hTrack: document.getElementById('h-scroll-track'),
      hThumb: document.getElementById('h-scroll-thumb'),
      vTrack: document.getElementById('v-scroll-track'),
      vThumb: document.getElementById('v-scroll-thumb'),
      btnUndo: document.getElementById('btn-undo'),
      btnRedo: document.getElementById('btn-redo'),
      btnMapSize: document.getElementById('btn-map-size'),
      mapSizePopover: document.getElementById('map-size-popover'),
      inputWidthKm: document.getElementById('input-width-km'),
      inputHeightKm: document.getElementById('input-height-km'),
      selectLang: document.getElementById('select-lang')
    };
  }

  _bindEvents() {
    this.dom.selectLang.value = getLang();
    this.dom.selectLang.addEventListener('change', (e) => {
      this.applyLanguage(e.target.value);
    });

    // Top Toolbar
    const toggleDrawer = () => this.setSidebarCollapsed(!this.sidebarCollapsed);
    this.dom.btnToggleSidebar.addEventListener('click', toggleDrawer);
    this.dom.btnSidebarEdgeTab.addEventListener('click', toggleDrawer);
    this.dom.sidebarBackdrop.addEventListener('click', () => this.setSidebarCollapsed(true));

    document.getElementById('btn-new-blank').addEventListener('click', () => {
      this.pushHistory();
      this.cancelActiveDraw();
      this.selectedId = null;
      this.selectedIds = [];
      this.features = [];
      this.terrain.clearFlat(5);
      this._updateTerrainReadout();
      this._updateDescriptionPanel();
      this.render();
    });

    document.getElementById('btn-load-sample').addEventListener('click', () => {
      this.pushHistory();
      this.cancelActiveDraw();
      this.selectedId = null;
      this.selectedIds = [];
      this.terrain.resizeDimensions(12, 9, false);
      this.features = buildSampleMap(this.terrain);
      if (Number(data.seaLevelStep) > 0) {
        this.seaLevelStep = Number(data.seaLevelStep);
        const seaStepEl = document.getElementById('select-sea-step');
        if (seaStepEl) seaStepEl.value = String(this.seaLevelStep);
      }
      document.getElementById('select-contour-interval').value = String(this.terrain.contourInterval);
      this._updateTerrainReadout();
      this._updateMapSizeUI();
      this._updateDescriptionPanel();
      this.fitToViewport();
      this.render();
    });

    this.dom.btnUndo.addEventListener('click', () => this.undo());
    this.dom.btnRedo.addEventListener('click', () => this.redo());

    // Layer toggles
    const layerIds = ['terrain', 'contours', 'zones', 'buildings', 'roads', 'boundaries', 'symbols', 'grid'];
    for (const key of layerIds) {
      document.getElementById(`layer-${key}`).addEventListener('change', (e) => {
        this.layers[key] = e.target.checked;
        this.render();
      });
    }

    // Map Size (km) Popover
    this.dom.btnMapSize.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dom.inputWidthKm.value = String(this.terrain.widthKm);
      this.dom.inputHeightKm.value = String(this.terrain.heightKm);
      const willOpen = this.dom.mapSizePopover.classList.contains('hidden');
      this.dom.mapSizePopover.classList.toggle('hidden');
      if (willOpen) {
        const rect = this.dom.btnMapSize.getBoundingClientRect();
        if (rect.left < 260) {
          this.dom.mapSizePopover.style.left = '0';
          this.dom.mapSizePopover.style.right = 'auto';
        } else {
          this.dom.mapSizePopover.style.right = '0';
          this.dom.mapSizePopover.style.left = 'auto';
        }
      }
    });

    document.getElementById('btn-close-size').addEventListener('click', () => {
      this.dom.mapSizePopover.classList.add('hidden');
    });

    this.dom.mapSizePopover.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dom.inputWidthKm.value = btn.dataset.w;
        this.dom.inputHeightKm.value = btn.dataset.h;
      });
    });

    document.getElementById('btn-apply-size').addEventListener('click', () => {
      const wKm = Math.max(0.5, Math.min(500, Number(this.dom.inputWidthKm.value) || 12));
      const hKm = Math.max(0.5, Math.min(500, Number(this.dom.inputHeightKm.value) || 9));
      const preserve = document.getElementById('chk-preserve-scale').checked;
      this.applyMapSize(wKm, hKm, preserve);
      this.dom.mapSizePopover.classList.add('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!this.dom.mapSizePopover.classList.contains('hidden')) {
        if (!this.dom.mapSizePopover.contains(e.target) && e.target !== this.dom.btnMapSize) {
          this.dom.mapSizePopover.classList.add('hidden');
        }
      }
    });

    // Save / Load .vrmap / Export PNG
    document.getElementById('btn-save-vrmap').addEventListener('click', () => this.saveVrmapFile());
    document.getElementById('btn-load-vrmap').addEventListener('click', () => {
      document.getElementById('input-load-vrmap').click();
    });
    document.getElementById('input-load-vrmap').addEventListener('change', (e) => this.loadVrmapFromInput(e));
    document.getElementById('btn-export-png').addEventListener('click', () => this.exportPNG());

    // External Map Import Modal (QGIS / Cities: Skylines / OpenTTD)
    const importModal = document.getElementById('import-modal');
    const closeImportModal = () => importModal.classList.add('hidden');
    document.getElementById('btn-import-ext').addEventListener('click', () => {
      importModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-import').addEventListener('click', closeImportModal);
    document.getElementById('btn-cancel-import').addEventListener('click', closeImportModal);
    importModal.addEventListener('click', (e) => {
      if (e.target === importModal) closeImportModal();
    });
    document.getElementById('btn-pick-ext-file').addEventListener('click', () => {
      document.getElementById('input-import-ext').click();
    });
    document.getElementById('input-import-ext').addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) this.handleExternalMapFile(f);
      e.target.value = '';
    });
    document.getElementById('btn-apply-import').addEventListener('click', () => {
      this.applyPendingImport();
      closeImportModal();
    });
    document.getElementById('btn-export-heightmap').addEventListener('click', () => {
      this.exportHeightmapPNG();
    });

    // User Manual & Developer Intro Modals
    const manualModal = document.getElementById('manual-modal');
    const aboutModal = document.getElementById('about-modal');
    const openManualModal = () => {
      this._renderManualModal();
      manualModal.classList.remove('hidden');
    };
    const closeManualModal = () => manualModal.classList.add('hidden');
    const openAboutModal = () => aboutModal.classList.remove('hidden');
    const closeAboutModal = () => aboutModal.classList.add('hidden');

    document.getElementById('btn-manual').addEventListener('click', openManualModal);
    document.getElementById('btn-close-manual').addEventListener('click', closeManualModal);
    document.getElementById('btn-dismiss-manual').addEventListener('click', closeManualModal);
    manualModal.addEventListener('click', (e) => {
      if (e.target === manualModal) closeManualModal();
    });

    document.getElementById('btn-about').addEventListener('click', openAboutModal);
    document.getElementById('btn-version-badge').addEventListener('click', openAboutModal);
    document.getElementById('btn-close-about').addEventListener('click', closeAboutModal);
    document.getElementById('btn-dismiss-about').addEventListener('click', closeAboutModal);
    aboutModal.addEventListener('click', (e) => {
      if (e.target === aboutModal) closeAboutModal();
    });
    document.getElementById('btn-open-manual-from-about').addEventListener('click', () => {
      closeAboutModal();
      openManualModal();
    });

    // Drag & drop .vrmap or external map file onto viewport
    this.dom.viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dom.viewport.classList.add('drag-over');
    });
    this.dom.viewport.addEventListener('dragleave', () => {
      this.dom.viewport.classList.remove('drag-over');
    });
    this.dom.viewport.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dom.viewport.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.vrmap')) {
        this.readVrmapFile(file);
      } else if (lower.endsWith('.json')) {
        this.readVrmapFile(file);
      } else {
        importModal.classList.remove('hidden');
        this.handleExternalMapFile(file);
      }
    });

    // Quick mode buttons
    document.getElementById('tool-select').addEventListener('click', () => this._selectModeTool('select'));
    document.getElementById('tool-pan').addEventListener('click', () => this._selectModeTool('pan'));
    document.getElementById('tool-eraser').addEventListener('click', () => this._selectModeTool('eraser'));

    // Terrain Controls
    document.getElementById('btn-sea-up').addEventListener('click', () => {
      this.pushHistory();
      this.terrain.seaLevel = Math.min(350, this.terrain.seaLevel + this.seaLevelStep);
      this.terrain.dirty = true;
      this._updateTerrainReadout();
      this.render();
    });

    document.getElementById('btn-sea-down').addEventListener('click', () => {
      this.pushHistory();
      this.terrain.seaLevel = Math.max(-150, this.terrain.seaLevel - this.seaLevelStep);
      this.terrain.dirty = true;
      this._updateTerrainReadout();
      this.render();
    });

    const seaStepEl = document.getElementById('select-sea-step');
    if (seaStepEl) {
      seaStepEl.value = String(this.seaLevelStep);
      seaStepEl.addEventListener('change', (e) => {
        this.seaLevelStep = Math.max(1, Number(e.target.value) || 5);
        this._updateTerrainReadout();
      });
    }

    document.getElementById('btn-contour-up').addEventListener('click', () => this._selectModeTool('terrain-up'));
    document.getElementById('btn-contour-down').addEventListener('click', () => this._selectModeTool('terrain-down'));

    const biomeEl = document.getElementById('select-terrain-biome');
    if (biomeEl) {
      biomeEl.value = this.terrain.biome || 'temperate';
      biomeEl.addEventListener('change', (e) => {
        this.pushHistory();
        const nextBiome = e.target.value || 'temperate';
        this.terrain.generateNaturalTerrain(Math.floor(Math.random() * 100000), nextBiome);
        this._updateTerrainReadout();
        this.render();
      });
    }

    document.getElementById('btn-gen-terrain').addEventListener('click', () => {
      this.pushHistory();
      const selectedBiome = biomeEl ? biomeEl.value : this.terrain.biome || 'temperate';
      this.terrain.generateNaturalTerrain(Math.floor(Math.random() * 100000), selectedBiome);
      this._updateTerrainReadout();
      this.render();
    });

    document.getElementById('btn-clear-terrain').addEventListener('click', () => {
      this.pushHistory();
      this.terrain.clearFlat(5);
      this._updateTerrainReadout();
      this.render();
    });

    document.getElementById('select-contour-interval').addEventListener('change', (e) => {
      this.terrain.contourInterval = Number(e.target.value);
      this.terrain.dirty = true;
      this.render();
    });

    // Zoom Controls
    document.getElementById('btn-zoom-in').addEventListener('click', () => this.zoomAtViewportCenter(1.25));
    document.getElementById('btn-zoom-out').addEventListener('click', () => this.zoomAtViewportCenter(0.8));
    document.getElementById('btn-zoom-fit').addEventListener('click', () => this.fitToViewport());

    // HUD buttons
    document.getElementById('btn-finish-draw').addEventListener('click', () => this.finishActiveDraw());
    document.getElementById('btn-cancel-draw').addEventListener('click', () => this.cancelActiveDraw());
    this.dom.btnHudCurve.addEventListener('click', () => this._setDrawSmoothMode(true));
    this.dom.btnHudStraight.addEventListener('click', () => this._setDrawSmoothMode(false));
    this.dom.btnHudOpened.addEventListener('click', () => this._setDrawUnopenedMode(false));
    this.dom.btnHudUnopened.addEventListener('click', () => this._setDrawUnopenedMode(true));
    this.dom.btnHudTunnel.addEventListener('click', () => {
      const next = this.activeDraw ? !this.activeDraw.tunnel : !this.draftProps.tunnel;
      this._setDrawTunnelMode(next);
    });
    this.dom.btnHudGrade.addEventListener('click', () => {
      this._setGradeLimitEnabled(!this.gradeLimitEnabled);
    });
    this.dom.btnPromptViaduct.addEventListener('click', () => {
      if (this._promptFeature) {
        this.convertSteepSpansToViaduct(this._promptFeature);
      }
      this._hideGradePrompt();
    });
    this.dom.btnPromptDismiss.addEventListener('click', () => {
      this._hideGradePrompt();
    });
    this.dom.btnCrossingOverpass.addEventListener('click', () => {
      this.applyRailRoadCrossingChoice('overpass');
    });
    this.dom.btnCrossingTunnel.addEventListener('click', () => {
      this.applyRailRoadCrossingChoice('tunnel');
    });
    this.dom.btnCrossingLevel.addEventListener('click', () => {
      this.applyRailRoadCrossingChoice('crossing');
    });
    this.dom.btnCrossingDismiss.addEventListener('click', () => {
      this._hideCrossingPrompt();
    });

    // Canvas Mouse / Wheel / Keyboard Events
    const canvas = this.dom.canvas;
    canvas.addEventListener('mousedown', (e) => this._onCanvasMouseDown(e));
    window.addEventListener('mousemove', (e) => this._onWindowMouseMove(e));
    window.addEventListener('mouseup', (e) => this._onWindowMouseUp(e));
    canvas.addEventListener('dblclick', (e) => this._onCanvasDblClick(e));
    canvas.addEventListener('wheel', (e) => this._onCanvasWheel(e), { passive: false });
    canvas.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      this._gestureLastRot = e.rotation || 0;
    });
    canvas.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const sel = this.selectedId ? this.features.find((f) => f.id === this.selectedId) : null;
      if (sel && sel.kind === 'line' && sel.props?.label) {
        if (!sel.props) sel.props = {};
        const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        let next = Math.round((Number(sel.props.labelRot) || 0) + delta * 0.4);
        next = ((next + 180) % 360 + 360) % 360 - 180;
        sel.props.labelRot = next;
        this._syncLabelRotInput(next);
        this.render();
        return;
      }
      if (sel && (sel.kind === 'building' || sel.kind === 'label' || sel.type === 'sym_bridge' || sel.type === 'sym_dam')) {
        const delta = (e.rotation || 0) - (this._gestureLastRot || 0);
        this._gestureLastRot = e.rotation || 0;
        if (!sel.props) sel.props = {};
        sel.props.rotation = Math.round((((Number(sel.props.rotation) || 0) + delta + 180) % 360 + 360) % 360 - 180);
        this._syncRotationInput(sel.props.rotation);
        this.render();
      }
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.lastRightDragMoved = false;
    });

    // Touch support for tablets & phones (1-finger draw/select, 2-finger pan/pinch-zoom)
    let touchState = null;
    canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          const t0 = e.touches[0];
          touchState = { mode: 'single', lastX: t0.clientX, lastY: t0.clientY };
          this._onCanvasMouseDown({ button: 0, clientX: t0.clientX, clientY: t0.clientY, shiftKey: false, altKey: false });
        } else if (e.touches.length === 2) {
          e.preventDefault();
          if (touchState?.mode === 'single') {
            this.isBrushing = false;
            this.dragState = null;
          }
          const [a, b] = [e.touches[0], e.touches[1]];
          touchState = {
            mode: 'pinch',
            cx: (a.clientX + b.clientX) * 0.5,
            cy: (a.clientY + b.clientY) * 0.5,
            dist: Math.max(10, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY))
          };
        }
      },
      { passive: false }
    );
    canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (e.touches.length === 1 && touchState?.mode === 'single') {
          const t0 = e.touches[0];
          touchState.lastX = t0.clientX;
          touchState.lastY = t0.clientY;
          this._onWindowMouseMove({ clientX: t0.clientX, clientY: t0.clientY, shiftKey: false, altKey: false });
        } else if (e.touches.length === 2 && touchState?.mode === 'pinch') {
          const [a, b] = [e.touches[0], e.touches[1]];
          const cx = (a.clientX + b.clientX) * 0.5;
          const cy = (a.clientY + b.clientY) * 0.5;
          const dist = Math.max(10, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY));
          this.panX += cx - touchState.cx;
          this.panY += cy - touchState.cy;
          const rect = canvas.getBoundingClientRect();
          const factor = Math.max(0.8, Math.min(1.25, dist / touchState.dist));
          this.zoomAtPoint(cx - rect.left, cy - rect.top, factor);
          touchState.cx = cx;
          touchState.cy = cy;
          touchState.dist = dist;
          this._updateScrollbars();
          this.render();
        }
      },
      { passive: false }
    );
    const endTouch = (e) => {
      if (e.touches.length === 0 && touchState?.mode === 'single') {
        this._onWindowMouseUp({ button: 0, clientX: touchState.lastX, clientY: touchState.lastY });
      }
      if (e.touches.length === 0) touchState = null;
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);

    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));
    window.addEventListener('resize', () => {
      this._resizeCanvas();
      this.render();
    });

    // Custom Blue/Orange Scrollbar Dragging
    this._bindScrollbar(this.dom.hTrack, this.dom.hThumb, 'h');
    this._bindScrollbar(this.dom.vTrack, this.dom.vThumb, 'v');

    this._resizeCanvas();
  }

  _resizeCanvas() {
    const rect = this.dom.viewport.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.dom.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.dom.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.viewW = rect.width;
    this.viewH = rect.height;
    this.dpr = dpr;
  }

  applyLanguage(lang) {
    setLang(lang);
    document.title = t('pageTitle');
    this.dom.selectLang.value = getLang();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    this.dom.viewport.setAttribute('data-drop-hint', t('dropHint'));
    this._updateMapSizeUI();
    this._updateTerrainReadout();
    this._renderCategoryTabs();
    this._renderSymbolGrid();
    this._updateDescriptionPanel();
    this._updateTelemetry(this.hoverWorld || { x: 0, y: 0 });
    this._renderManualModal();
    this.render();
  }

  _renderManualModal() {
    const bodyEl = document.getElementById('manual-body');
    const tabsEl = document.getElementById('manual-tabs');
    if (!bodyEl || !tabsEl) return;
    renderManualModalContent(bodyEl, tabsEl, getLang(), this.manualTab, (nextTab) => {
      this.manualTab = nextTab;
      this._renderManualModal();
    });
  }

  _renderCategoryTabs() {
    this.dom.categoryTabs.innerHTML = '';
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = `cat-tab ${cat.id === this.activeCategory ? 'active' : ''}`;
      btn.textContent = t(`cat_${cat.id}`);
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this._renderCategoryTabs();
        this._renderSymbolGrid();
      });
      this.dom.categoryTabs.appendChild(btn);
    }
  }

  _renderSymbolGrid() {
    const grid = this.dom.symbolGrid;
    grid.innerHTML = '';
    const items =
      this.activeCategory === 'all'
        ? SYMBOL_CATALOG
        : SYMBOL_CATALOG.filter((s) => s.category === this.activeCategory);

    for (const sym of items) {
      const symText = getSymbolText(sym);
      const tile = document.createElement('button');
      tile.className = `symbol-tile ${this.activeTool === sym.id ? 'active' : ''}`;
      tile.title = `${symText.name} (${symText.origin})`;

      const c = document.createElement('canvas');
      c.width = 68;
      c.height = 60;
      const ctx = c.getContext('2d');
      ctx.scale(2, 2);
      drawSymbolThumbnail(ctx, sym.id, 34, 30);

      const lbl = document.createElement('span');
      lbl.className = 'symbol-tile-label';
      lbl.textContent = symText.shortName;

      tile.appendChild(c);
      tile.appendChild(lbl);
      tile.addEventListener('click', () => this._selectSymbolTool(sym.id));
      grid.appendChild(tile);
    }
  }

  setSidebarCollapsed(collapsed) {
    this.sidebarCollapsed = !!collapsed;
    this.dom.sidebar.classList.toggle('collapsed', this.sidebarCollapsed);
    this.dom.btnToggleSidebar.classList.toggle('active', !this.sidebarCollapsed);
    this.dom.btnToggleSidebar.setAttribute('aria-expanded', String(!this.sidebarCollapsed));
    this.dom.btnSidebarEdgeTab.textContent = this.sidebarCollapsed ? '▶' : '◀';
    this.dom.sidebarBackdrop.classList.toggle('hidden', this.sidebarCollapsed);
    const refreshCanvas = () => {
      this._resizeCanvas();
      this._syncViewportUI();
      this.render();
    };
    requestAnimationFrame(refreshCanvas);
    setTimeout(refreshCanvas, 230);
  }

  _selectSymbolTool(symbolId) {
    this.cancelActiveDraw();
    this.selectedId = null;
    this.selectedIds = [];
    this.activeTool = symbolId;
    const sym = SYMBOL_MAP[symbolId];
    this.draftProps = sym ? { ...(sym.defaultProps || {}) } : {};
    this._syncToolHighlights();
    this._updateDescriptionPanel();
    this.render();
  }

  _selectModeTool(mode) {
    this.cancelActiveDraw();
    this.activeTool = mode;
    this._syncToolHighlights();
    this._updateDescriptionPanel();
    this.render();
  }

  _syncToolHighlights() {
    document.getElementById('tool-select').classList.toggle('active', this.activeTool === 'select');
    document.getElementById('tool-pan').classList.toggle('active', this.activeTool === 'pan');
    document.getElementById('tool-eraser').classList.toggle('active', this.activeTool === 'eraser');
    document.getElementById('btn-contour-up').classList.toggle('active', this.activeTool === 'terrain-up');
    document.getElementById('btn-contour-down').classList.toggle('active', this.activeTool === 'terrain-down');

    // Update symbol grid active class
    const tiles = this.dom.symbolGrid.querySelectorAll('.symbol-tile');
    const items =
      this.activeCategory === 'all'
        ? SYMBOL_CATALOG
        : SYMBOL_CATALOG.filter((s) => s.category === this.activeCategory);
    tiles.forEach((tile, i) => {
      if (items[i]) tile.classList.toggle('active', items[i].id === this.activeTool);
    });

    // Cursor style
    if (this.activeTool === 'pan' || this.spaceHeld) {
      this.dom.canvas.style.cursor = 'grab';
    } else if (this.activeTool === 'select') {
      this.dom.canvas.style.cursor = 'default';
    } else {
      this.dom.canvas.style.cursor = 'crosshair';
    }
  }

  _updateTerrainReadout() {
    this.dom.terrainReadout.textContent = t('seaLevelReadout', { val: this.terrain.seaLevel });
    const step = this.seaLevelStep || 5;
    const upHint = document.getElementById('sea-up-step');
    const downHint = document.getElementById('sea-down-step');
    const upBtn = document.getElementById('btn-sea-up');
    const downBtn = document.getElementById('btn-sea-down');
    if (upHint) upHint.textContent = `+${step}m`;
    if (downHint) downHint.textContent = `-${step}m`;
    if (upBtn) upBtn.title = t('seaUpTitle', { step });
    if (downBtn) downBtn.title = t('seaDownTitle', { step });
  }

  _updateDescriptionPanel() {
    const body = this.dom.descBody;
    body.innerHTML = '';

    // 0. Multi-selection inspector (e.g. Shift+Click multiple buildings to merge)
    if (this.selectedIds.length >= 2) {
      const selectedList = this.selectedIds
        .map((id) => this.features.find((f) => f.id === id))
        .filter(Boolean);
      const selectedBuildings = selectedList.filter((f) => f.kind === 'building');

      this.dom.activeToolBadge.textContent = t('badgeEdit');
      const card = document.createElement('div');
      card.className = 'desc-card';
      card.innerHTML = `
        <div class="desc-name">${t('multiBuildingTitle', { n: selectedList.length })}</div>
        <p class="desc-text">${t('multiBuildingDesc')}</p>
      `;

      const actions = document.createElement('div');
      actions.className = 'prop-actions';

      if (selectedBuildings.length >= 2) {
        const mergeBtn = document.createElement('button');
        mergeBtn.className = 'prop-btn';
        mergeBtn.textContent = t('mergeSelected', { n: selectedBuildings.length });
        mergeBtn.addEventListener('click', () => this.mergeBuildingList(selectedBuildings));
        actions.appendChild(mergeBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'prop-btn danger';
      delBtn.textContent = t('deleteSelectedMulti', { n: selectedList.length });
      delBtn.addEventListener('click', () => this.deleteSelected());
      actions.appendChild(delBtn);

      card.appendChild(actions);
      body.appendChild(card);
      return;
    }

    const selectedFeature = this.selectedId ? this.features.find((f) => f.id === this.selectedId) : null;

    // 1. If a map feature is currently selected, show its property editor!
    if (selectedFeature) {
      const sym = SYMBOL_MAP[selectedFeature.type];
      const symText = sym ? getSymbolText(sym) : { name: selectedFeature.type };
      this.dom.activeToolBadge.textContent = t('badgeEdit');

      const card = document.createElement('div');
      card.className = 'desc-card';
      card.innerHTML = `
        <div class="desc-title-row">
          <canvas class="desc-preview-canvas" width="76" height="64"></canvas>
          <div>
            <div class="desc-name">${symText.name}</div>
            <div class="desc-cat">${t('editingSelected')}</div>
          </div>
        </div>
      `;
      const prev = card.querySelector('canvas');
      const pctx = prev.getContext('2d');
      pctx.scale(2, 2);
      drawSymbolThumbnail(pctx, selectedFeature.type, 38, 32);

      const form = this._buildPropertyForm(
        selectedFeature.type,
        selectedFeature.props || {},
        (key, val) => {
          if (!selectedFeature.props) selectedFeature.props = {};
          selectedFeature.props[key] = val;
          this.render();
        },
        selectedFeature
      );

      const actions = document.createElement('div');
      actions.className = 'prop-actions';

      if (selectedFeature.kind === 'line' && selectedFeature.points?.length >= 2) {
        const contEndBtn = document.createElement('button');
        contEndBtn.className = 'prop-btn';
        contEndBtn.textContent = t('contFromEnd');
        contEndBtn.addEventListener('click', () => this.continueLineFeature(selectedFeature, false));

        const contStartBtn = document.createElement('button');
        contStartBtn.className = 'prop-btn';
        contStartBtn.textContent = t('contFromStart');
        contStartBtn.addEventListener('click', () => this.continueLineFeature(selectedFeature, true));

        const contRow = document.createElement('div');
        contRow.className = 'prop-actions';
        contRow.appendChild(contStartBtn);
        contRow.appendChild(contEndBtn);
        card.appendChild(form);
        if (UNOPENED_ELIGIBLE_TYPES.has(selectedFeature.type)) {
          card.appendChild(this._buildZOrderControl(selectedFeature));
          if (this.gradeLimitEnabled && !selectedFeature.props?.tunnel) {
            const dense = flattenCurvePoints(selectedFeature.points, selectedFeature.props?.smooth !== false, 16);
            const cum = computeCumulativeArcLength(dense);
            const gradeInfo = evaluateRoadGradeSpans(this.terrain, selectedFeature, dense, cum);
            if (gradeInfo.steepSpans.length > 0) {
              const vBtn = document.createElement('button');
              vBtn.type = 'button';
              vBtn.className = 'prop-btn';
              vBtn.style.background = '#fee2e2';
              vBtn.style.borderColor = '#ef4444';
              vBtn.style.color = '#991b1b';
              vBtn.textContent = t('propSteepAction', { n: gradeInfo.steepSpans.length });
              vBtn.addEventListener('click', () => this.convertSteepSpansToViaduct(selectedFeature));
              const vRow = document.createElement('div');
              vRow.className = 'prop-actions';
              vRow.appendChild(vBtn);
              card.appendChild(vRow);
            }
          }
          if (selectedFeature.props?.bridgeSpans?.length > 0) {
            const clrBtn = document.createElement('button');
            clrBtn.type = 'button';
            clrBtn.className = 'prop-btn';
            clrBtn.textContent = t('propClearBridgeSpans');
            clrBtn.addEventListener('click', () => {
              this.pushHistory();
              delete selectedFeature.props.bridgeSpans;
              this._updateDescriptionPanel();
              this.render();
            });
            const clrRow = document.createElement('div');
            clrRow.className = 'prop-actions';
            clrRow.appendChild(clrBtn);
            card.appendChild(clrRow);
          }
          if (selectedFeature.props?.tunnelSpans?.length > 0) {
            const clrTunBtn = document.createElement('button');
            clrTunBtn.type = 'button';
            clrTunBtn.className = 'prop-btn';
            clrTunBtn.textContent = t('propClearTunnelSpans');
            clrTunBtn.addEventListener('click', () => {
              this.pushHistory();
              delete selectedFeature.props.tunnelSpans;
              this._updateDescriptionPanel();
              this.render();
            });
            const clrTunRow = document.createElement('div');
            clrTunRow.className = 'prop-actions';
            clrTunRow.appendChild(clrTunBtn);
            card.appendChild(clrTunRow);
          }
          if (selectedFeature.props?.shieldPos || selectedFeature.props?.labelPos || selectedFeature.props?.labelRot) {
            const rstBtn = document.createElement('button');
            rstBtn.type = 'button';
            rstBtn.className = 'prop-btn';
            rstBtn.textContent = t('resetShieldLabelPos');
            rstBtn.addEventListener('click', () => {
              this.pushHistory();
              delete selectedFeature.props.shieldPos;
              delete selectedFeature.props.labelPos;
              delete selectedFeature.props.labelRot;
              this._updateDescriptionPanel();
              this.render();
            });
            const rstRow = document.createElement('div');
            rstRow.className = 'prop-actions';
            rstRow.appendChild(rstBtn);
            card.appendChild(rstRow);
          }
          if (selectedFeature.props?.tunnel && this._isSubRiverTunnel(selectedFeature)) {
            const subBtn = document.createElement('button');
            subBtn.type = 'button';
            subBtn.className = 'prop-btn';
            subBtn.textContent = t('convertToBridge');
            subBtn.addEventListener('click', () => this.convertTunnelToBridge(selectedFeature));
            const subRow = document.createElement('div');
            subRow.className = 'prop-actions';
            subRow.appendChild(subBtn);
            card.appendChild(subRow);
          }
        }
        card.appendChild(contRow);
        if (UNOPENED_ELIGIBLE_TYPES.has(selectedFeature.type) && (selectedFeature.props?.routeNo || selectedFeature.props?.label)) {
          const tip = document.createElement('p');
          tip.className = 'desc-text';
          tip.textContent = t('roadBadgeLabelTip');
          card.appendChild(tip);
        }
      } else {
        card.appendChild(form);
      }

      if (selectedFeature.type === 'sym_bridge') {
        if (this._findBridgeCrossingPair(selectedFeature)) {
          const tunBtn = document.createElement('button');
          tunBtn.type = 'button';
          tunBtn.className = 'prop-btn';
          tunBtn.textContent = t('convertToSubTunnel');
          tunBtn.addEventListener('click', () => this.convertBridgeToSubRiverTunnel(selectedFeature));
          const tunRow = document.createElement('div');
          tunRow.className = 'prop-actions';
          tunRow.appendChild(tunBtn);
          card.appendChild(tunRow);
        }
        const tip = document.createElement('p');
        tip.className = 'desc-text';
        tip.textContent = t('bridgeHandleTip');
        card.appendChild(tip);
      }

      if (selectedFeature && AUTO_BUILDING_ZONE_TYPES.has(selectedFeature.type)) {
        const count = this.features.filter((f) => f.kind === 'building' && f.props?.zoneId === selectedFeature.id).length;
        const roadCount = this.features.filter((f) => f.kind === 'line' && f.props?.zoneId === selectedFeature.id).length;
        const statusP = document.createElement('p');
        statusP.className = 'zone-gen-status';
        statusP.id = 'zone-gen-status';
        statusP.textContent =
          roadCount > 0
            ? t('zoneGenCountWithRoads', { roads: roadCount, count })
            : t('zoneGenCount', { count });
        card.appendChild(statusP);

        const zoneBtnRow = document.createElement('div');
        zoneBtnRow.className = 'prop-actions';

        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.id = 'btn-regen-zone';
        regenBtn.className = 'prop-btn';
        regenBtn.textContent = t('regenZoneBuildings');
        regenBtn.addEventListener('click', () => this.regenerateZoneBuildings(selectedFeature));
        zoneBtnRow.appendChild(regenBtn);

        const clearZoneBtn = document.createElement('button');
        clearZoneBtn.type = 'button';
        clearZoneBtn.id = 'btn-clear-zone';
        clearZoneBtn.className = 'prop-btn';
        clearZoneBtn.textContent = t('clearZoneBuildings');
        clearZoneBtn.addEventListener('click', () => this.clearZoneBuildings(selectedFeature));
        zoneBtnRow.appendChild(clearZoneBtn);

        card.appendChild(zoneBtnRow);
      }

      if (selectedFeature.kind === 'building') {
        const cluster = findOverlappingBuildingCluster(selectedFeature, this.features);
        if (cluster.length >= 2) {
          const mergeOverlapBtn = document.createElement('button');
          mergeOverlapBtn.className = 'prop-btn';
          mergeOverlapBtn.textContent = t('mergeOverlapping', { n: cluster.length });
          mergeOverlapBtn.addEventListener('click', () => this.mergeBuildingList(cluster));
          const mergeRow = document.createElement('div');
          mergeRow.className = 'prop-actions';
          mergeRow.appendChild(mergeOverlapBtn);
          card.appendChild(mergeRow);
        }

        const tip = document.createElement('p');
        tip.className = 'desc-text';
        tip.textContent = `${t('buildingRotTip')} ${t('buildingMergeTip')}`;
        card.appendChild(tip);
      }

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'prop-btn';
      copyBtn.id = 'btn-copy-selected';
      copyBtn.textContent = t('copyBtnLabel');
      copyBtn.addEventListener('click', () => this.copySelected());
      actions.appendChild(copyBtn);

      if (this.clipboard.length > 0) {
        const pasteBtn = document.createElement('button');
        pasteBtn.type = 'button';
        pasteBtn.className = 'prop-btn';
        pasteBtn.id = 'btn-paste-clipboard';
        pasteBtn.textContent = t('pasteBtnLabel');
        pasteBtn.addEventListener('click', () => this.pasteClipboard());
        actions.appendChild(pasteBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.className = 'prop-btn danger';
      delBtn.textContent = t('deleteSelected');
      delBtn.addEventListener('click', () => this.deleteSelected());
      actions.appendChild(delBtn);

      card.appendChild(actions);
      body.appendChild(card);
      return;
    }

    // 2. Otherwise describe active tool
    if (this.activeTool === 'select') {
      this.dom.activeToolBadge.textContent = t('badgeSelect');
      const card = document.createElement('div');
      card.className = 'desc-card';
      card.innerHTML = `
        <div class="desc-name">${t('selectTitle')}</div>
        <p class="desc-text">${t('selectDesc')}</p>
      `;
      if (this.clipboard.length > 0) {
        const actions = document.createElement('div');
        actions.className = 'prop-actions';
        const pasteBtn = document.createElement('button');
        pasteBtn.type = 'button';
        pasteBtn.className = 'prop-btn';
        pasteBtn.id = 'btn-paste-clipboard';
        pasteBtn.textContent = t('pasteBtnLabel');
        pasteBtn.addEventListener('click', () => this.pasteClipboard());
        actions.appendChild(pasteBtn);
        card.appendChild(actions);
      }
      body.appendChild(card);
      return;
    }

    if (this.activeTool === 'pan') {
      this.dom.activeToolBadge.textContent = t('badgePan');
      body.innerHTML = `
        <div class="desc-card">
          <div class="desc-name">${t('panTitle')}</div>
          <p class="desc-text">${t('panDesc')}</p>
        </div>
      `;
      return;
    }

    if (this.activeTool === 'eraser') {
      this.dom.activeToolBadge.textContent = t('badgeEraser');
      const card = document.createElement('div');
      card.className = 'desc-card';
      card.innerHTML = `
        <div class="desc-name">${t('eraserTitle')}</div>
        <p class="desc-text">${t('eraserDesc')}</p>
      `;
      card.appendChild(this._buildBrushRadiusControl());
      body.appendChild(card);
      return;
    }

    if (this.activeTool === 'terrain-up' || this.activeTool === 'terrain-down') {
      const isUp = this.activeTool === 'terrain-up';
      this.dom.activeToolBadge.textContent = t(isUp ? 'badgeTerrainUp' : 'badgeTerrainDown');
      const card = document.createElement('div');
      card.className = 'desc-card';
      card.innerHTML = `
        <div class="desc-name">${t(isUp ? 'terrainUpTitle' : 'terrainDownTitle')}</div>
        <p class="desc-text">${t(isUp ? 'terrainUpDesc' : 'terrainDownDesc')}</p>
      `;

      // 3-way Brush Shape Selector: 원형 | 타원형 | 일자형
      const shapeRow = document.createElement('div');
      shapeRow.className = 'prop-row';
      shapeRow.innerHTML = `<label>${t('brushShape')}</label>`;
      const seg = document.createElement('div');
      seg.className = 'segmented-toggle cols-3';
      [
        ['circle', 'shapeCircle'],
        ['ellipse', 'shapeEllipse'],
        ['line', 'shapeLine']
      ].forEach(([shapeId, key]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `seg-btn ${this.brushShape === shapeId ? 'active' : ''}`;
        b.textContent = t(key);
        b.addEventListener('click', () => {
          this.brushShape = shapeId;
          this.terrainLineStart = null;
    this.pendingImport = null;
          this._updateDescriptionPanel();
          this.render();
        });
        seg.appendChild(b);
      });
      shapeRow.appendChild(seg);
      card.appendChild(shapeRow);

      card.appendChild(this._buildBrushRadiusControl());
      card.appendChild(this._buildBrushStrengthControl());

      if (this.brushShape === 'ellipse') {
        const angRow = document.createElement('div');
        angRow.className = 'prop-row';
        angRow.innerHTML = `<label>${t('brushAngle', { val: this.brushAngle })}</label>`;
        const angInp = document.createElement('input');
        angInp.type = 'range';
        angInp.min = '-180';
        angInp.max = '180';
        angInp.step = '5';
        angInp.value = String(this.brushAngle);
        angInp.addEventListener('input', (e) => {
          this.brushAngle = Number(e.target.value);
          angRow.querySelector('label').textContent = t('brushAngle', { val: this.brushAngle });
          this.render();
        });
        angRow.appendChild(angInp);
        card.appendChild(angRow);

        const aspRow = document.createElement('div');
        aspRow.className = 'prop-row';
        aspRow.innerHTML = `<label>${t('brushAspect', { val: this.brushAspect.toFixed(1) })}</label>`;
        const aspInp = document.createElement('input');
        aspInp.type = 'range';
        aspInp.min = '1.4';
        aspInp.max = '4.0';
        aspInp.step = '0.2';
        aspInp.value = String(this.brushAspect);
        aspInp.addEventListener('input', (e) => {
          this.brushAspect = Number(e.target.value);
          aspRow.querySelector('label').textContent = t('brushAspect', { val: this.brushAspect.toFixed(1) });
          this.render();
        });
        aspRow.appendChild(aspInp);
        card.appendChild(aspRow);
      } else if (this.brushShape === 'line') {
        const tip = document.createElement('p');
        tip.className = 'desc-text';
        tip.textContent = t('lineBrushTip');
        card.appendChild(tip);
      }

      const globalRow = document.createElement('div');
      globalRow.className = 'prop-actions';
      const liftAll = document.createElement('button');
      liftAll.className = 'prop-btn';
      liftAll.textContent = t('liftAll');
      liftAll.addEventListener('click', () => {
        this.pushHistory();
        for (let i = 0; i < this.terrain.heights.length; i++) this.terrain.heights[i] += 10;
        this.terrain.dirty = true;
        this.render();
      });
      const lowerAll = document.createElement('button');
      lowerAll.className = 'prop-btn';
      lowerAll.textContent = t('lowerAll');
      lowerAll.addEventListener('click', () => {
        this.pushHistory();
        for (let i = 0; i < this.terrain.heights.length; i++) this.terrain.heights[i] -= 10;
        this.terrain.dirty = true;
        this.render();
      });
      globalRow.appendChild(liftAll);
      globalRow.appendChild(lowerAll);
      card.appendChild(globalRow);
      body.appendChild(card);
      return;
    }

    // Symbol Tool selected
    const sym = SYMBOL_MAP[this.activeTool];
    if (!sym) return;
    const symText = getSymbolText(sym);
    this.dom.activeToolBadge.textContent = symText.origin;

    const modeKey =
      sym.drawMode === 'point'
        ? 'modePoint'
        : sym.drawMode === 'line'
        ? 'modeLine'
        : sym.drawMode === 'polygon'
        ? 'modePolygon'
        : sym.drawMode === 'building'
        ? 'modeBuilding'
        : 'modeLabel';

    const card = document.createElement('div');
    card.className = 'desc-card';
    card.innerHTML = `
      <div class="desc-title-row">
        <canvas class="desc-preview-canvas" width="76" height="64"></canvas>
        <div>
          <div class="desc-name">${symText.name}</div>
          <div class="desc-cat">${symText.origin} · ${t(modeKey)}</div>
        </div>
      </div>
      <p class="desc-text">${symText.description}</p>
    `;
    const prev = card.querySelector('canvas');
    const pctx = prev.getContext('2d');
    pctx.scale(2, 2);
    drawSymbolThumbnail(pctx, sym.id, 38, 32);

    const form = this._buildPropertyForm(sym.id, this.draftProps, (key, val) => {
      this.draftProps[key] = val;
    });
    card.appendChild(form);
    body.appendChild(card);
  }

  _buildBrushRadiusControl() {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>${t('brushRadius', { val: this.brushRadius })}</label>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '30';
    input.max = '240';
    input.value = String(this.brushRadius);
    input.addEventListener('input', (e) => {
      this.brushRadius = Number(e.target.value);
      row.querySelector('label').textContent = t('brushRadius', { val: this.brushRadius });
      this.render();
    });
    row.appendChild(input);
    return row;
  }

  _buildBrushStrengthControl() {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>${t('brushStrength', { val: this.brushStrength })}</label>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '4';
    input.max = '40';
    input.value = String(this.brushStrength);
    input.addEventListener('input', (e) => {
      this.brushStrength = Number(e.target.value);
      row.querySelector('label').textContent = t('brushStrength', { val: this.brushStrength });
    });
    row.appendChild(input);
    return row;
  }

  _buildPropertyForm(typeId, props, onChange, selectedFeature = null) {
    const sym = SYMBOL_MAP[typeId];
    const form = document.createElement('div');
    form.className = 'prop-form';

    const addTextRow = (label, key, placeholder = '') => {
      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<label>${label}</label>`;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = props[key] ?? '';
      inp.placeholder = placeholder;
      inp.addEventListener('input', (e) => onChange(key, e.target.value));
      row.appendChild(inp);
      form.appendChild(row);
    };

    const addNumberRow = (label, key, min, max, step = 1, defaultVal = 0) => {
      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<label>${label}</label>`;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.dataset.propKey = key;
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = props[key] ?? defaultVal;
      inp.addEventListener('input', (e) => onChange(key, Number(e.target.value)));
      row.appendChild(inp);
      form.appendChild(row);
    };

    // Label / Route / Style fields depending on type
    if (!typeId.startsWith('bound_')) {
      addTextRow(typeId === 'sym_triangulation' || typeId === 'sym_spot_elev' ? t('propElevValue') : t('propLabel'), 'label', t('propLabelPlaceholder'));
    }

    if (typeId === 'road_expressway' || typeId === 'road_expressway_oneway' || typeId === 'road_national' || typeId === 'road_local') {
      addTextRow(t('propRouteNo'), 'routeNo', t('propRoutePlaceholder'));

      const shieldRow = document.createElement('div');
      shieldRow.className = 'prop-row';
      shieldRow.innerHTML = `<label>${t('propShieldStyle')}</label>`;
      const shieldSel = document.createElement('select');
      const shieldOpts = [['auto', t('shieldAuto')]];
      if (typeId === 'road_expressway' || typeId === 'road_expressway_oneway') {
        shieldOpts.push(['city_express', t('shieldCityExpress')]);
        shieldOpts.push(['local_express', t('shieldLocalExpress')]);
      } else if (typeId === 'road_national') {
        shieldOpts.push(['national_oval', t('shieldNationalOval')]);
        shieldOpts.push(['city_normal', t('shieldCityNormal')]);
      } else {
        shieldOpts.push(['local_express', t('shieldLocalExpress')]);
        shieldOpts.push(['city_normal', t('shieldCityNormal')]);
      }
      shieldOpts.forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        if ((props.shieldStyle || 'auto') === val) opt.selected = true;
        shieldSel.appendChild(opt);
      });
      shieldSel.addEventListener('change', (e) => onChange('shieldStyle', e.target.value));
      shieldRow.appendChild(shieldSel);
      form.appendChild(shieldRow);

      addNumberRow(t('propShieldScale'), 'shieldScale', 0.6, 2.5, 0.1, 1);
    }

    if (selectedFeature && selectedFeature.kind === 'line' && (UNOPENED_ELIGIBLE_TYPES.has(typeId) || typeId === 'river' || typeId === 'canal')) {
      addNumberRow(t('propRoadLabelSize'), 'labelSize', 7, 32, 1, 11);
    }

    if (selectedFeature && selectedFeature.kind === 'line' && UNOPENED_ELIGIBLE_TYPES.has(typeId)) {
      addNumberRow(t('propRoadLabelRot'), 'labelRot', -180, 180, 5, 0);
    }

    if (typeId === 'label') {
      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<label>${t('propLabelStyle')}</label>`;
      const sel = document.createElement('select');
      [
        ['area', t('styleArea')],
        ['mountain', t('styleMountain')],
        ['water', t('styleWater')],
        ['facility', t('styleFacility')]
      ].forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        if ((props.labelStyle || 'area') === val) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', (e) => onChange('labelStyle', e.target.value));
      row.appendChild(sel);
      form.appendChild(row);

      addNumberRow(t('propFontSize'), 'fontSize', 9, 36, 1);
      addNumberRow(t('propRotation'), 'rotation', -180, 180, 5);
    }

    if (typeId === 'rail_subway' || typeId === 'sym_station') {
      const colGroup = document.createElement('div');
      colGroup.className = 'color-control-group';

      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<label>${t('propLineColor')}</label>`;
      const wrap = document.createElement('div');
      wrap.className = 'color-picker-inline';

      const picker = document.createElement('input');
      picker.type = 'color';
      picker.value = props.color || '#9333EA';
      const hexLabel = document.createElement('span');
      hexLabel.className = 'color-hex-code';
      hexLabel.textContent = picker.value;

      const swatchRow = document.createElement('div');
      swatchRow.className = 'color-swatch-row';

      const syncSwatches = (val) => {
        hexLabel.textContent = val;
        picker.value = val;
        swatchRow.querySelectorAll('.color-swatch').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.color.toUpperCase() === val.toUpperCase());
        });
      };

      picker.addEventListener('input', (e) => {
        syncSwatches(e.target.value);
        onChange('color', e.target.value);
      });

      for (const preset of SUBWAY_COLORS) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'color-swatch';
        sw.style.background = preset.color;
        sw.dataset.color = preset.color;
        sw.title = `${preset.name} (${preset.color})`;
        if ((props.color || '#9333EA').toUpperCase() === preset.color.toUpperCase()) {
          sw.classList.add('active');
        }
        sw.addEventListener('click', () => {
          syncSwatches(preset.color);
          onChange('color', preset.color);
        });
        swatchRow.appendChild(sw);
      }

      wrap.appendChild(picker);
      wrap.appendChild(hexLabel);
      row.appendChild(wrap);
      colGroup.appendChild(row);
      colGroup.appendChild(swatchRow);
      form.appendChild(colGroup);
    }

    if (typeId === 'sym_station') {
      const row = document.createElement('div');
      row.className = 'prop-row';
      row.innerHTML = `<label>${t('propStationStyle')}</label>`;
      const sel = document.createElement('select');
      [
        ['circle', t('stationCircle')],
        ['transfer', t('stationTransfer')],
        ['rect', t('stationRect')]
      ].forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        if ((props.stationStyle || 'circle') === val) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', (e) => onChange('stationStyle', e.target.value));
      row.appendChild(sel);
      form.appendChild(row);
      addNumberRow(t('propRotation'), 'rotation', -180, 180, 5);
    }

    if (sym?.drawMode === 'building') {
      if (props.shape !== 'merged') {
        const shapeRow = document.createElement('div');
        shapeRow.className = 'prop-row';
        shapeRow.innerHTML = `<label>${t('propBuildingShape')}</label>`;
        const sel = document.createElement('select');
        BUILDING_SHAPES.forEach((sh) => {
          const opt = document.createElement('option');
          opt.value = sh;
          opt.textContent = t(`bShape_${sh}`);
          if ((props.shape || 'rect') === sh) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.addEventListener('change', (e) => onChange('shape', e.target.value));
        shapeRow.appendChild(sel);
        form.appendChild(shapeRow);
      }
      if (selectedFeature) {
        const addDimRow = (lbl, dimKey) => {
          const row = document.createElement('div');
          row.className = 'prop-row';
          row.innerHTML = `<label>${lbl}</label>`;
          const inp = document.createElement('input');
          inp.type = 'number';
          inp.dataset.dimKey = dimKey;
          inp.min = '8';
          inp.max = '800';
          inp.step = '2';
          inp.value = String(Math.round(selectedFeature[dimKey] || 26));
          inp.addEventListener('input', (e) => {
            const nextVal = Math.max(8, Math.min(800, Number(e.target.value) || 8));
            const oldVal = Math.max(8, Number(selectedFeature[dimKey]) || 26);
            if (selectedFeature.props?.shape === 'merged' && Array.isArray(selectedFeature.contours)) {
              const ratio = nextVal / oldVal;
              selectedFeature.contours = selectedFeature.contours.map((ring) =>
                ring.map((p) => ({
                  x: dimKey === 'w' ? p.x * ratio : p.x,
                  y: dimKey === 'h' ? p.y * ratio : p.y
                }))
              );
            }
            selectedFeature[dimKey] = nextVal;
            this.render();
          });
          row.appendChild(inp);
          form.appendChild(row);
        };
        addDimRow(t('propWidth'), 'w');
        addDimRow(t('propHeight'), 'h');
      }
      addNumberRow(t('propRotation'), 'rotation', -180, 180, 5);
    }

    if (typeId === 'sym_bridge') {
      const bridgeProps = {
        ...props,
        length: props.length ?? 22,
        width: props.width ?? 12,
        bend: props.bend ?? 0
      };
      const addBridgeNum = (label, key, min, max, step = 1, allowNeg = false) => {
        const row = document.createElement('div');
        row.className = 'prop-row';
        row.innerHTML = `<label>${label}</label>`;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.dataset.propKey = key;
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
        inp.value = String(bridgeProps[key]);
        inp.addEventListener('input', (e) => {
          const val = Number(e.target.value);
          const next = allowNeg ? (Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : 0) : Math.max(min, val || min);
          onChange(key, next);
        });
        row.appendChild(inp);
        form.appendChild(row);
      };
      addBridgeNum(t('propBridgeLength'), 'length', 8, 200, 2);
      addBridgeNum(t('propBridgeWidth'), 'width', 4, 100, 1);
      addBridgeNum(t('propBridgeBend'), 'bend', -120, 120, 2, true);
      addNumberRow(t('propRotation'), 'rotation', -180, 180, 5);
    } else if (typeId === 'sym_dam') {
      addNumberRow(t('propRotation'), 'rotation', -180, 180, 5);
    } else if (typeId === 'sym_crossing') {
      addNumberRow(t('propSymbolScale'), 'scale', 0.6, 2.0, 0.1, 0.9);
    }

    if (typeId === 'river') {
      addNumberRow(t('propRiverWidth'), 'width', 1, 14, 1);
    }

    if (typeId === 'manual_contour') {
      addNumberRow(t('propContourElev'), 'elevation', -100, 3000, 10);
    }

    if (AUTO_BUILDING_ZONE_TYPES.has(typeId) || typeId === 'zone_urban' || typeId === 'zone_greenbelt' || typeId === 'zone_park') {
      const colorRow = document.createElement('div');
      colorRow.className = 'prop-row';
      colorRow.innerHTML = `<label>${t('propZoneColor')}</label>`;
      const seg = document.createElement('div');
      seg.className = 'segmented-toggle';
      const btnShow = document.createElement('button');
      btnShow.type = 'button';
      btnShow.className = `seg-btn ${!props.hideColor ? 'active' : ''}`;
      btnShow.textContent = t('zoneColorShow');
      const btnHide = document.createElement('button');
      btnHide.type = 'button';
      btnHide.className = `seg-btn ${props.hideColor ? 'active' : ''}`;
      btnHide.textContent = t('zoneColorHide');
      const pickHide = (hide) => {
        btnShow.classList.toggle('active', !hide);
        btnHide.classList.toggle('active', hide);
        onChange('hideColor', hide);
      };
      btnShow.addEventListener('click', () => pickHide(false));
      btnHide.addEventListener('click', () => pickHide(true));
      seg.appendChild(btnShow);
      seg.appendChild(btnHide);
      colorRow.appendChild(seg);
      form.appendChild(colorRow);
    }

    if (AUTO_BUILDING_ZONE_TYPES.has(typeId)) {
      const roadGenRow = document.createElement('div');
      roadGenRow.className = 'prop-row';
      roadGenRow.innerHTML = `<label>${t('propZoneAutoRoads')}</label>`;
      const rSeg = document.createElement('div');
      rSeg.className = 'segmented-toggle';
      const btnRoadOff = document.createElement('button');
      btnRoadOff.type = 'button';
      btnRoadOff.className = `seg-btn ${!props.autoRoads ? 'active' : ''}`;
      btnRoadOff.textContent = t('zoneRoadsOff');
      const btnRoadOn = document.createElement('button');
      btnRoadOn.type = 'button';
      btnRoadOn.className = `seg-btn ${props.autoRoads ? 'active' : ''}`;
      btnRoadOn.textContent = t('zoneRoadsOn');
      const pickAutoRoads = (enabled) => {
        if (selectedFeature) this.pushHistory();
        btnRoadOff.classList.toggle('active', !enabled);
        btnRoadOn.classList.toggle('active', enabled);
        onChange('autoRoads', enabled);
        if (selectedFeature) {
          this.regenerateZoneBuildings(selectedFeature, { keepSeed: true, pushUndo: false });
        }
      };
      btnRoadOff.addEventListener('click', () => pickAutoRoads(false));
      btnRoadOn.addEventListener('click', () => pickAutoRoads(true));
      rSeg.appendChild(btnRoadOff);
      rSeg.appendChild(btnRoadOn);
      roadGenRow.appendChild(rSeg);
      form.appendChild(roadGenRow);

      const densRow = document.createElement('div');
      densRow.className = 'prop-row';
      densRow.innerHTML = `<label>${t('propZoneDensity')}</label>`;
      const dSeg = document.createElement('div');
      dSeg.className = 'segmented-toggle cols-4';
      const curDens = props.density || 'normal';
      [
        ['sparse', 'densitySparse'],
        ['normal', 'densityNormal'],
        ['dense', 'densityDense'],
        ['overdense', 'densityOverdense']
      ].forEach(([val, k]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `seg-btn ${curDens === val ? 'active' : ''}`;
        b.textContent = t(k);
        b.addEventListener('click', () => {
          dSeg.querySelectorAll('.seg-btn').forEach((btn) => btn.classList.remove('active'));
          b.classList.add('active');
          onChange('density', val);
          if (selectedFeature) {
            this.regenerateZoneBuildings(selectedFeature, { keepSeed: true, pushUndo: false });
          }
        });
        dSeg.appendChild(b);
      });
      densRow.appendChild(dSeg);
      form.appendChild(densRow);

      const scaleRow = document.createElement('div');
      scaleRow.className = 'prop-row';
      scaleRow.innerHTML = `<label>${t('propZoneBldScale')}</label>`;
      const scaleInp = document.createElement('input');
      scaleInp.type = 'number';
      scaleInp.dataset.propKey = 'buildingScale';
      scaleInp.min = '0.5';
      scaleInp.max = '2.0';
      scaleInp.step = '0.1';
      scaleInp.value = String(props.buildingScale ?? 1);
      scaleInp.addEventListener('input', (e) => {
        const val = Math.max(0.5, Math.min(2.0, Number(e.target.value) || 1));
        onChange('buildingScale', val);
        if (selectedFeature) {
          this.regenerateZoneBuildings(selectedFeature, { keepSeed: true, pushUndo: false });
        }
      });
      scaleRow.appendChild(scaleInp);
      form.appendChild(scaleRow);

      const globalBox = document.createElement('div');
      globalBox.className = 'zone-type-color-grid';
      globalBox.innerHTML = `<div class="zone-type-color-title">${t('propZoneTypeColors')}</div>`;
      const chipList = document.createElement('div');
      chipList.className = 'zone-type-color-list';
      [
        ['zone_apartment', '#c48b52', 'zoneColorApt'],
        ['zone_housing', '#FFCC99', 'zoneColorHouse'],
        ['zone_commercial', '#5357b5', 'zoneColorComm']
      ].forEach(([zt, hex, lblKey]) => {
        const lbl = document.createElement('label');
        lbl.className = 'zone-color-chip';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.dataset.zoneColorType = zt;
        chk.checked = !this.hiddenZoneColors[zt];
        chk.addEventListener('change', (e) => {
          this.hiddenZoneColors[zt] = !e.target.checked;
          this.render();
        });
        const dot = document.createElement('span');
        dot.className = 'zone-color-dot';
        dot.style.background = hex;
        const txt = document.createElement('span');
        txt.textContent = t(lblKey);
        lbl.appendChild(chk);
        lbl.appendChild(dot);
        lbl.appendChild(txt);
        chipList.appendChild(lbl);
      });
      globalBox.appendChild(chipList);
      form.appendChild(globalBox);
    }

    if (sym?.drawMode === 'line') {
      const addSegmentedToggle = (labelText, leftLabel, rightLabel, isLeftActive, onPick) => {
        const row = document.createElement('div');
        row.className = 'prop-row';
        row.innerHTML = `<label>${labelText}</label>`;
        const seg = document.createElement('div');
        seg.className = 'segmented-toggle';

        const btnLeft = document.createElement('button');
        btnLeft.type = 'button';
        btnLeft.className = `seg-btn ${isLeftActive ? 'active' : ''}`;
        btnLeft.textContent = leftLabel;

        const btnRight = document.createElement('button');
        btnRight.type = 'button';
        btnRight.className = `seg-btn ${!isLeftActive ? 'active' : ''}`;
        btnRight.textContent = rightLabel;

        const update = (pickLeft) => {
          btnLeft.classList.toggle('active', pickLeft);
          btnRight.classList.toggle('active', !pickLeft);
          onPick(pickLeft);
        };

        btnLeft.addEventListener('click', () => update(true));
        btnRight.addEventListener('click', () => update(false));
        seg.appendChild(btnLeft);
        seg.appendChild(btnRight);
        row.appendChild(seg);
        form.appendChild(row);
      };

      addSegmentedToggle(
        t('propDrawMode'),
        t('curveMode'),
        t('straightMode'),
        props.smooth !== false,
        (pickCurve) => onChange('smooth', pickCurve)
      );

      if (UNOPENED_ELIGIBLE_TYPES.has(typeId)) {
        addSegmentedToggle(
          t('propOpenStatus'),
          t('statusOpened'),
          t('statusUnopened'),
          !props.unopened,
          (pickOpened) => onChange('unopened', !pickOpened)
        );
        addSegmentedToggle(
          t('propTunnel'),
          t('tunnelSurface'),
          t('tunnelBore'),
          !props.tunnel,
          (pickSurface) => onChange('tunnel', !pickSurface)
        );
        if (!selectedFeature) {
          addSegmentedToggle(
            t('propGradeLimit'),
            t('gradeLimitOn'),
            t('gradeLimitOff'),
            this.gradeLimitEnabled,
            (pickOn) => this._setGradeLimitEnabled(pickOn)
          );
          const std = ROAD_GRADE_STANDARDS[typeId];
          if (std) {
            const hint = document.createElement('p');
            hint.className = 'desc-text';
            hint.textContent = t('gradeStdHint', { flat: std.flat, mountain: std.mountain });
            form.appendChild(hint);
          }
        }
      }
    }

    return form;
  }

  // === COORDINATE HELPERS ===
  screenToWorld(sx, sy) {
    return {
      x: (sx - this.panX) / this.zoom,
      y: (sy - this.panY) / this.zoom
    };
  }

  _eventCanvasCoords(e) {
    const rect = this.dom.canvas.getBoundingClientRect();
    return {
      sx: e.clientX - rect.left,
      sy: e.clientY - rect.top
    };
  }

  // === CAMERA & SCROLLBARS ===
  fitToViewport() {
    const pad = 28;
    const worldW = this.terrain.worldW;
    const worldH = this.terrain.worldH;
    const zx = (this.viewW - pad * 2) / worldW;
    const zy = (this.viewH - pad * 2) / worldH;
    this.zoom = Math.max(0.2, Math.min(2.5, Math.min(zx, zy)));
    this.panX = (this.viewW - worldW * this.zoom) / 2;
    this.panY = (this.viewH - worldH * this.zoom) / 2;
    this._syncViewportUI();
  }

  zoomAtViewportCenter(factor) {
    this.zoomAtPoint(this.viewW / 2, this.viewH / 2, factor);
  }

  zoomAtPoint(sx, sy, factor) {
    const oldZoom = this.zoom;
    const newZoom = Math.max(0.2, Math.min(4.0, oldZoom * factor));
    if (newZoom === oldZoom) return;
    const wx = (sx - this.panX) / oldZoom;
    const wy = (sy - this.panY) / oldZoom;
    this.zoom = newZoom;
    this.panX = sx - wx * newZoom;
    this.panY = sy - wy * newZoom;
    this._syncViewportUI();
    this.render();
  }

  _syncViewportUI() {
    this.dom.zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
    this._updateScaleBar();
    this._updateScrollbars();
  }

  _updateMapSizeUI() {
    const w = this.terrain.widthKm;
    const h = this.terrain.heightKm;
    this.dom.btnMapSize.textContent = t('mapSizeBtn', { w, h });
  }

  _updateScaleBar() {
    const info = computeScaleBarInfo(this.terrain.pxPerKm, this.zoom);
    this.dom.scaleRatioText.textContent = info.ratioText;
    this.dom.scaleSegments.style.width = `${info.barPx}px`;
    this.dom.scaleLabels.innerHTML = `<span>0</span><span>${info.halfLabel}</span><span>${info.fullLabel}</span>`;
  }

  _getScrollBounds() {
    const margin = 120;
    const worldW = this.terrain.worldW;
    const worldH = this.terrain.worldH;
    const minPanX = this.viewW - worldW * this.zoom - margin;
    const maxPanX = margin;
    const minPanY = this.viewH - worldH * this.zoom - margin;
    const maxPanY = margin;
    return {
      minPanX: Math.min(minPanX, maxPanX - 10),
      maxPanX: Math.max(maxPanX, minPanX + 10),
      minPanY: Math.min(minPanY, maxPanY - 10),
      maxPanY: Math.max(maxPanY, minPanY + 10)
    };
  }

  _updateScrollbars() {
    const bounds = this._getScrollBounds();
    const hTrackW = Math.max(60, this.dom.hTrack.clientWidth - 36);
    const vTrackH = Math.max(60, this.dom.vTrack.clientHeight - 36);

    const totalW = Math.max(this.viewW, this.terrain.worldW * this.zoom + 240);
    const totalH = Math.max(this.viewH, this.terrain.worldH * this.zoom + 240);

    const hThumbW = Math.max(36, Math.min(hTrackW, (this.viewW / totalW) * hTrackW));
    const vThumbH = Math.max(36, Math.min(vTrackH, (this.viewH / totalH) * vTrackH));

    const rx = Math.max(0, Math.min(1, (bounds.maxPanX - this.panX) / Math.max(1, bounds.maxPanX - bounds.minPanX)));
    const ry = Math.max(0, Math.min(1, (bounds.maxPanY - this.panY) / Math.max(1, bounds.maxPanY - bounds.minPanY)));

    this.dom.hThumb.style.width = `${hThumbW}px`;
    this.dom.hThumb.style.left = `${18 + rx * (hTrackW - hThumbW)}px`;

    this.dom.vThumb.style.height = `${vThumbH}px`;
    this.dom.vThumb.style.top = `${18 + ry * (vTrackH - vThumbH)}px`;
  }

  _bindScrollbar(track, thumb, axis) {
    let dragging = false;
    let startPos = 0;
    let startThumbPos = 0;

    thumb.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      dragging = true;
      startPos = axis === 'h' ? e.clientX : e.clientY;
      startThumbPos = parseFloat(axis === 'h' ? thumb.style.left || '18' : thumb.style.top || '18');
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const bounds = this._getScrollBounds();
      if (axis === 'h') {
        const trackW = Math.max(60, track.clientWidth - 36);
        const thumbW = thumb.offsetWidth;
        const maxOffset = Math.max(1, trackW - thumbW);
        const nextLeft = Math.max(18, Math.min(18 + maxOffset, startThumbPos + (e.clientX - startPos)));
        const ratio = (nextLeft - 18) / maxOffset;
        this.panX = bounds.maxPanX - ratio * (bounds.maxPanX - bounds.minPanX);
      } else {
        const trackH = Math.max(60, track.clientHeight - 36);
        const thumbH = thumb.offsetHeight;
        const maxOffset = Math.max(1, trackH - thumbH);
        const nextTop = Math.max(18, Math.min(18 + maxOffset, startThumbPos + (e.clientY - startPos)));
        const ratio = (nextTop - 18) / maxOffset;
        this.panY = bounds.maxPanY - ratio * (bounds.maxPanY - bounds.minPanY);
      }
      this._updateScrollbars();
      this.render();
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });

    track.addEventListener('mousedown', (e) => {
      if (e.target === thumb) return;
      const rect = track.getBoundingClientRect();
      const bounds = this._getScrollBounds();
      if (axis === 'h') {
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - 18) / Math.max(1, rect.width - 36)));
        this.panX = bounds.maxPanX - ratio * (bounds.maxPanX - bounds.minPanX);
      } else {
        const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top - 18) / Math.max(1, rect.height - 36)));
        this.panY = bounds.maxPanY - ratio * (bounds.maxPanY - bounds.minPanY);
      }
      this._updateScrollbars();
      this.render();
    });
  }

  // === HISTORY (UNDO / REDO) ===
  _captureSnapshot() {
    return {
      features: JSON.parse(JSON.stringify(this.features)),
      terrainState: this.terrain.cloneState()
    };
  }

  _applySnapshot(snap) {
    this.features = JSON.parse(JSON.stringify(snap.features));
    this.terrain.restoreState(snap.terrainState);
    this.selectedId = null;
    this.selectedIds = [];
    this.cancelActiveDraw();
    this._updateTerrainReadout();
    this._updateMapSizeUI();
    this._syncViewportUI();
    this._updateDescriptionPanel();
    this.render();
  }

  pushHistory() {
    this.undoStack.push(this._captureSnapshot());
    if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
    this.redoStack = [];
    this._updateHistoryButtons();
  }

  undo() {
    if (this.undoStack.length === 0) return;
    this.redoStack.push(this._captureSnapshot());
    const prev = this.undoStack.pop();
    this._applySnapshot(prev);
    this._updateHistoryButtons();
  }

  redo() {
    if (this.redoStack.length === 0) return;
    this.undoStack.push(this._captureSnapshot());
    const next = this.redoStack.pop();
    this._applySnapshot(next);
    this._updateHistoryButtons();
  }

  _updateHistoryButtons() {
    this.dom.btnUndo.disabled = this.undoStack.length === 0;
    this.dom.btnRedo.disabled = this.redoStack.length === 0;
  }

  // === CANVAS INTERACTION ===
  _onCanvasMouseDown(e) {
    const { sx, sy } = this._eventCanvasCoords(e);
    const wpt = this.screenToWorld(sx, sy);

    // Middle button, Right button (Mac two-finger click-drag), Spacebar, or Pan tool -> Pan
    if (e.button === 1 || e.button === 2 || this.spaceHeld || this.activeTool === 'pan') {
      this.isPanning = true;
      this.lastRightDragMoved = false;
      this.panStart = {
        x: e.clientX,
        y: e.clientY,
        panX: this.panX,
        panY: this.panY,
        button: e.button,
        moved: false
      };
      this.dom.canvas.style.cursor = 'grabbing';
      return;
    }

    if (e.button !== 0) return;

    // Allow grabbing rotation / resize handles of selected object directly
    if (this.selectedId) {
      const sel = this.features.find((f) => f.id === this.selectedId);
      const canHandle =
        this.activeTool === 'select' ||
        this.activeTool === sel?.type ||
        (this.activeTool === 'building' && sel?.kind === 'building');
      if (sel && canHandle) {
        if (sel.kind === 'building') {
          const corners = getBuildingResizeHandles(sel, this.zoom);
          for (const ch of corners) {
            if (Math.hypot(ch.x - wpt.x, ch.y - wpt.y) <= 10 / this.zoom) {
              this.pushHistory();
              const w0 = Math.max(8, Number(sel.w) || 26);
              const h0 = Math.max(8, Number(sel.h) || 14);
              const rad = ((Number(sel.props?.rotation) || 0) * Math.PI) / 180;
              const cos = Math.cos(rad);
              const sin = Math.sin(rad);
              const ax = -ch.sx * (w0 / 2);
              const ay = -ch.sy * (h0 / 2);
              this.dragState = {
                type: 'resize-building',
                feature: sel,
                sx: ch.sx,
                sy: ch.sy,
                w0,
                h0,
                rad,
                anchorWorld: {
                  x: sel.x + ax * cos - ay * sin,
                  y: sel.y + ax * sin + ay * cos
                },
                origContours:
                  sel.props?.shape === 'merged' && Array.isArray(sel.contours)
                    ? sel.contours.map((ring) => ring.map((p) => ({ x: p.x, y: p.y })))
                    : null
              };
              return;
            }
          }
        }
        if (sel.type === 'sym_bridge') {
          const bHandle = getBridgeBendHandle(sel);
          if (Math.hypot(bHandle.x - wpt.x, bHandle.y - wpt.y) <= 10 / this.zoom) {
            this.pushHistory();
            this.dragState = { type: 'bend-bridge', feature: sel };
            return;
          }
          const rHandle = getBridgeResizeHandle(sel, this.zoom);
          if (Math.hypot(rHandle.x - wpt.x, rHandle.y - wpt.y) <= 11 / this.zoom) {
            this.pushHistory();
            this.dragState = { type: 'resize-bridge', feature: sel };
            return;
          }
        }
        if (sel.kind === 'building' || sel.kind === 'label' || sel.type === 'sym_bridge' || sel.type === 'sym_dam') {
          const handle = getBuildingRotateHandle(sel, this.zoom);
          if (Math.hypot(handle.x - wpt.x, handle.y - wpt.y) <= 11 / this.zoom) {
            this.pushHistory();
            this.dragState = { type: 'rotate', feature: sel };
            return;
          }
        }
        if (sel.kind === 'line' && !sel.props?.tunnel) {
          const lineHandle = this._hitRoadBadgeOrLabelHandles(sel, wpt.x, wpt.y, true);
          if (lineHandle) {
            this.pushHistory();
            this.dragState = lineHandle;
            return;
          }
        }
      }
    }

    // Terrain Sculpt Brush
    if (this.activeTool === 'terrain-up' || this.activeTool === 'terrain-down') {
      if (this.brushShape === 'line') {
        this.terrainLineStart = { x: wpt.x, y: wpt.y };
        this.isBrushing = true;
        this.render();
        return;
      }
      this.pushHistory();
      this.isBrushing = true;
      const sign = this.activeTool === 'terrain-up' ? 1 : -1;
      this.terrain.applyBrush(wpt.x, wpt.y, this.brushRadius, sign * this.brushStrength, {
        shape: this.brushShape,
        angle: this.brushAngle,
        aspect: this.brushAspect
      });
      this._updateTelemetry(wpt);
      this.render();
      return;
    }

    // Eraser Brush
    if (this.activeTool === 'eraser') {
      this.pushHistory();
      this.isBrushing = true;
      this._eraseAt(wpt.x, wpt.y);
      this.render();
      return;
    }

    // Select & Move / Rotate Tool
    if (this.activeTool === 'select') {
      if (this.selectedId) {
        const sel = this.features.find((f) => f.id === this.selectedId);
        // Check vertex handle of currently selected line/polygon
        if (sel && sel.points) {
          const hitR = 9 / this.zoom;
          for (let i = 0; i < sel.points.length; i++) {
            if (Math.hypot(sel.points[i].x - wpt.x, sel.points[i].y - wpt.y) <= hitR) {
              this.pushHistory();
              this.dragState = { type: 'vertex', feature: sel, index: i };
              return;
            }
          }
        }
      }

      // Direct hit on any road's route shield or road name label
      for (let i = this.features.length - 1; i >= 0; i--) {
        const rf = this.features[i];
        if (rf.kind !== 'line' || !UNOPENED_ELIGIBLE_TYPES.has(rf.type)) continue;
        const badgeHit = this._hitRoadBadgeOrLabelHandles(rf, wpt.x, wpt.y, false);
        if (badgeHit) {
          this.selectedId = rf.id;
          this.selectedIds = [rf.id];
          this._updateDescriptionPanel();
          this.pushHistory();
          this.dragState = badgeHit;
          this.render();
          return;
        }
      }

      const hit = this._hitTestFeature(wpt.x, wpt.y);
      if (e.shiftKey && hit && hit.kind === 'building') {
        // Multi-select buildings with Shift+Click
        if (this.selectedId && !this.selectedIds.includes(this.selectedId)) {
          const cur = this.features.find((f) => f.id === this.selectedId);
          if (cur && cur.kind === 'building') this.selectedIds.push(this.selectedId);
        }
        if (this.selectedIds.includes(hit.id)) {
          this.selectedIds = this.selectedIds.filter((id) => id !== hit.id);
        } else {
          this.selectedIds.push(hit.id);
        }
        this.selectedId = this.selectedIds[this.selectedIds.length - 1] || null;
        this._updateDescriptionPanel();
        this.render();
        return;
      }

      if (hit && this.selectedIds.includes(hit.id) && this.selectedIds.length >= 2) {
        this.pushHistory();
        const group = this.selectedIds.map((id) => this.features.find((f) => f.id === id)).filter(Boolean);
        this.dragState = {
          type: 'move-group',
          features: group,
          lastX: wpt.x,
          lastY: wpt.y
        };
        this.render();
        return;
      }

      this.selectedId = hit ? hit.id : null;
      this.selectedIds = hit ? [hit.id] : [];
      this._updateDescriptionPanel();
      if (hit) {
        this.pushHistory();
        this.dragState = {
          type: 'move',
          feature: hit,
          lastX: wpt.x,
          lastY: wpt.y
        };
      }
      this.render();
      return;
    }

    // Drawing Symbol Tools
    const sym = SYMBOL_MAP[this.activeTool];
    if (!sym) return;

    if (sym.drawMode === 'point' || sym.drawMode === 'label') {
      this.pushHistory();
      let placeX = Math.round(wpt.x);
      let placeY = Math.round(wpt.y);
      const nextProps = { ...this.draftProps };

      if (sym.id === 'sym_station') {
        const snap = this._findRailSnap(wpt);
        if (snap) {
          placeX = Math.round(snap.x);
          placeY = Math.round(snap.y);
          if (snap.color) nextProps.color = snap.color;
          if (nextProps.stationStyle === 'rect') {
            nextProps.rotation = Math.round((snap.angle * 180) / Math.PI);
          }
        }
      } else if (sym.id === 'sym_bridge') {
        const snap = this._findBridgeRoadSnap(wpt);
        if (snap) {
          placeX = snap.x;
          placeY = snap.y;
          nextProps.rotation = snap.rotDeg;
          nextProps.bend = snap.bend;
          nextProps.width = snap.width;
          nextProps.attachedRoadId = snap.feature.id;
          nextProps.attachedSHit = snap.sHit;
          if (nextProps.length == null || nextProps.length === 22) {
            nextProps.length = snap.length;
          }
        }
      }

      const feat = {
        id: `f_${Date.now()}_${this.nextId++}`,
        kind: sym.drawMode === 'label' ? 'label' : 'point',
        type: sym.id,
        x: placeX,
        y: placeY,
        props: nextProps
      };
      this.features.push(feat);
      this.selectedId = feat.id;
      this.selectedIds = [feat.id];
      this._updateDescriptionPanel();
      this.render();
      return;
    }

    if (sym.drawMode === 'building') {
      this.activeDraw = {
        mode: 'building',
        type: sym.id,
        shape: this.draftProps.shape || 'rect',
        rotation: Number(this.draftProps.rotation) || 0,
        start: wpt
      };
      return;
    }

    if (sym.drawMode === 'line' || sym.drawMode === 'polygon') {
      if (!this.activeDraw) {
        const smooth = sym.drawMode === 'line' ? this.draftProps.smooth !== false : false;
        const unopened = sym.drawMode === 'line' && UNOPENED_ELIGIBLE_TYPES.has(sym.id) ? !!this.draftProps.unopened : false;
        const tunnel = sym.drawMode === 'line' && UNOPENED_ELIGIBLE_TYPES.has(sym.id) ? !!this.draftProps.tunnel : false;

        // Check if clicking on an existing road/line endpoint or centerline to continue or connect seamlessly
        let startPt = wpt;
        let startSnap = null;
        if (sym.drawMode === 'line') {
          const ep = this._findLineEndpointSnap(wpt, sym.id, { forConnect: false });
          if (ep) {
            const sameStatus =
              !ep.isCrossType &&
              !!ep.feature.props?.tunnel === tunnel &&
              !!ep.feature.props?.unopened === unopened;
            if (sameStatus && (ep.atStart === true || ep.atStart === false)) {
              this.continueLineFeature(ep.feature, ep.atStart);
              return;
            }
            // Start a flush-connected new segment (other road type, mid-line IC ramp, or tunnel split)
            startPt = { x: ep.x, y: ep.y };
            startSnap = ep;
          }
        }

        this.activeDraw = {
          mode: sym.drawMode,
          type: sym.id,
          smooth,
          unopened,
          tunnel,
          startSnap,
          endSnap: null,
          points: [startPt]
        };
        const symName = getSymbolText(sym).name;
        this._showDrawHud(symName, sym.drawMode, smooth, sym.id, unopened, tunnel);
      } else {
        const last = this.activeDraw.points[this.activeDraw.points.length - 1];
        const snap =
          this.activeDraw.mode === 'line'
            ? this._findLineEndpointSnap(wpt, this.activeDraw.type, {
                forConnect: true,
                excludeFeature: this.activeDraw.continuingFeature || null
              })
            : null;
        const targetPt = snap ? { x: snap.x, y: snap.y } : wpt;

        if (Math.hypot(last.x - targetPt.x, last.y - targetPt.y) > 4 / this.zoom) {
          this.activeDraw.points.push(targetPt);
          this.activeDraw.endSnap = snap || null;
        }
      }
      this.render();
    }
  }

  _onWindowMouseMove(e) {
    const { sx, sy } = this._eventCanvasCoords(e);
    const wpt = this.screenToWorld(sx, sy);
    this.hoverWorld = wpt;
    this.hoverSnap =
      this.activeTool === 'sym_station'
        ? this._findRailSnap(wpt)
        : this.activeTool === 'sym_bridge'
        ? this._findBridgeRoadSnap(wpt)
        : null;
    const hoverSym = SYMBOL_MAP[this.activeTool];
    if (this.activeDraw && this.activeDraw.mode === 'line') {
      this.hoverEndpointSnap = this._findLineEndpointSnap(wpt, this.activeDraw.type, {
        forConnect: true,
        excludeFeature: this.activeDraw.continuingFeature || null
      });
    } else if (!this.activeDraw && hoverSym?.drawMode === 'line') {
      this.hoverEndpointSnap = this._findLineEndpointSnap(wpt, hoverSym.id, { forConnect: false });
    } else {
      this.hoverEndpointSnap = null;
    }
    this.brushCursor = {
      x: wpt.x,
      y: wpt.y,
      radius: this.brushRadius,
      shape: this.brushShape,
      angle: this.brushAngle,
      aspect: this.brushAspect
    };
    this._updateTelemetry(wpt);

    if (this.isPanning && this.panStart) {
      const dx = e.clientX - this.panStart.x;
      const dy = e.clientY - this.panStart.y;
      if (Math.hypot(dx, dy) > 4) {
        this.panStart.moved = true;
      }
      this.panX = this.panStart.panX + dx;
      this.panY = this.panStart.panY + dy;
      this._updateScrollbars();
      this.render();
      return;
    }

    if (this.isBrushing) {
      if (this.activeTool === 'terrain-up' || this.activeTool === 'terrain-down') {
        if (this.brushShape === 'line') {
          this.render();
          return;
        }
        const sign = this.activeTool === 'terrain-up' ? 1 : -1;
        this.terrain.applyBrush(wpt.x, wpt.y, this.brushRadius, sign * (this.brushStrength * 0.45), {
          shape: this.brushShape,
          angle: this.brushAngle,
          aspect: this.brushAspect
        });
        this.render();
      } else if (this.activeTool === 'eraser') {
        this._eraseAt(wpt.x, wpt.y);
        this.render();
      }
      return;
    }

    if (this.dragState) {
      const f = this.dragState.feature;
      if (this.dragState.type === 'rotate') {
        let deg = Math.round((Math.atan2(wpt.y - f.y, wpt.x - f.x) * 180) / Math.PI + 90);
        if (deg > 180) deg -= 360;
        if (deg < -180) deg += 360;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        if (!f.props) f.props = {};
        f.props.rotation = deg;
        this._syncRotationInput(deg);
      } else if (this.dragState.type === 'resize-building') {
        const { sx, sy, w0, h0, rad, anchorWorld, origContours } = this.dragState;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const vx = (wpt.x - anchorWorld.x) * cos + (wpt.y - anchorWorld.y) * sin;
        const vy = -(wpt.x - anchorWorld.x) * sin + (wpt.y - anchorWorld.y) * cos;
        let nextW = Math.max(8, Math.min(800, Math.round(sx * vx)));
        let nextH = Math.max(8, Math.min(800, Math.round(sy * vy)));
        if (f.props?.shape === 'circle') {
          nextW = nextH = Math.max(nextW, nextH);
        } else if (e.shiftKey) {
          const scale = Math.max(nextW / w0, nextH / h0);
          nextW = Math.max(8, Math.min(800, Math.round(w0 * scale)));
          nextH = Math.max(8, Math.min(800, Math.round(h0 * scale)));
        }
        if (origContours) {
          const rx = nextW / w0;
          const ry = nextH / h0;
          f.contours = origContours.map((ring) => ring.map((p) => ({ x: p.x * rx, y: p.y * ry })));
        }
        f.w = nextW;
        f.h = nextH;
        const cxLocal = sx * (nextW / 2);
        const cyLocal = sy * (nextH / 2);
        f.x = Math.round(anchorWorld.x + cxLocal * cos - cyLocal * sin);
        f.y = Math.round(anchorWorld.y + cxLocal * sin + cyLocal * cos);
        this._syncBuildingSizeInputs(nextW, nextH);
      } else if (this.dragState.type === 'bend-bridge') {
        const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
        const localY = -(wpt.x - f.x) * Math.sin(rad) + (wpt.y - f.y) * Math.cos(rad);
        if (!f.props) f.props = {};
        f.props.bend = Math.max(-120, Math.min(120, Math.round(localY)));
        this._syncBridgeBendInput(f.props.bend);
      } else if (this.dragState.type === 'resize-bridge') {
        const dx = wpt.x - f.x;
        const dy = wpt.y - f.y;
        const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
        const lx = Math.abs(dx * Math.cos(rad) + dy * Math.sin(rad));
        const ly = Math.abs(-dx * Math.sin(rad) + dy * Math.cos(rad));
        const bend = Number(f.props?.bend) || 0;
        if (!f.props) f.props = {};
        const nextLen = Math.max(8, Math.min(200, Math.round(lx * 2)));
        const nextWid = Math.max(4, Math.min(100, Math.round((ly - 3 - Math.max(0, bend)) * 2)));
        f.props.length = nextLen;
        f.props.width = nextWid;
        // Re-align along attached curved road if placed on a road
        if (f.props.attachedRoadId && f.props.attachedSHit != null) {
          const road = this.features.find((rf) => rf.id === f.props.attachedRoadId);
          if (road && road.points?.length >= 2) {
            const pts = flattenCurvePoints(road.points, road.props?.smooth !== false, 16);
            const cum = computeCumulativeArcLength(pts);
            const sp = computeCurveBridgeSpan(pts, cum, f.props.attachedSHit - nextLen * 0.5, f.props.attachedSHit + nextLen * 0.5);
            f.x = sp.x;
            f.y = sp.y;
            f.props.rotation = sp.rotDeg;
            f.props.bend = sp.bend;
            this._syncRotationInput(sp.rotDeg);
            this._syncBridgeBendInput(sp.bend);
          }
        }
        this._syncBridgeSizeInputs(f.props.length, f.props.width);
      } else if (this.dragState.type === 'rotate-road-label') {
        let deg = Math.round((Math.atan2(wpt.y - this.dragState.cy, wpt.x - this.dragState.cx) * 180) / Math.PI + 90);
        if (deg > 180) deg -= 360;
        if (deg < -180) deg += 360;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        if (!f.props) f.props = {};
        f.props.labelRot = deg;
        this._syncLabelRotInput(deg);
      } else if (this.dragState.type === 'move-road-shield') {
        if (!f.props) f.props = {};
        f.props.shieldPos = {
          x: Math.round(wpt.x + this.dragState.offX),
          y: Math.round(wpt.y + this.dragState.offY)
        };
      } else if (this.dragState.type === 'move-road-label') {
        if (!f.props) f.props = {};
        f.props.labelPos = {
          x: Math.round(wpt.x + this.dragState.offX),
          y: Math.round(wpt.y + this.dragState.offY)
        };
      } else if (this.dragState.type === 'vertex') {
        let nextPt = { x: wpt.x, y: wpt.y };
        const isEnd = this.dragState.index === 0 || this.dragState.index === f.points.length - 1;
        if (f.kind === 'line' && UNOPENED_ELIGIBLE_TYPES.has(f.type) && isEnd && !e.altKey) {
          const snap = this._findLineEndpointSnap(wpt, f.type, { forConnect: true, excludeFeature: f });
          this.hoverEndpointSnap = snap;
          if (snap) {
            nextPt = { x: snap.x, y: snap.y };
            if (!f.props) f.props = {};
            if (this.dragState.index === 0) {
              if (f.props.startZ == null) f.props.startZ = Number(f.props.zLevel) || 0;
              f.props.startZ = snap.zLevel;
            } else {
              if (f.props.endZ == null) f.props.endZ = Number(f.props.zLevel) || 0;
              f.props.endZ = snap.zLevel;
            }
          }
        } else {
          this.hoverEndpointSnap = null;
        }
        f.points[this.dragState.index] = nextPt;
      } else if (this.dragState.type === 'move-group') {
        const dx = wpt.x - this.dragState.lastX;
        const dy = wpt.y - this.dragState.lastY;
        this.dragState.lastX = wpt.x;
        this.dragState.lastY = wpt.y;
        for (const gf of this.dragState.features) {
          if (gf.points) {
            gf.points.forEach((p) => { p.x += dx; p.y += dy; });
          } else {
            gf.x += dx;
            gf.y += dy;
          }
        }
      } else if (this.dragState.type === 'move') {
        const dx = wpt.x - this.dragState.lastX;
        const dy = wpt.y - this.dragState.lastY;
        this.dragState.lastX = wpt.x;
        this.dragState.lastY = wpt.y;
        if (f.points) {
          f.points.forEach((p) => {
            p.x += dx;
            p.y += dy;
          });
          if (f.props?.shieldPos) {
            f.props.shieldPos.x += dx;
            f.props.shieldPos.y += dy;
          }
          if (f.props?.labelPos) {
            f.props.labelPos.x += dx;
            f.props.labelPos.y += dy;
          }
        } else {
          f.x += dx;
          f.y += dy;
        }
      }
      this.render();
      return;
    }

    if (
      this.activeDraw ||
      this.activeTool === 'sym_station' ||
      this.activeTool === 'sym_bridge' ||
      this.hoverEndpointSnap ||
      (hoverSym?.drawMode === 'line' && !this.activeDraw) ||
      this.activeTool === 'terrain-up' ||
      this.activeTool === 'terrain-down' ||
      this.activeTool === 'eraser'
    ) {
      this.render();
    }
  }

  _onWindowMouseUp(e) {
    if (this.isPanning) {
      this.lastRightDragMoved = !!(this.panStart?.button === 2 && this.panStart.moved);
      this.isPanning = false;
      this.panStart = null;
      this._syncToolHighlights();
      return;
    }

    if (this.isBrushing) {
      if (this.brushShape === 'line' && this.terrainLineStart && (this.activeTool === 'terrain-up' || this.activeTool === 'terrain-down')) {
        const { sx, sy } = this._eventCanvasCoords(e);
        const end = this.screenToWorld(sx, sy);
        const sign = this.activeTool === 'terrain-up' ? 1 : -1;
        this.pushHistory();
        this.terrain.applyLineBrush(
          this.terrainLineStart.x,
          this.terrainLineStart.y,
          end.x,
          end.y,
          this.brushRadius,
          sign * this.brushStrength * 1.4
        );
        this.terrainLineStart = null;
    this.pendingImport = null;
        this.render();
      }
      this.isBrushing = false;
      return;
    }

    if (this.dragState) {
      const wasVertex = this.dragState.type === 'vertex';
      this.dragState = null;
      if (wasVertex) {
        this.hoverEndpointSnap = null;
        this._updateDescriptionPanel();
        this.render();
      }
      return;
    }

    if (this.activeDraw && this.activeDraw.mode === 'building') {
      const { sx, sy } = this._eventCanvasCoords(e);
      const wpt = this.screenToWorld(sx, sy);
      const start = this.activeDraw.start;
      const dx = Math.abs(wpt.x - start.x);
      const dy = Math.abs(wpt.y - start.y);
      const shape = this.draftProps.shape || 'rect';
      const defaultSide = shape === 'circle' || shape === 'cross' || shape === 'courtyard' ? 36 : 34;
      const defaultH = shape === 'circle' || shape === 'cross' || shape === 'courtyard' ? 36 : shape === 'l_shape' || shape === 'u_shape' ? 28 : 18;
      let w = dx < 6 ? defaultSide : Math.round(dx);
      let h = dy < 6 ? defaultH : Math.round(dy);
      if (shape === 'circle' && dx >= 6 && dy >= 6) {
        w = h = Math.max(w, h);
      }
      const cx = dx < 6 ? start.x : (start.x + wpt.x) / 2;
      const cy = dy < 6 ? start.y : (start.y + wpt.y) / 2;

      this.pushHistory();
      const feat = {
        id: `f_${Date.now()}_${this.nextId++}`,
        kind: 'building',
        type: 'building',
        x: Math.round(cx),
        y: Math.round(cy),
        w,
        h,
        props: { ...this.draftProps, shape }
      };
      this.features.push(feat);
      this.activeDraw = null;
      this.selectedId = feat.id;
      this.selectedIds = [feat.id];
      this._updateDescriptionPanel();
      this.render();
    }
  }

  _onCanvasDblClick(e) {
    if (this.activeDraw && (this.activeDraw.mode === 'line' || this.activeDraw.mode === 'polygon')) {
      this.finishActiveDraw();
    }
  }

  _onCanvasWheel(e) {
    e.preventDefault();
    const { sx, sy } = this._eventCanvasCoords(e);
    if (e.altKey && this.selectedId) {
      // Option(Alt) + two-finger swipe rotates selected building / rotatable symbol
      const sel = this.features.find((f) => f.id === this.selectedId);
      if (sel && sel.kind === 'line' && sel.props?.label) {
        if (!sel.props) sel.props = {};
        const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        let next = Math.round((Number(sel.props.labelRot) || 0) + delta * 0.4);
        next = ((next + 180) % 360 + 360) % 360 - 180;
        sel.props.labelRot = next;
        this._syncLabelRotInput(next);
        this.render();
        return;
      }
      if (sel && (sel.kind === 'building' || sel.kind === 'label' || sel.type === 'sym_bridge' || sel.type === 'sym_dam')) {
        if (!sel.props) sel.props = {};
        const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        let next = Math.round((Number(sel.props.rotation) || 0) + delta * 0.4);
        next = ((next + 180) % 360 + 360) % 360 - 180;
        sel.props.rotation = next;
        this._syncRotationInput(next);
        this.render();
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      // Trackpad pinch-to-zoom (ctrlKey) or Cmd/Ctrl + wheel zoom around cursor
      const zoomScale = Math.exp(-e.deltaY * 0.01);
      const clampedFactor = Math.max(0.75, Math.min(1.35, zoomScale));
      this.zoomAtPoint(sx, sy, clampedFactor);
    } else {
      // Trackpad two-finger swipe / scroll pans the map in all directions without interrupting active draw
      this.panX -= e.deltaX;
      this.panY -= e.deltaY;
      this.hoverWorld = this.screenToWorld(sx, sy);
      this._updateScrollbars();
      this.render();
    }
  }

  _onKeyDown(e) {
    if (e.key === 'Escape') {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        document.activeElement.blur();
      }
      const importModal = document.getElementById('import-modal');
      if (importModal && !importModal.classList.contains('hidden')) {
        importModal.classList.add('hidden');
        return;
      }
      const manualModal = document.getElementById('manual-modal');
      if (manualModal && !manualModal.classList.contains('hidden')) {
        manualModal.classList.add('hidden');
        return;
      }
      const aboutModal = document.getElementById('about-modal');
      if (aboutModal && !aboutModal.classList.contains('hidden')) {
        aboutModal.classList.add('hidden');
        return;
      }
      if (!this.dom.mapSizePopover.classList.contains('hidden')) {
        this.dom.mapSizePopover.classList.add('hidden');
        return;
      }
      if (this.activeDraw || this.activeTool !== 'select') {
        this._selectModeTool('select');
      } else if (this.selectedId || this.selectedIds.length > 0) {
        this.selectedId = null;
        this.selectedIds = [];
        this._updateDescriptionPanel();
        this.render();
      }
      return;
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Space') {
      this.spaceHeld = true;
      this.dom.canvas.style.cursor = 'grab';
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
      const selText = window.getSelection?.()?.toString();
      if (!selText) {
        e.preventDefault();
        this.copySelected();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      this.pasteClipboard();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      this.mergeShortcut();
      return;
    }
    if (e.key === 'Enter' && this.activeDraw) {
      this.finishActiveDraw();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedId) {
      this.deleteSelected();
    } else if (e.key.toLowerCase() === 'v') {
      this._selectModeTool('select');
    } else if (e.key.toLowerCase() === 'e') {
      this._selectModeTool('eraser');
    }
  }

  _onKeyUp(e) {
    if (e.code === 'Space') {
      this.spaceHeld = false;
      this._syncToolHighlights();
    }
  }

  _syncRotationInput(val) {
    const inp = this.dom.descBody.querySelector('input[data-prop-key="rotation"]');
    if (inp) inp.value = String(val);
  }

  _syncLabelRotInput(val) {
    const inp = this.dom.descBody.querySelector('input[data-prop-key="labelRot"]');
    if (inp) inp.value = String(val);
  }

  _syncBridgeSizeInputs(lenVal, widVal) {
    const lenInp = this.dom.descBody.querySelector('input[data-prop-key="length"]');
    const widInp = this.dom.descBody.querySelector('input[data-prop-key="width"]');
    if (lenInp) lenInp.value = String(lenVal);
    if (widInp) widInp.value = String(widVal);
  }

  _syncBridgeBendInput(bendVal) {
    const inp = this.dom.descBody.querySelector('input[data-prop-key="bend"]');
    if (inp) inp.value = String(bendVal);
  }

  _syncBuildingSizeInputs(wVal, hVal) {
    const wInp = this.dom.descBody.querySelector('input[data-dim-key="w"]');
    const hInp = this.dom.descBody.querySelector('input[data-dim-key="h"]');
    if (wInp) wInp.value = String(wVal);
    if (hInp) hInp.value = String(hVal);
  }

  _buildZOrderControl(feature) {
    const wrap = document.createElement('div');
    wrap.className = 'zorder-group';

    const getStartZ = () => Number(feature.props?.startZ ?? feature.props?.zLevel) || 0;
    const getEndZ = () => Number(feature.props?.endZ ?? feature.props?.zLevel) || 0;
    const formatZ = (z) => (z === 0 ? t('zLayerBase') : t('zLayerValue', { val: z > 0 ? `+${z}` : z }));
    const formatSpanZ = () => {
      const sz = getStartZ();
      const ez = getEndZ();
      return sz === ez ? formatZ(sz) : `${formatZ(sz)} → ${formatZ(ez)}`;
    };

    const header = document.createElement('div');
    header.className = 'zorder-header';
    const lbl = document.createElement('span');
    lbl.textContent = t('propZOrder');
    const badge = document.createElement('span');
    badge.className = 'zorder-badge';
    badge.textContent = formatSpanZ();
    header.appendChild(lbl);
    header.appendChild(badge);
    wrap.appendChild(header);

    const btns = document.createElement('div');
    btns.className = 'zorder-btns';

    const getOtherZLevels = () =>
      this.features
        .filter((f) => f.id !== feature.id && f.kind === 'line' && UNOPENED_ELIGIBLE_TYPES.has(f.type))
        .flatMap((f) => [
          Number(f.props?.startZ ?? f.props?.zLevel) || 0,
          Number(f.props?.endZ ?? f.props?.zLevel) || 0
        ]);

    const applyUniformDelta = (computeTarget) => {
      const curTop = Math.max(getStartZ(), getEndZ());
      const curMin = Math.min(getStartZ(), getEndZ());
      const next = computeTarget(curTop, curMin);
      this.pushHistory();
      if (!feature.props) feature.props = {};
      feature.props.zLevel = next;
      feature.props.startZ = next;
      feature.props.endZ = next;
      syncAllUI();
      this.render();
    };

    const specs = [
      ['zToTop', (top) => Math.max(top + 1, ...getOtherZLevels().map((z) => z + 1))],
      ['zUp', (top) => top + 1],
      ['zDown', (_, low) => low - 1],
      ['zToBottom', (_, low) => Math.min(low - 1, ...getOtherZLevels().map((z) => z - 1))]
    ];

    for (const [key, fn] of specs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'prop-btn';
      b.textContent = t(key);
      b.addEventListener('click', () => applyUniformDelta(fn));
      btns.appendChild(b);
    }
    wrap.appendChild(btns);

    // Independent Start Z & End Z steppers for ramp/interchange connections (e.g. 0층 -> +1층)
    const epRow = document.createElement('div');
    epRow.className = 'zorder-endpoints';
    const mkZCell = (labelText, key, getter) => {
      const cell = document.createElement('div');
      cell.className = 'zorder-ep-cell';
      const title = document.createElement('span');
      title.textContent = labelText;
      const ctrl = document.createElement('span');
      ctrl.style.display = 'inline-flex';
      ctrl.style.alignItems = 'center';
      ctrl.style.gap = '3px';
      const btnM = document.createElement('button');
      btnM.type = 'button';
      btnM.className = 'zorder-step-btn';
      btnM.textContent = '−';
      const valSpan = document.createElement('span');
      valSpan.textContent = `${getter()}`;
      const btnP = document.createElement('button');
      btnP.type = 'button';
      btnP.className = 'zorder-step-btn';
      btnP.textContent = '+';

      const step = (delta) => {
        this.pushHistory();
        if (!feature.props) feature.props = {};
        const curOther = key === 'startZ' ? getEndZ() : getStartZ();
        const nextVal = getter() + delta;
        feature.props[key] = nextVal;
        if (key === 'startZ' && feature.props.endZ == null) feature.props.endZ = curOther;
        if (key === 'endZ' && feature.props.startZ == null) feature.props.startZ = curOther;
        if (feature.props.startZ === feature.props.endZ) feature.props.zLevel = nextVal;
        syncAllUI();
        this.render();
      };
      btnM.addEventListener('click', () => step(-1));
      btnP.addEventListener('click', () => step(1));

      ctrl.appendChild(btnM);
      ctrl.appendChild(valSpan);
      ctrl.appendChild(btnP);
      cell.appendChild(title);
      cell.appendChild(ctrl);
      return { cell, update: () => { const v = getter(); valSpan.textContent = v > 0 ? `+${v}` : `${v}`; } };
    };

    const startZCell = mkZCell(t('zStartLabel'), 'startZ', getStartZ);
    const endZCell = mkZCell(t('zEndLabel'), 'endZ', getEndZ);
    epRow.appendChild(startZCell.cell);
    epRow.appendChild(endZCell.cell);
    wrap.appendChild(epRow);

    // Start / End Elevation (m) controls so ramps can have distinct endpoint elevations
    const pFirst = feature.points[0];
    const pLast = feature.points[feature.points.length - 1];
    const terrainStart = Math.round(this.terrain.sampleElevation(pFirst.x, pFirst.y));
    const terrainEnd = Math.round(this.terrain.sampleElevation(pLast.x, pLast.y));

    const elevTitle = document.createElement('div');
    elevTitle.className = 'zorder-header';
    elevTitle.innerHTML = `<span>${t('propEndpointElev')}</span>`;
    wrap.appendChild(elevTitle);

    const elevRow = document.createElement('div');
    elevRow.className = 'elev-endpoints-row';

    const mkElevInp = (lblText, propKey, fallback) => {
      const box = document.createElement('label');
      box.className = 'elev-ep-field';
      box.textContent = lblText;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.step = '2';
      inp.placeholder = String(fallback);
      inp.value = feature.props?.[propKey] != null ? String(feature.props[propKey]) : '';
      inp.addEventListener('input', (e) => {
        if (!feature.props) feature.props = {};
        if (e.target.value === '') delete feature.props[propKey];
        else feature.props[propKey] = Number(e.target.value);
        this.render();
      });
      box.appendChild(inp);
      return { box, inp };
    };

    const startEBox = mkElevInp(t('startElevLabel'), 'startElev', terrainStart);
    const endEBox = mkElevInp(t('endElevLabel'), 'endElev', terrainEnd);
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'prop-btn';
    resetBtn.style.alignSelf = 'end';
    resetBtn.textContent = t('resetElevAuto');
    resetBtn.addEventListener('click', () => {
      if (!feature.props) return;
      this.pushHistory();
      delete feature.props.startElev;
      delete feature.props.endElev;
      startEBox.inp.value = '';
      endEBox.inp.value = '';
      this.render();
    });

    elevRow.appendChild(startEBox.box);
    elevRow.appendChild(endEBox.box);
    elevRow.appendChild(resetBtn);
    wrap.appendChild(elevRow);

    const syncAllUI = () => {
      badge.textContent = formatSpanZ();
      startZCell.update();
      endZCell.update();
    };
    syncAllUI();

    return wrap;
  }

  _showDrawHud(name, mode, smooth, typeId = '', unopened = false, tunnel = false) {
    this.dom.drawHud.classList.remove('hidden');
    if (mode === 'line') {
      this.dom.hudModeGroup.classList.remove('hidden');
      this.dom.btnHudCurve.classList.toggle('active', smooth);
      this.dom.btnHudStraight.classList.toggle('active', !smooth);
      if (UNOPENED_ELIGIBLE_TYPES.has(typeId)) {
        this.dom.hudStatusGroup.classList.remove('hidden');
        this.dom.btnHudOpened.classList.toggle('active', !unopened);
        this.dom.btnHudUnopened.classList.toggle('active', unopened);
        this.dom.btnHudTunnel.classList.toggle('tunnel-active', tunnel);
        this.dom.btnHudGrade.classList.toggle('grade-active', this.gradeLimitEnabled);
      } else {
        this.dom.hudStatusGroup.classList.add('hidden');
      }
      this.dom.drawHudText.textContent = t('hudLinePrompt', { name });
    } else {
      this.dom.hudModeGroup.classList.add('hidden');
      this.dom.hudStatusGroup.classList.add('hidden');
      this.dom.drawHudText.textContent = t('hudPolyPrompt', { name });
    }
  }

  _setDrawSmoothMode(smooth) {
    this.draftProps.smooth = smooth;
    if (this.activeDraw && this.activeDraw.mode === 'line') {
      this.activeDraw.smooth = smooth;
      this.dom.btnHudCurve.classList.toggle('active', smooth);
      this.dom.btnHudStraight.classList.toggle('active', !smooth);
      this.render();
    }
    this._updateDescriptionPanel();
  }

  _setDrawUnopenedMode(unopened) {
    this.draftProps.unopened = unopened;
    if (this.activeDraw && this.activeDraw.mode === 'line') {
      this.activeDraw.unopened = unopened;
      this.dom.btnHudOpened.classList.toggle('active', !unopened);
      this.dom.btnHudUnopened.classList.toggle('active', unopened);
      this.render();
    }
    this._updateDescriptionPanel();
  }

  _setDrawTunnelMode(tunnel) {
    this.draftProps.tunnel = tunnel;
    if (this.activeDraw && this.activeDraw.mode === 'line') {
      this.activeDraw.tunnel = tunnel;
      this.dom.btnHudTunnel.classList.toggle('tunnel-active', tunnel);
      this.render();
    }
    this._updateDescriptionPanel();
  }

  _showGradePrompt(feature, gradeInfo) {
    this._promptFeature = feature;
    this.dom.gradePromptText.textContent = t('gradePromptQuestion', { pct: gradeInfo.maxGradePct });
    this.dom.gradePromptBar.classList.remove('hidden');
  }

  _hideGradePrompt() {
    this._promptFeature = null;
    this.dom.gradePromptBar.classList.add('hidden');
  }

  _findRailRoadCrossings(targetFeature) {
    if (
      !targetFeature ||
      targetFeature.kind !== 'line' ||
      targetFeature.props?.tunnel ||
      !targetFeature.points ||
      targetFeature.points.length < 2
    ) {
      return [];
    }
    const isRail = targetFeature.type?.startsWith('rail_');
    const isRoad = targetFeature.type?.startsWith('road_');
    if (!isRail && !isRoad) return [];

    const others = this.features.filter(
      (f) =>
        f !== targetFeature &&
        f.kind === 'line' &&
        !f.props?.tunnel &&
        f.points?.length >= 2 &&
        (isRail ? f.type?.startsWith('road_') : f.type?.startsWith('rail_'))
    );
    if (others.length === 0) return [];

    const ptsA = flattenCurvePoints(targetFeature.points, targetFeature.props?.smooth !== false, 16);
    if (ptsA.length < 2) return [];
    const cumA = computeCumulativeArcLength(ptsA);
    const totalLenA = cumA[cumA.length - 1] || 0;
    if (totalLenA < 6) return [];

    const ownHalfW = (ROAD_CROSSING_WIDTHS[targetFeature.type] || 6) * 0.5;
    const existingBridges = Array.isArray(targetFeature.props?.bridgeSpans) ? targetFeature.props.bridgeSpans : [];
    const existingTunnels = Array.isArray(targetFeature.props?.tunnelSpans) ? targetFeature.props.tunnelSpans : [];

    const hits = [];
    for (const other of others) {
      const ptsB = flattenCurvePoints(other.points, other.props?.smooth !== false, 16);
      if (ptsB.length < 2) continue;
      const otherHalfW = (ROAD_CROSSING_WIDTHS[other.type] || 6) * 0.5;

      for (let i = 0; i < ptsA.length - 1; i++) {
        const a1 = ptsA[i];
        const a2 = ptsA[i + 1];
        for (let j = 0; j < ptsB.length - 1; j++) {
          const b1 = ptsB[j];
          const b2 = ptsB[j + 1];
          const hit = segmentIntersection(a1, a2, b1, b2);
          if (!hit) continue;

          if (hits.some((h) => Math.hypot(h.x - hit.x, h.y - hit.y) < 22)) continue;
          if (this.features.some((s) => s.type === 'sym_crossing' && Math.hypot(s.x - hit.x, s.y - hit.y) < 24)) continue;

          const sHit = cumA[i] + hit.t * (cumA[i + 1] - cumA[i]);
          const tHit = sHit / totalLenA;
          if (existingBridges.some((sp) => tHit >= sp.t0 && tHit <= sp.t1)) continue;
          if (existingTunnels.some((sp) => tHit >= sp.t0 && tHit <= sp.t1)) continue;

          const angA = Math.atan2(a2.y - a1.y, a2.x - a1.x);
          const angB = Math.atan2(b2.y - b1.y, b2.x - b1.x);
          const sinTheta = Math.max(0.45, Math.abs(Math.sin(angA - angB)));
          const halfSpan = Math.max(15, Math.min(44, (otherHalfW * 2 + ownHalfW * 1.4 + 12) / sinTheta * 0.5));
          const t0 = Math.max(0, (sHit - halfSpan) / totalLenA);
          const t1 = Math.min(1, (sHit + halfSpan) / totalLenA);
          if (t1 - t0 < 0.002) continue;

          // Compute neat offset beside crossing quadrant for level-crossing warning sign
          const ua = { x: Math.cos(angA), y: Math.sin(angA) };
          const ub = { x: Math.cos(angB), y: Math.sin(angB) };
          let bx = ua.x + ub.x;
          let by = ua.y + ub.y;
          let bl = Math.hypot(bx, by);
          if (bl < 0.25) {
            bx = -ua.y;
            by = ua.x;
            bl = 1;
          }
          const offsetDist = Math.max(11, ownHalfW + otherHalfW + 5);
          hits.push({
            x: hit.x,
            y: hit.y,
            signX: Math.round((hit.x + (bx / bl) * offsetDist) * 10) / 10,
            signY: Math.round((hit.y + (by / bl) * offsetDist) * 10) / 10,
            t0: Number(t0.toFixed(4)),
            t1: Number(t1.toFixed(4))
          });
        }
      }
    }
    return hits;
  }

  _checkRailRoadCrossingPrompt(feature) {
    const crossings = this._findRailRoadCrossings(feature);
    if (crossings.length > 0) {
      this._crossingPromptData = { feature, crossings };
      this.dom.crossingPromptText.textContent = t('crossingPromptQuestion', { n: crossings.length });
      this.dom.crossingPromptBar.classList.remove('hidden');
    } else {
      this._hideCrossingPrompt();
    }
  }

  _hideCrossingPrompt() {
    this._crossingPromptData = null;
    this.dom.crossingPromptBar.classList.add('hidden');
  }

  applyRailRoadCrossingChoice(mode) {
    const data = this._crossingPromptData;
    if (!data || !data.feature || !data.crossings?.length) {
      this._hideCrossingPrompt();
      return;
    }
    const { feature, crossings } = data;
    this.pushHistory();
    if (!feature.props) feature.props = {};

    if (mode === 'overpass') {
      const spans = crossings.map((c) => ({ t0: c.t0, t1: c.t1, overpass: true }));
      feature.props.bridgeSpans = mergeBridgeSpans(feature.props.bridgeSpans || [], spans);
    } else if (mode === 'tunnel') {
      const spans = crossings.map((c) => ({ t0: c.t0, t1: c.t1 }));
      feature.props.tunnelSpans = mergeBridgeSpans(feature.props.tunnelSpans || [], spans);
    } else if (mode === 'crossing') {
      for (const c of crossings) {
        if (this.features.some((s) => s.type === 'sym_crossing' && Math.hypot(s.x - c.signX, s.y - c.signY) < 16)) {
          continue;
        }
        this.features.push({
          id: `f_${Date.now()}_${this.nextId++}`,
          kind: 'point',
          type: 'sym_crossing',
          x: c.signX,
          y: c.signY,
          props: { label: '', scale: 0.85, crossingFeatureId: feature.id }
        });
      }
    }

    this._hideCrossingPrompt();
    this._updateDescriptionPanel();
    this.render();
  }

  convertSteepSpansToViaduct(roadFeature) {
    if (!roadFeature || roadFeature.kind !== 'line' || !roadFeature.points?.length) return;
    const dense = flattenCurvePoints(roadFeature.points, roadFeature.props?.smooth !== false, 16);
    const cum = computeCumulativeArcLength(dense);
    const info = evaluateRoadGradeSpans(this.terrain, roadFeature, dense, cum);
    if (!info.steepSpans.length) return;

    this.pushHistory();
    if (!roadFeature.props) roadFeature.props = {};
    roadFeature.props.bridgeSpans = mergeBridgeSpans(roadFeature.props.bridgeSpans || [], info.steepSpans);
    this._updateDescriptionPanel();
    this.render();
  }

  _checkRoadGradePrompt(feature) {
    if (
      !this.gradeLimitEnabled ||
      !feature ||
      feature.kind !== 'line' ||
      feature.props?.tunnel ||
      !UNOPENED_ELIGIBLE_TYPES.has(feature.type)
    ) {
      this._hideGradePrompt();
      return;
    }
    const dense = flattenCurvePoints(feature.points, feature.props?.smooth !== false, 16);
    const cum = computeCumulativeArcLength(dense);
    const info = evaluateRoadGradeSpans(this.terrain, feature, dense, cum);
    if (info.steepSpans.length > 0) {
      this._showGradePrompt(feature, info);
    } else {
      this._hideGradePrompt();
    }
  }

  _setGradeLimitEnabled(enabled) {
    this.gradeLimitEnabled = !!enabled;
    this.dom.btnHudGrade.classList.toggle('grade-active', this.gradeLimitEnabled);
    if (!this.gradeLimitEnabled) this._hideGradePrompt();
    this._updateDescriptionPanel();
    this.render();
  }

  continueLineFeature(feature, atStart = false) {
    if (!feature || !feature.points || feature.points.length < 2) return;
    const sym = SYMBOL_MAP[feature.type];
    this.activeTool = feature.type;
    this.draftProps = { ...(feature.props || {}) };
    this._syncToolHighlights();
    this._updateDescriptionPanel();

    const anchor = atStart ? feature.points[0] : feature.points[feature.points.length - 1];
    const smooth = feature.props?.smooth !== false;
    const unopened = !!feature.props?.unopened;
    const tunnel = !!feature.props?.tunnel;
    this.activeDraw = {
      mode: 'line',
      type: feature.type,
      smooth,
      unopened,
      tunnel,
      continuingFeature: feature,
      atStart,
      points: [{ x: anchor.x, y: anchor.y }]
    };
    this.hoverEndpointSnap = null;
    const symName = sym ? getSymbolText(sym).name : feature.type;
    this._showDrawHud(`${symName} (${t('continueVerb')})`, 'line', smooth, feature.type, unopened, tunnel);
    this.render();
  }

  _findLineEndpointSnap(wpt, typeId, options = {}) {
    const { forConnect = false, excludeFeature = null } = options;
    const isRoadOrRail = UNOPENED_ELIGIBLE_TYPES.has(typeId);
    const epMaxDist = 18 / this.zoom;
    let best = null;
    let bestDist = epMaxDist;

    const getInfoAt = (f, tRatio, px, py, atStart = null) => {
      const sz = Number(f.props?.startZ ?? f.props?.zLevel) || 0;
      const ez = Number(f.props?.endZ ?? f.props?.zLevel) || 0;
      const zLevel =
        atStart === true ? sz : atStart === false ? ez : Math.round(sz + (ez - sz) * tRatio);
      const sE = f.props?.startElev != null ? Number(f.props.startElev) : null;
      const eE = f.props?.endElev != null ? Number(f.props.endElev) : null;
      let elev = this.terrain.sampleElevation(px, py);
      if (atStart === true && sE != null) elev = sE;
      else if (atStart === false && eE != null) elev = eE;
      else if (sE != null && eE != null) elev = sE + (eE - sE) * tRatio;
      return { zLevel, elev };
    };

    // 1. Check endpoints of matching type (or any road/rail type if isRoadOrRail)
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f === excludeFeature || f.kind !== 'line' || !f.points || f.points.length < 2) continue;
      const sameType = f.type === typeId;
      if (!sameType && !(isRoadOrRail && UNOPENED_ELIGIBLE_TYPES.has(f.type))) continue;

      const first = f.points[0];
      const last = f.points[f.points.length - 1];
      const dLast = Math.hypot(wpt.x - last.x, wpt.y - last.y);
      if (dLast < bestDist) {
        bestDist = dLast;
        const info = getInfoAt(f, 1, last.x, last.y, false);
        best = {
          x: last.x,
          y: last.y,
          feature: f,
          atStart: false,
          isCrossType: forConnect || !sameType,
          ...info
        };
      }
      const dFirst = Math.hypot(wpt.x - first.x, wpt.y - first.y);
      if (dFirst < bestDist) {
        bestDist = dFirst;
        const info = getInfoAt(f, 0, first.x, first.y, true);
        best = {
          x: first.x,
          y: first.y,
          feature: f,
          atStart: true,
          isCrossType: forConnect || !sameType,
          ...info
        };
      }
    }
    if (best) return best;

    // 2. For roads/railways: also snap onto vertices or centerline of any other road/rail (IC ramps & T-junctions)
    if (isRoadOrRail) {
      let lineDist = 12 / this.zoom;
      for (let i = this.features.length - 1; i >= 0; i--) {
        const f = this.features[i];
        if (f === excludeFeature || f.kind !== 'line' || !UNOPENED_ELIGIBLE_TYPES.has(f.type) || !f.points || f.points.length < 2) {
          continue;
        }
        const pts = flattenCurvePoints(f.points, f.props?.smooth !== false, 14);
        const totalSegs = Math.max(1, pts.length - 1);
        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k];
          const b = pts[k + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy;
          if (len2 === 0) continue;
          const tProj = Math.max(0, Math.min(1, ((wpt.x - a.x) * dx + (wpt.y - a.y) * dy) / len2));
          const px = a.x + tProj * dx;
          const py = a.y + tProj * dy;
          const d = Math.hypot(wpt.x - px, wpt.y - py);
          if (d < lineDist) {
            lineDist = d;
            const tRatio = (k + tProj) / totalSegs;
            const info = getInfoAt(f, tRatio, px, py, null);
            best = {
              x: Math.round(px),
              y: Math.round(py),
              feature: f,
              atStart: null,
              isCrossType: true,
              ...info
            };
          }
        }
      }
    }
    return best;
  }

  finishActiveDraw() {
    if (!this.activeDraw) return;
    if (this.activeDraw.continuingFeature) {
      const added = this.activeDraw.points.slice(1).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
      const f = this.activeDraw.continuingFeature;
      const splitSegment =
        UNOPENED_ELIGIBLE_TYPES.has(f.type) &&
        (!!this.activeDraw.tunnel !== !!f.props?.tunnel || !!this.activeDraw.unopened !== !!f.props?.unopened);
      if (added.length > 0 && !splitSegment) {
        this.pushHistory();
        if (this.activeDraw.atStart) {
          f.points = [...added.reverse(), ...f.points];
        } else {
          f.points = [...f.points, ...added];
        }
        if (!f.props) f.props = {};
        f.props.smooth = this.activeDraw.smooth;
        if (UNOPENED_ELIGIBLE_TYPES.has(f.type)) {
          f.props.unopened = !!this.activeDraw.unopened;
          f.props.tunnel = !!this.activeDraw.tunnel;
        }
        this._autoPlaceRiverBridges(f);
        this._autoPlaceSpanBridges(f);
        this.selectedId = f.id;
        this.selectedIds = [f.id];
        this._checkRoadGradePrompt(f);
        this._checkRailRoadCrossingPrompt(f);
        this._updateDescriptionPanel();
      } else if (added.length > 0 && splitSegment) {
        this.pushHistory();
        const anchor = this.activeDraw.points[0];
        const props = {
          ...this.draftProps,
          smooth: this.activeDraw.smooth,
          unopened: !!this.activeDraw.unopened,
          tunnel: !!this.activeDraw.tunnel
        };
        const feat = {
          id: `f_${Date.now()}_${this.nextId++}`,
          kind: 'line',
          type: this.activeDraw.type,
          points: [{ x: Math.round(anchor.x), y: Math.round(anchor.y) }, ...added],
          props
        };
        this.features.push(feat);
        this._autoPlaceRiverBridges(feat);
        this._autoPlaceSpanBridges(feat);
        this.selectedId = feat.id;
        this.selectedIds = [feat.id];
        this._checkRoadGradePrompt(feat);
        this._checkRailRoadCrossingPrompt(feat);
        this._updateDescriptionPanel();
      }
      this.activeDraw = null;
      this.dom.drawHud.classList.add('hidden');
      this.render();
      return;
    }

    const minPts = this.activeDraw.mode === 'polygon' ? 3 : 2;
    if (this.activeDraw.points.length >= minPts) {
      this.pushHistory();
      const props = { ...this.draftProps, smooth: this.activeDraw.smooth };
      if (UNOPENED_ELIGIBLE_TYPES.has(this.activeDraw.type)) {
        props.unopened = !!this.activeDraw.unopened;
        props.tunnel = !!this.activeDraw.tunnel;
        const sz = this.activeDraw.startSnap ? this.activeDraw.startSnap.zLevel : (Number(props.zLevel) || 0);
        const ez = this.activeDraw.endSnap ? this.activeDraw.endSnap.zLevel : sz;
        props.startZ = sz;
        props.endZ = ez;
        props.zLevel = sz === ez ? sz : Math.max(sz, ez);
        if (this.activeDraw.startSnap?.elev != null) {
          props.startElev = Math.round(this.activeDraw.startSnap.elev);
        }
        if (this.activeDraw.endSnap?.elev != null) {
          props.endElev = Math.round(this.activeDraw.endSnap.elev);
        }
      }
      if (AUTO_BUILDING_ZONE_TYPES.has(this.activeDraw.type)) {
        props.genSeed = Math.floor(Math.random() * 1e9);
      }
      const feat = {
        id: `f_${Date.now()}_${this.nextId++}`,
        kind: this.activeDraw.mode,
        type: this.activeDraw.type,
        points: this.activeDraw.points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
        props
      };
      this.features.push(feat);
      if (AUTO_BUILDING_ZONE_TYPES.has(feat.type)) {
        this._applyZoneGeneration(feat);
      }
      this._autoPlaceRiverBridges(feat);
      this._autoPlaceSpanBridges(feat);
      this.selectedId = feat.id;
      this.selectedIds = [feat.id];
      this._checkRoadGradePrompt(feat);
      this._checkRailRoadCrossingPrompt(feat);
      this._updateDescriptionPanel();
    }
    this.activeDraw = null;
    this.dom.drawHud.classList.add('hidden');
    this.render();
  }

  _applyZoneGeneration(zoneFeature) {
    if (!zoneFeature || !AUTO_BUILDING_ZONE_TYPES.has(zoneFeature.type)) return { roads: [], buildings: [] };
    this.features = this.features.filter((f) => f.props?.zoneId !== zoneFeature.id);
    const { roads, buildings } = generateZoneContent(
      zoneFeature,
      this.terrain,
      this.features,
      () => `f_${Date.now()}_${this.nextId++}`
    );
    this.features.push(...roads, ...buildings);
    return { roads, buildings };
  }

  regenerateZoneBuildings(zoneFeature, { keepSeed = false, pushUndo = true } = {}) {
    if (!zoneFeature || !AUTO_BUILDING_ZONE_TYPES.has(zoneFeature.type)) return;
    if (pushUndo) this.pushHistory();
    if (!zoneFeature.props) zoneFeature.props = {};
    if (!keepSeed || !zoneFeature.props.genSeed) {
      zoneFeature.props.genSeed = Math.floor(Math.random() * 1e9);
    }
    const { roads, buildings } = this._applyZoneGeneration(zoneFeature);
    const statusEl = document.getElementById('zone-gen-status');
    if (statusEl) {
      statusEl.textContent =
        roads.length > 0
          ? t('zoneGenCountWithRoads', { roads: roads.length, count: buildings.length })
          : t('zoneGenCount', { count: buildings.length });
    } else {
      this._updateDescriptionPanel();
    }
    this.render();
  }

  clearZoneBuildings(zoneFeature) {
    if (!zoneFeature) return;
    this.pushHistory();
    this.features = this.features.filter((f) => f.props?.zoneId !== zoneFeature.id);
    this._updateDescriptionPanel();
    this.render();
  }

  _autoPlaceRiverBridges(targetFeature) {
    if (!targetFeature || targetFeature.kind !== 'line' || !targetFeature.points?.length) return [];
    const isWater = WATERWAY_TYPES.has(targetFeature.type);
    const isRoad = UNOPENED_ELIGIBLE_TYPES.has(targetFeature.type) && !targetFeature.props?.tunnel;
    if (!isWater && !isRoad) return [];

    const pairs = [];
    if (isRoad) {
      for (const f of this.features) {
        if (f.kind === 'line' && WATERWAY_TYPES.has(f.type) && f.points?.length >= 2) {
          pairs.push([targetFeature, f]);
        }
      }
    } else {
      for (const f of this.features) {
        if (f.kind === 'line' && UNOPENED_ELIGIBLE_TYPES.has(f.type) && !f.props?.tunnel && f.points?.length >= 2) {
          pairs.push([f, targetFeature]);
        }
      }
    }

    const created = [];
    for (const [road, water] of pairs) {
      const roadPts = flattenCurvePoints(road.points, road.props?.smooth !== false, 16);
      const roadCum = computeCumulativeArcLength(roadPts);
      const waterPts = flattenCurvePoints(water.points, water.props?.smooth !== false, 14);

      for (let i = 0; i < roadPts.length - 1; i++) {
        const a1 = roadPts[i];
        const a2 = roadPts[i + 1];
        for (let j = 0; j < waterPts.length - 1; j++) {
          const b1 = waterPts[j];
          const b2 = waterPts[j + 1];
          const hit = segmentIntersection(a1, a2, b1, b2);
          if (!hit) continue;
          if (this.terrain.sampleElevation(hit.x, hit.y) <= this.terrain.seaLevel) continue;

          const hasNearby =
            this.features.some((b) => b.type === 'sym_bridge' && Math.hypot(b.x - hit.x, b.y - hit.y) < 18) ||
            created.some((b) => Math.hypot(b.x - hit.x, b.y - hit.y) < 18);
          if (hasNearby) continue;

          const roadAngle = Math.atan2(a2.y - a1.y, a2.x - a1.x);
          const waterAngle = Math.atan2(b2.y - b1.y, b2.x - b1.x);
          const sinTheta = Math.max(0.45, Math.abs(Math.sin(roadAngle - waterAngle)));
          const waterW = water.type === 'river' ? (Number(water.props?.width) || 3) + 1.5 : 4;
          const spanLen = Math.max(18, Math.min(80, Math.round(waterW / sinTheta + 10)));
          const sHit = roadCum[i] + hit.t * (roadCum[i + 1] - roadCum[i]);
          const curveSpan = computeCurveBridgeSpan(roadPts, roadCum, sHit - spanLen * 0.5, sHit + spanLen * 0.5);
          const width = ROAD_CROSSING_WIDTHS[road.type] || 8;

          const bridge = {
            id: `f_${Date.now()}_${this.nextId++}`,
            kind: 'point',
            type: 'sym_bridge',
            x: curveSpan.x,
            y: curveSpan.y,
            props: {
              label: '',
              rotation: curveSpan.rotDeg,
              length: curveSpan.length,
              width,
              bend: curveSpan.bend,
              crossingRoadId: road.id,
              crossingWaterId: water.id
            }
          };
          this.features.push(bridge);
          created.push(bridge);
        }
      }
    }
    return created;
  }

  _autoPlaceSpanBridges(roadFeature) {
    if (
      !roadFeature ||
      roadFeature.kind !== 'line' ||
      !UNOPENED_ELIGIBLE_TYPES.has(roadFeature.type) ||
      roadFeature.props?.tunnel ||
      !roadFeature.points?.length
    ) {
      return [];
    }
    const created = [];
    const pts = roadFeature.points;
    const smooth = roadFeature.props?.smooth !== false;
    const stepsPerSeg = smooth && pts.length > 2 ? 16 : 1;
    const dense = flattenCurvePoints(pts, smooth, 16);
    const cum = computeCumulativeArcLength(dense);
    const totalLen = cum[cum.length - 1];
    if (totalLen < 12) return [];

    const sElev = roadFeature.props?.startElev != null ? Number(roadFeature.props.startElev) : null;
    const eElev = roadFeature.props?.endElev != null ? Number(roadFeature.props.endElev) : null;
    const segCount = Math.max(1, pts.length - 1);
    const width = ROAD_DECK_WIDTHS[roadFeature.type] || 8;
    const std = ROAD_GRADE_STANDARDS[roadFeature.type] || { flat: 5, mountain: 8 };
    const mPerPx = 1000 / Math.max(1, this.terrain.pxPerKm);

    for (let i = 0; i < segCount; i++) {
      const kStartSeg = i * stepsPerSeg;
      const kEndSeg = Math.min(dense.length - 1, (i + 1) * stepsPerSeg);
      const segS0 = cum[kStartSeg];
      const segLen = Math.max(1, cum[kEndSeg] - segS0);

      const e1 =
        sElev != null && eElev != null
          ? sElev + (eElev - sElev) * (i / segCount)
          : i === 0 && sElev != null
          ? sElev
          : this.terrain.sampleElevation(dense[kStartSeg].x, dense[kStartSeg].y);
      const e2 =
        sElev != null && eElev != null
          ? sElev + (eElev - sElev) * ((i + 1) / segCount)
          : i === segCount - 1 && eElev != null
          ? eElev
          : this.terrain.sampleElevation(dense[kEndSeg].x, dense[kEndSeg].y);

      const deckGrade = (Math.abs(e2 - e1) / (segLen * mPerPx)) * 100;
      const maxAllow = (Math.max(e1, e2) - this.terrain.seaLevel >= 55 ? std.mountain : std.flat) * (this.gradeLimitEnabled ? 1.05 : 1.5);
      if (deckGrade > maxAllow) continue;

      // Sub-sample curve segment evenly so straight (2-pt) and curved segments both detect valley sag cleanly
      const subN = Math.max(12, kEndSeg - kStartSeg);
      let inSag = false;
      let curStartS = segS0;
      let curPeakSag = 0;
      let maxBump = 0;
      const spans = [];

      for (let sIdx = 0; sIdx <= subN; sIdx++) {
        const t = sIdx / subN;
        const sCur = segS0 + segLen * t;
        const pt = sampleDenseAtArcLength(dense, cum, sCur);
        const groundE = this.terrain.sampleElevation(pt.x, pt.y);
        const deckE = e1 + (e2 - e1) * t;
        const sag = deckE - groundE;
        const bump = groundE - deckE;
        if (bump > maxBump) maxBump = bump;

        if (sag >= 6) {
          if (!inSag) {
            inSag = true;
            curStartS = sCur;
            curPeakSag = sag;
          } else if (sag > curPeakSag) {
            curPeakSag = sag;
          }
        } else if (inSag) {
          inSag = false;
          if (curPeakSag >= 12) spans.push([curStartS, sCur]);
        }
      }
      if (inSag && curPeakSag >= 12) spans.push([curStartS, segS0 + segLen]);
      if (maxBump >= 12) continue;

      for (const [sA, sB] of spans) {
        if (sB - sA < 12) continue;
        const t0 = Math.max(0, (sA - 4) / totalLen);
        const t1 = Math.min(1, (sB + 4) / totalLen);
        if (t1 - t0 <= 0.01) continue;
        if (!roadFeature.props) roadFeature.props = {};
        roadFeature.props.bridgeSpans = mergeBridgeSpans(roadFeature.props.bridgeSpans || [], [{ t0, t1 }]);
        created.push({ t0, t1 });
      }
    }
    return created;
  }

  _findBridgeCrossingPair(bridge) {
    if (!bridge || bridge.type !== 'sym_bridge') return null;
    let road = bridge.props?.crossingRoadId
      ? this.features.find((f) => f.id === bridge.props.crossingRoadId && !f.props?.tunnel && f.points?.length >= 2)
      : null;
    let water = bridge.props?.crossingWaterId
      ? this.features.find((f) => f.id === bridge.props.crossingWaterId && WATERWAY_TYPES.has(f.type) && f.points?.length >= 2)
      : null;

    if (!road) {
      let bestD = 22;
      for (const f of this.features) {
        if (f.kind !== 'line' || !UNOPENED_ELIGIBLE_TYPES.has(f.type) || f.props?.tunnel || !f.points?.length) continue;
        const pts = flattenCurvePoints(f.points, f.props?.smooth !== false, 12);
        for (let i = 0; i < pts.length - 1; i++) {
          const d = pointToSegmentDist(bridge.x, bridge.y, pts[i], pts[i + 1]);
          if (d < bestD) {
            bestD = d;
            road = f;
          }
        }
      }
    }
    if (!water) {
      let bestD = Math.max(24, Number(bridge.props?.length) || 22);
      for (const f of this.features) {
        if (f.kind !== 'line' || !WATERWAY_TYPES.has(f.type) || !f.points?.length) continue;
        const pts = flattenCurvePoints(f.points, f.props?.smooth !== false, 12);
        for (let i = 0; i < pts.length - 1; i++) {
          const d = pointToSegmentDist(bridge.x, bridge.y, pts[i], pts[i + 1]);
          if (d < bestD) {
            bestD = d;
            water = f;
          }
        }
      }
    }
    return road && water ? { road, water } : null;
  }

  _isSubRiverTunnel(feature) {
    if (!feature || feature.kind !== 'line' || !feature.props?.tunnel) return false;
    if (feature.props.subRiverCrossing) return true;
    const pts = flattenCurvePoints(feature.points, feature.props?.smooth !== false, 10);
    for (const f of this.features) {
      if (f.kind !== 'line' || !WATERWAY_TYPES.has(f.type) || !f.points?.length) continue;
      const wpts = flattenCurvePoints(f.points, f.props?.smooth !== false, 10);
      for (let i = 0; i < pts.length - 1; i++) {
        for (let j = 0; j < wpts.length - 1; j++) {
          if (segmentIntersection(pts[i], pts[i + 1], wpts[j], wpts[j + 1])) return true;
        }
      }
    }
    return false;
  }

  convertBridgeToSubRiverTunnel(bridge) {
    const pair = this._findBridgeCrossingPair(bridge);
    if (!pair) return;
    const { road, water } = pair;
    const dense = flattenCurvePoints(road.points, road.props?.smooth !== false, 14);
    if (dense.length < 2) return;

    // Measure cumulative arc lengths & find closest point to bridge
    const cum = [0];
    for (let i = 1; i < dense.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
    }
    const totalLen = cum[cum.length - 1];
    let bestArc = totalLen * 0.5;
    let bestDist = Infinity;
    for (let i = 0; i < dense.length - 1; i++) {
      const a = dense[i];
      const b = dense[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const tProj = len2 > 0 ? Math.max(0, Math.min(1, ((bridge.x - a.x) * dx + (bridge.y - a.y) * dy) / len2)) : 0;
      const px = a.x + tProj * dx;
      const py = a.y + tProj * dy;
      const d = Math.hypot(bridge.x - px, bridge.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestArc = cum[i] + tProj * (cum[i + 1] - cum[i]);
      }
    }

    const halfSpan = Math.max(14, (Number(bridge.props?.length) || 22) * 0.5 + 6);
    const sStart = Math.max(0, bestArc - halfSpan);
    const sEnd = Math.min(totalLen, bestArc + halfSpan);
    if (sEnd - sStart < 4) return;

    this.pushHistory();

    const segments = [];
    if (sStart > 6) {
      const pts = simplifyPolylinePts(sliceDenseByArcLength(dense, cum, 0, sStart), 0.9);
      if (pts.length >= 2) {
        segments.push({
          id: `f_${Date.now()}_${this.nextId++}`,
          kind: 'line',
          type: road.type,
          points: pts,
          props: { ...(road.props || {}), tunnel: false }
        });
      }
    }

    const tunPts = simplifyPolylinePts(sliceDenseByArcLength(dense, cum, sStart, sEnd), 0.9);
    const tunnelFeat = {
      id: `f_${Date.now()}_${this.nextId++}`,
      kind: 'line',
      type: road.type,
      points: tunPts,
      props: {
        ...(road.props || {}),
        tunnel: true,
        subRiverCrossing: true,
        crossingWaterId: water.id,
        label: bridge.props?.label || ''
      }
    };
    segments.push(tunnelFeat);

    if (totalLen - sEnd > 6) {
      const pts = simplifyPolylinePts(sliceDenseByArcLength(dense, cum, sEnd, totalLen), 0.9);
      if (pts.length >= 2) {
        segments.push({
          id: `f_${Date.now()}_${this.nextId++}`,
          kind: 'line',
          type: road.type,
          points: pts,
          props: { ...(road.props || {}), tunnel: false }
        });
      }
    }

    const nextFeatures = [];
    for (const f of this.features) {
      if (f.id === bridge.id) continue;
      if (f.id === road.id) {
        nextFeatures.push(...segments);
      } else {
        nextFeatures.push(f);
      }
    }
    this.features = nextFeatures;
    this.selectedId = tunnelFeat.id;
    this.selectedIds = [tunnelFeat.id];
    this._updateDescriptionPanel();
    this.render();
  }

  convertTunnelToBridge(tunnelFeature) {
    if (!tunnelFeature || tunnelFeature.kind !== 'line') return;
    this.pushHistory();
    if (!tunnelFeature.props) tunnelFeature.props = {};
    const savedLabel = tunnelFeature.props.subRiverCrossing ? (tunnelFeature.props.label || '') : '';
    tunnelFeature.props.tunnel = false;
    delete tunnelFeature.props.subRiverCrossing;
    if (savedLabel) tunnelFeature.props.label = '';

    const created = this._autoPlaceRiverBridges(tunnelFeature);
    if (created.length > 0 && savedLabel) {
      created[0].props.label = savedLabel;
    }
    this.selectedId = created[0]?.id || tunnelFeature.id;
    this.selectedIds = [this.selectedId];
    this._updateDescriptionPanel();
    this.render();
  }

  cancelActiveDraw() {
    this.activeDraw = null;
    this.dom.drawHud.classList.add('hidden');
  }

  deleteSelected() {
    const idsToDel = new Set(this.selectedIds.length ? this.selectedIds : this.selectedId ? [this.selectedId] : []);
    if (idsToDel.size === 0) return;
    this.pushHistory();
    this.features = this.features.filter((f) => !idsToDel.has(f.id));
    this.selectedId = null;
    this.selectedIds = [];
    this._updateDescriptionPanel();
    this.render();
  }

  copySelected() {
    const ids = this.selectedIds.length ? this.selectedIds : this.selectedId ? [this.selectedId] : [];
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const chosen = this.features.filter((f) => idSet.has(f.id));
    if (chosen.length === 0) return;
    this.clipboard = chosen.map((f) => JSON.parse(JSON.stringify(f)));
    this.pasteCount = 0;
    this._updateDescriptionPanel();
  }

  pasteClipboard() {
    if (!this.clipboard || this.clipboard.length === 0) return;
    this.cancelActiveDraw();

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const f of this.clipboard) {
      if (f.points && f.points.length) {
        for (const p of f.points) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      } else {
        const hw = (f.w || 26) * 0.5;
        const hh = (f.h || 14) * 0.5;
        minX = Math.min(minX, f.x - hw);
        maxX = Math.max(maxX, f.x + hw);
        minY = Math.min(minY, f.y - hh);
        maxY = Math.max(maxY, f.y + hh);
      }
    }

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const sx = cx * this.zoom + this.panX;
    const sy = cy * this.zoom + this.panY;
    const step = Math.round(Math.max(18, Math.min(48, 28 / this.zoom)));
    this.pasteCount += 1;

    let dx;
    let dy;
    if (sx >= -40 && sx <= this.viewW + 40 && sy >= -40 && sy <= this.viewH + 40) {
      dx = step * this.pasteCount;
      dy = step * this.pasteCount;
    } else {
      const viewCenter = this.screenToWorld(this.viewW * 0.5, this.viewH * 0.5);
      dx = Math.round(viewCenter.x - cx + step * (this.pasteCount - 1));
      dy = Math.round(viewCenter.y - cy + step * (this.pasteCount - 1));
    }

    this.pushHistory();
    const pastedIds = [];
    for (const src of this.clipboard) {
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = `f_${Date.now()}_${this.nextId++}`;
      if (copy.props) {
        delete copy.props.crossingRoadId;
        delete copy.props.crossingWaterId;
      }
      if (copy.points && Array.isArray(copy.points)) {
        copy.points = copy.points.map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
      } else {
        copy.x = Math.round(copy.x + dx);
        copy.y = Math.round(copy.y + dy);
      }
      this.features.push(copy);
      pastedIds.push(copy.id);
    }

    this.selectedIds = pastedIds;
    this.selectedId = pastedIds[pastedIds.length - 1] || null;
    if (this.activeTool !== 'select') {
      this.activeTool = 'select';
      this._syncToolHighlights();
    }
    this._updateDescriptionPanel();
    this.render();
  }

  mergeShortcut() {
    // Case 1: 2+ buildings multi-selected
    if (this.selectedIds.length >= 2) {
      const selectedBuildings = this.selectedIds
        .map((id) => this.features.find((f) => f.id === id))
        .filter((f) => f && f.kind === 'building');
      if (selectedBuildings.length >= 2) {
        this.mergeBuildingList(selectedBuildings);
        return;
      }
    }
    // Case 2: 1 building selected -> merge overlapping/touching cluster
    const sel = this.selectedId ? this.features.find((f) => f.id === this.selectedId) : null;
    if (sel && sel.kind === 'building') {
      const cluster = findOverlappingBuildingCluster(sel, this.features);
      if (cluster.length >= 2) {
        this.mergeBuildingList(cluster);
      }
    }
  }

  mergeBuildingList(buildings) {
    if (!buildings || buildings.length < 2) return;
    const merged = mergeBuildings(buildings);
    if (!merged) return;
    merged.id = `f_${Date.now()}_${this.nextId++}`;
    this.pushHistory();
    const removeIds = new Set(buildings.map((b) => b.id));
    let insertIdx = -1;
    const kept = [];
    for (let i = 0; i < this.features.length; i++) {
      if (removeIds.has(this.features[i].id)) {
        insertIdx = kept.length;
      } else {
        kept.push(this.features[i]);
      }
    }
    if (insertIdx < 0) kept.push(merged);
    else kept.splice(insertIdx, 0, merged);
    this.features = kept;
    this.selectedId = merged.id;
    this.selectedIds = [merged.id];
    this._updateDescriptionPanel();
    this.render();
  }

  _eraseAt(wx, wy) {
    const r = Math.max(18, this.brushRadius * 0.45);
    const before = this.features.length;
    this.features = this.features.filter((f) => !this._featureHitsCircle(f, wx, wy, r));
    if (this.features.length !== before && this.selectedId && !this.features.some((f) => f.id === this.selectedId)) {
      this.selectedId = null;
      this.selectedIds = [];
      this._updateDescriptionPanel();
    }
  }

  _featureHitsCircle(f, cx, cy, r) {
    if (f.kind === 'point' || f.kind === 'label') {
      return Math.hypot(f.x - cx, f.y - cy) <= r + 10;
    }
    if (f.kind === 'building') {
      const half = Math.max(f.w || 26, f.h || 14) * 0.55;
      return Math.hypot(f.x - cx, f.y - cy) <= r + half;
    }
    if (f.points && f.points.length >= 2) {
      for (let i = 0; i < f.points.length - 1; i++) {
        if (pointToSegmentDist(cx, cy, f.points[i], f.points[i + 1]) <= r + 4) return true;
      }
      if (f.kind === 'polygon' && pointInPolygon(cx, cy, f.points)) return true;
    }
    return false;
  }

  _findRailSnap(wpt) {
    const maxDist = 28 / this.zoom;
    let best = null;
    let bestDist = maxDist;

    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind !== 'line' || !f.type || !f.type.startsWith('rail_') || !f.points || f.points.length < 2) continue;
      const pts = flattenCurvePoints(f.points, f.props?.smooth !== false);
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k];
        const b = pts[k + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        if (len2 === 0) continue;
        const t = Math.max(0, Math.min(1, ((wpt.x - a.x) * dx + (wpt.y - a.y) * dy) / len2));
        const px = a.x + t * dx;
        const py = a.y + t * dy;
        const d = Math.hypot(wpt.x - px, wpt.y - py);
        if (d < bestDist) {
          bestDist = d;
          best = {
            x: px,
            y: py,
            angle: Math.atan2(dy, dx),
            color: f.type === 'rail_subway' ? (f.props?.color || '#9333EA') : f.type === 'rail_hsr' ? '#1d4ed8' : '#111827',
            feature: f
          };
        }
      }
    }
    return best;
  }

  _findBridgeRoadSnap(wpt) {
    const maxDist = 24 / this.zoom;
    let best = null;
    let bestDist = maxDist;
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind !== 'line' || !UNOPENED_ELIGIBLE_TYPES.has(f.type) || !f.points || f.points.length < 2) continue;
      const pts = flattenCurvePoints(f.points, f.props?.smooth !== false, 16);
      const cum = computeCumulativeArcLength(pts);
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k];
        const b = pts[k + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        if (len2 === 0) continue;
        const tProj = Math.max(0, Math.min(1, ((wpt.x - a.x) * dx + (wpt.y - a.y) * dy) / len2));
        const px = a.x + tProj * dx;
        const py = a.y + tProj * dy;
        const d = Math.hypot(wpt.x - px, wpt.y - py);
        if (d < bestDist) {
          bestDist = d;
          const sHit = cum[k] + tProj * (cum[k + 1] - cum[k]);
          const spanLen = Math.max(22, Number(this.draftProps?.length) || 28);
          const sp = computeCurveBridgeSpan(pts, cum, sHit - spanLen * 0.5, sHit + spanLen * 0.5);
          best = {
            ...sp,
            sHit,
            width: ROAD_DECK_WIDTHS[f.type] || 10,
            color: '#0284c7',
            feature: f
          };
        }
      }
    }
    return best;
  }

  _hitRoadBadgeOrLabelHandles(f, wx, wy, includeRotHandle = true) {
    if (!f || f.kind !== 'line') return null;
    const tol = 5 / this.zoom;
    if (includeRotHandle && f.props?.label) {
      const rh = getRoadLabelRotateHandle(f, this.zoom);
      if (Math.hypot(rh.x - wx, rh.y - wy) <= 10 / this.zoom) {
        const lp = getRoadLabelPose(f);
        return { type: 'rotate-road-label', feature: f, cx: lp.x, cy: lp.y };
      }
    }
    if (f.props?.routeNo && UNOPENED_ELIGIBLE_TYPES.has(f.type)) {
      const sp = getRoadShieldPose(f);
      if (Math.abs(wx - sp.x) <= sp.w * 0.5 + tol && Math.abs(wy - sp.y) <= sp.h * 0.5 + tol) {
        return { type: 'move-road-shield', feature: f, offX: sp.x - wx, offY: sp.y - wy };
      }
    }
    if (f.props?.label) {
      const lp = getRoadLabelPose(f);
      const rad = (lp.rot * Math.PI) / 180;
      const dx = wx - lp.x;
      const dy = wy - lp.y;
      const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
      const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= lp.hw + tol && Math.abs(ly) <= lp.hh + tol) {
        return { type: 'move-road-label', feature: f, offX: lp.x - wx, offY: lp.y - wy };
      }
    }
    return null;
  }

  _hitTestFeature(wx, wy) {
    const tol = 12 / this.zoom;
    // Check top-most first: labels -> points -> buildings -> lines (highest zLevel first) -> polygons
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind === 'label' || f.kind === 'point') {
        if (f.type === 'sym_bridge') {
          const { hl, hw } = getBridgeHalfSize(f);
          const bend = Number(f.props?.bend) || 0;
          const dx = wx - f.x;
          const dy = wy - f.y;
          const rad = ((Number(f.props?.rotation) || 0) * Math.PI) / 180;
          const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
          const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
          const minY = -Math.max(10, hw + tol) + Math.min(0, bend);
          const maxY = Math.max(10, hw + tol) + Math.max(0, bend);
          if (Math.abs(lx) <= Math.max(12, hl + tol) && ly >= minY && ly <= maxY) return f;
        } else if (Math.hypot(f.x - wx, f.y - wy) <= tol + 10) {
          return f;
        }
      }
    }
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind === 'building' && isPointInBuilding(wx, wy, f, tol)) {
        return f;
      }
    }
    let bestLine = null;
    let bestLineRank = -Infinity;
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind === 'line' && f.points) {
        const pts = flattenCurvePoints(f.points, f.props?.smooth !== false);
        let hits = false;
        for (let k = 0; k < pts.length - 1; k++) {
          if (pointToSegmentDist(wx, wy, pts[k], pts[k + 1]) <= tol + 4) {
            hits = true;
            break;
          }
        }
        if (hits) {
          const maxZ = Math.max(Number(f.props?.startZ ?? f.props?.zLevel) || 0, Number(f.props?.endZ ?? f.props?.zLevel) || 0);
          const rank = f.props?.tunnel ? -1000 : maxZ;
          if (rank > bestLineRank) {
            bestLineRank = rank;
            bestLine = f;
          }
        }
      }
    }
    if (bestLine) return bestLine;
    for (let i = this.features.length - 1; i >= 0; i--) {
      const f = this.features[i];
      if (f.kind === 'polygon' && f.points && pointInPolygon(wx, wy, f.points)) return f;
    }
    return null;
  }

  _updateTelemetry(wpt) {
    const worldW = this.terrain.worldW;
    const worldH = this.terrain.worldH;
    const cx = Math.max(0, Math.min(worldW, wpt.x));
    const cy = Math.max(0, Math.min(worldH, wpt.y));
    const xKm = (cx / this.terrain.pxPerKm).toFixed(2);
    const yKm = (cy / this.terrain.pxPerKm).toFixed(2);
    const elev = Math.round(this.terrain.sampleElevation(cx, cy));
    const relSea = elev - this.terrain.seaLevel;
    this.dom.cursorTelemetry.textContent = t('telemetry', {
      x: xKm,
      y: yKm,
      elev,
      water: relSea <= 0 ? t('telemetryWater') : ''
    });
  }

  // === MAP SIZE (KM) & .VRMAP SAVE / LOAD / PNG EXPORT ===
  applyMapSize(widthKm, heightKm, preserve = true) {
    this.pushHistory();
    this.cancelActiveDraw();
    this.selectedId = null;
    this.selectedIds = [];
    const oldW = this.terrain.worldW;
    const oldH = this.terrain.worldH;

    this.terrain.resizeDimensions(widthKm, heightKm, preserve);

    if (preserve) {
      const sx = this.terrain.worldW / oldW;
      const sy = this.terrain.worldH / oldH;
      for (const f of this.features) {
        if (f.points) {
          f.points = f.points.map((p) => ({ x: p.x * sx, y: p.y * sy }));
        } else {
          f.x *= sx;
          f.y *= sy;
          if (f.kind === 'building') {
            f.w = Math.max(8, Math.round((f.w || 26) * sx));
            f.h = Math.max(8, Math.round((f.h || 14) * sy));
          }
        }
      }
    } else {
      this.features = [];
    }

    this._updateTerrainReadout();
    this._updateMapSizeUI();
    this._updateDescriptionPanel();
    this.fitToViewport();
    this.render();
  }

  saveVrmapFile() {
    const data = {
      format: 'vrmap',
      version: 2,
      app: 'VirtualMapStudio',
      savedAt: new Date().toISOString(),
      widthKm: this.terrain.widthKm,
      heightKm: this.terrain.heightKm,
      seaLevel: this.terrain.seaLevel,
      seaLevelStep: this.seaLevelStep,
      biome: this.terrain.biome,
      contourInterval: this.terrain.contourInterval,
      gridCols: this.terrain.gridCols,
      gridRows: this.terrain.gridRows,
      heights: Array.from(this.terrain.heights),
      layers: { ...this.layers },
      hiddenZoneColors: { ...this.hiddenZoneColors },
      features: this.features
    };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/x-vrmap+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `virtual-map-${this.terrain.widthKm}x${this.terrain.heightKm}km-${Date.now()}.vrmap`;
    a.click();
    URL.revokeObjectURL(url);
  }

  loadVrmapFromInput(e) {
    const file = e.target.files?.[0];
    if (file) this.readVrmapFile(file);
    e.target.value = '';
  }

  readVrmapFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      this.loadVrmapText(String(reader.result));
    };
    reader.readAsText(file);
  }

  loadVrmapText(rawText) {
    try {
      const data = JSON.parse(rawText);
      if (data && (data.type === 'FeatureCollection' || data.type === 'Feature') && !data.heights) {
        const imported = parseVectorText('imported.geojson', rawText);
        this.pendingImport = imported;
        this._populateImportModal(imported, 'imported.geojson');
        document.getElementById('import-modal').classList.remove('hidden');
        return;
      }
      if (!data || (!Array.isArray(data.features) && !Array.isArray(data.heights))) {
        throw new Error('Invalid vrmap payload');
      }
      this.pushHistory();
      this.cancelActiveDraw();
      this.selectedId = null;
      this.selectedIds = [];

      const wKm = Number(data.widthKm) || 12;
      const hKm = Number(data.heightKm) || 9;
      this.terrain.resizeDimensions(wKm, hKm, false);

      if (Array.isArray(data.heights) && data.heights.length === this.terrain.heights.length) {
        this.terrain.restoreState({
          widthKm: wKm,
          heightKm: hKm,
          heights: new Float32Array(data.heights),
          seaLevel: Number(data.seaLevel) || 0,
          contourInterval: Number(data.contourInterval) || 10,
          biome: data.biome || 'temperate'
        });
      } else {
        this.terrain.seaLevel = Number(data.seaLevel) || 0;
        this.terrain.contourInterval = Number(data.contourInterval) || 10;
        this.terrain.biome = data.biome || 'temperate';
        this.terrain.dirty = true;
      }

      const biomeEl = document.getElementById('select-terrain-biome');
      if (biomeEl) biomeEl.value = this.terrain.biome || 'temperate';

      this.features = Array.isArray(data.features) ? data.features : [];
      if (data.layers && typeof data.layers === 'object') {
        Object.assign(this.layers, data.layers);
        for (const key of Object.keys(this.layers)) {
          const el = document.getElementById(`layer-${key}`);
          if (el) el.checked = !!this.layers[key];
        }
      }
      if (data.hiddenZoneColors && typeof data.hiddenZoneColors === 'object') {
        Object.assign(this.hiddenZoneColors, data.hiddenZoneColors);
      }

      if (Number(data.seaLevelStep) > 0) {
        this.seaLevelStep = Number(data.seaLevelStep);
        const seaStepEl = document.getElementById('select-sea-step');
        if (seaStepEl) seaStepEl.value = String(this.seaLevelStep);
      }
      document.getElementById('select-contour-interval').value = String(this.terrain.contourInterval);
      this._updateTerrainReadout();
      this._updateMapSizeUI();
      this._updateDescriptionPanel();
      this.fitToViewport();
      this.render();
    } catch (err) {
      alert(t('vrmapError'));
    }
  }

  async handleExternalMapFile(file) {
    const fileNameEl = document.getElementById('import-file-name');
    const applyBtn = document.getElementById('btn-apply-import');
    fileNameEl.textContent = file.name;
    applyBtn.disabled = true;

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const kind = detectExternalFileKind(file.name, bytes);

      let result;
      if (kind === 'heightmap_png') {
        result = await decodePngHeightmap(bytes);
      } else if (kind === 'openttd') {
        result = await parseOpenTtdSave(bytes);
      } else if (kind === 'asc') {
        const text = new TextDecoder('utf-8').decode(bytes);
        result = parseAsciiDem(text);
      } else if (kind === 'geojson' || kind === 'kml' || kind === 'gpx') {
        const text = new TextDecoder('utf-8').decode(bytes);
        result = parseVectorText(file.name, text);
      } else {
        throw new Error('UNSUPPORTED');
      }

      this.pendingImport = result;
      this._populateImportModal(result, file.name);
    } catch (err) {
      this.pendingImport = null;
      document.getElementById('import-detected-box').classList.add('hidden');
      if (err?.message === 'OPENTTD_UNSUPPORTED_COMP') {
        alert(t('importOttdCompError'));
      } else {
        alert(t('importError'));
      }
    }
  }

  _populateImportModal(result, fileName) {
    document.getElementById('import-file-name').textContent = fileName;
    document.getElementById('import-detected-label').textContent = result.label;
    document.getElementById('imp-width-km').value = String(result.suggestedWidthKm || 12);
    document.getElementById('imp-height-km').value = String(result.suggestedHeightKm || 9);

    const terrainOpts = document.getElementById('imp-terrain-opts');
    if (result.kind === 'heightmap' || result.kind === 'dem' || result.kind === 'openttd') {
      terrainOpts.classList.remove('hidden');
      document.getElementById('imp-sea-level').value = String(result.suggestedSeaLevel ?? 0);
      document.getElementById('imp-max-elev').value = String(result.suggestedMaxElev ?? 420);
      document.getElementById('imp-max-elev').parentElement.style.display = result.kind === 'heightmap' ? '' : 'none';
    } else {
      terrainOpts.classList.add('hidden');
    }

    document.getElementById('import-detected-box').classList.remove('hidden');
    document.getElementById('btn-apply-import').disabled = false;
  }

  applyPendingImport() {
    const data = this.pendingImport;
    if (!data) return;

    const wKm = Math.max(0.5, Math.min(500, Number(document.getElementById('imp-width-km').value) || 12));
    const hKm = Math.max(0.5, Math.min(500, Number(document.getElementById('imp-height-km').value) || 9));
    const seaLevel = Number(document.getElementById('imp-sea-level').value) || 0;
    const maxElev = Math.max(20, Number(document.getElementById('imp-max-elev').value) || 420);
    const mergeExisting = document.getElementById('imp-merge-existing').checked;

    this.pushHistory();
    this.cancelActiveDraw();
    this.selectedId = null;
    this.selectedIds = [];

    if (!mergeExisting) {
      this.features = [];
      this.terrain.resizeDimensions(wKm, hKm, false);
    } else if (wKm !== this.terrain.widthKm || hKm !== this.terrain.heightKm) {
      const oldW = this.terrain.worldW;
      const oldH = this.terrain.worldH;
      this.terrain.resizeDimensions(wKm, hKm, true);
      const sx = this.terrain.worldW / oldW;
      const sy = this.terrain.worldH / oldH;
      for (const f of this.features) {
        if (f.points) f.points = f.points.map((p) => ({ x: p.x * sx, y: p.y * sy }));
        else {
          f.x *= sx;
          f.y *= sy;
        }
      }
    }

    if (data.kind === 'heightmap') {
      this.terrain.importElevationGrid(data.cols, data.rows, data.normGrid, 0, maxElev, true);
      this.terrain.seaLevel = seaLevel;
    } else if (data.kind === 'dem') {
      this.terrain.importElevationGrid(data.cols, data.rows, data.elevGrid, data.minElev, data.maxElev, false);
      this.terrain.seaLevel = seaLevel;
    } else if (data.kind === 'openttd') {
      this.terrain.importElevationGrid(data.cols, data.rows, data.elevGrid, -12, 400, false);
      this.terrain.seaLevel = seaLevel;
    }

    if (Array.isArray(data.features) && data.features.length > 0) {
      const basePxPerKm = 2400 / Math.max(data.suggestedWidthKm, data.suggestedHeightKm);
      const baseW = Math.max(200, Math.round(data.suggestedWidthKm * basePxPerKm));
      const baseH = Math.max(200, Math.round(data.suggestedHeightKm * basePxPerKm));
      const sx = this.terrain.worldW / baseW;
      const sy = this.terrain.worldH / baseH;

      for (const raw of data.features) {
        const f = JSON.parse(JSON.stringify(raw));
        if (f.points) {
          f.points = f.points.map((p) => ({ x: Math.round(p.x * sx * 10) / 10, y: Math.round(p.y * sy * 10) / 10 }));
        } else {
          f.x = Math.round(f.x * sx);
          f.y = Math.round(f.y * sy);
          if (f.w) f.w = Math.max(6, Math.round(f.w * sx));
          if (f.h) f.h = Math.max(6, Math.round(f.h * sy));
        }
        this.features.push(f);
      }
    }

    this._updateTerrainReadout();
    this._updateMapSizeUI();
    this._updateDescriptionPanel();
    this.fitToViewport();
    this.render();
  }

  exportHeightmapPNG() {
    const size = 1081; // Cities: Skylines 1 standard 1081x1081 heightmap
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    let minH = Infinity;
    let maxH = -Infinity;
    for (let i = 0; i < this.terrain.heights.length; i++) {
      if (this.terrain.heights[i] < minH) minH = this.terrain.heights[i];
      if (this.terrain.heights[i] > maxH) maxH = this.terrain.heights[i];
    }
    const sea = this.terrain.seaLevel;
    const low = Math.min(minH, sea - 30);
    const high = Math.max(maxH, sea + 200);
    const span = Math.max(1, high - low);

    for (let py = 0; py < size; py++) {
      const wy = (py / (size - 1)) * this.terrain.worldH;
      for (let px = 0; px < size; px++) {
        const wx = (px / (size - 1)) * this.terrain.worldW;
        const elev = this.terrain.sampleElevation(wx, wy);
        const v = Math.max(0, Math.min(255, Math.round(((elev - low) / span) * 255)));
        const idx = (py * size + px) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const link = document.createElement('a');
    link.download = `heightmap-${this.terrain.widthKm}x${this.terrain.heightKm}km-1081x1081.png`;
    link.href = c.toDataURL('image/png');
    link.click();
  }

  exportPNG() {
    const worldW = this.terrain.worldW;
    const worldH = this.terrain.worldH;
    const exp = document.createElement('canvas');
    exp.width = worldW;
    exp.height = worldH;
    const ctx = exp.getContext('2d');

    renderMapScene(
      ctx,
      {
        terrain: this.terrain,
        features: this.features,
        layers: this.layers,
        hiddenZoneColors: this.hiddenZoneColors,
        selectedId: null,
        selectedIds: [],
        activeDraw: null,
        hoverWorld: null,
        brushCursor: null,
        activeTool: 'select'
      },
      {
        width: worldW,
        height: worldH,
        panX: 0,
        panY: 0,
        zoom: 1,
        isExport: true
      }
    );

    // Draw authentic Scale Bar (축척) in bottom-right corner of exported PNG
    const info = computeScaleBarInfo(this.terrain.pxPerKm, 1.0);
    const padX = 28;
    const padY = 24;
    const boxW = Math.max(150, info.barPx + 36);
    const boxH = 56;
    const bx = worldW - boxW - padX;
    const by = worldH - boxH - padY;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.93)';
    ctx.strokeStyle = '#607391';
    ctx.lineWidth = 1.5;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#1f2c42';
    ctx.textAlign = 'left';
    ctx.fillText(`▲ N  (${this.terrain.widthKm}×${this.terrain.heightKm}km)`, bx + 14, by + 18);
    ctx.textAlign = 'right';
    ctx.fillText(info.ratioText, bx + boxW - 14, by + 18);

    const sx = bx + 18;
    const sy = by + 26;
    const segW = info.barPx / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3d6cb9' : '#ffffff';
      ctx.fillRect(sx + i * segW, sy, segW, 9);
    }
    ctx.strokeStyle = '#284c87';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx, sy, info.barPx, 9);

    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#1d293d';
    ctx.textAlign = 'left';
    ctx.fillText('0', sx, sy + 22);
    ctx.textAlign = 'center';
    ctx.fillText(info.halfLabel, sx + info.barPx / 2, sy + 22);
    ctx.textAlign = 'right';
    ctx.fillText(info.fullLabel, sx + info.barPx, sy + 22);
    ctx.restore();

    const link = document.createElement('a');
    link.download = `virtual-map-${this.terrain.widthKm}x${this.terrain.heightKm}km-${Date.now()}.png`;
    link.href = exp.toDataURL('image/png');
    link.click();
  }

  render() {
    let gradeCheck = null;
    if (
      this.activeDraw &&
      this.activeDraw.mode === 'line' &&
      this.hoverWorld &&
      this.activeDraw.points?.length >= 1 &&
      UNOPENED_ELIGIBLE_TYPES.has(this.activeDraw.type)
    ) {
      const last = this.activeDraw.points[this.activeDraw.points.length - 1];
      const hoverTarget = this.hoverEndpointSnap || this.hoverWorld;
      const startElev =
        this.activeDraw.points.length === 1 ? (this.activeDraw.startSnap?.elev ?? null) : null;
      gradeCheck = evaluateRoadSegmentGrade(this.terrain, this.activeDraw.type, last, hoverTarget, {
        gradeLimitEnabled: this.gradeLimitEnabled,
        isTunnel: !!this.activeDraw.tunnel,
        startElev,
        endElev: this.hoverEndpointSnap?.elev ?? null
      });
    }

    const ctx = this.dom.canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    renderMapScene(
      ctx,
      {
        terrain: this.terrain,
        features: this.features,
        layers: this.layers,
        hiddenZoneColors: this.hiddenZoneColors,
        selectedId: this.selectedId,
        selectedIds: this.selectedIds,
        activeDraw: this.activeDraw,
        hoverWorld: this.hoverWorld,
        hoverSnap: this.hoverSnap,
        hoverEndpointSnap: this.hoverEndpointSnap,
        brushCursor: this.brushCursor,
        terrainLineStart: this.terrainLineStart,
        gradeCheck,
        gradeLimitEnabled: this.gradeLimitEnabled,
        activeTool: this.activeTool
      },
      {
        width: this.viewW,
        height: this.viewH,
        panX: this.panX,
        panY: this.panY,
        zoom: this.zoom,
        isExport: false
      }
    );
    ctx.restore();
  }
}

const WATERWAY_TYPES = new Set(['river', 'canal']);
const ROAD_CROSSING_WIDTHS = {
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

function segmentIntersection(a1, a2, b1, b2) {
  const rx = a2.x - a1.x;
  const ry = a2.y - a1.y;
  const sx = b2.x - b1.x;
  const sy = b2.y - b1.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = b1.x - a1.x;
  const qpy = b1.y - a1.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: a1.x + t * rx, y: a1.y + t * ry, t, u };
  }
  return null;
}

function computeCumulativeArcLength(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  return cum;
}

function sampleDenseAtArcLength(dense, cum, target) {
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
  return { x: dense[dense.length - 1].x, y: dense[dense.length - 1].y };
}

function computeCurveBridgeSpan(dense, cum, sA, sB) {
  const totalLen = cum[cum.length - 1] || 0;
  const sa = Math.max(0, Math.min(totalLen, sA));
  const sb = Math.max(0, Math.min(totalLen, sB));
  const pA = sampleDenseAtArcLength(dense, cum, sa);
  const pB = sampleDenseAtArcLength(dense, cum, sb);
  const pMid = sampleDenseAtArcLength(dense, cum, (sa + sb) * 0.5);
  const mx = (pA.x + pB.x) * 0.5;
  const my = (pA.y + pB.y) * 0.5;
  const cdx = pB.x - pA.x;
  const cdy = pB.y - pA.y;
  const chordLen = Math.max(8, Math.hypot(cdx, cdy));
  let rotDeg = Number(((Math.atan2(cdy, cdx) * 180) / Math.PI).toFixed(2));
  if (rotDeg > 180) rotDeg -= 360;
  if (rotDeg < -180) rotDeg += 360;
  const nx = -cdy / chordLen;
  const ny = cdx / chordLen;
  const bend = Number(((pMid.x - mx) * nx + (pMid.y - my) * ny).toFixed(1));
  return {
    x: Number(mx.toFixed(1)),
    y: Number(my.toFixed(1)),
    length: Math.max(18, Math.min(180, Math.round(chordLen))),
    rotDeg,
    bend
  };
}

function sliceDenseByArcLength(dense, cum, sStart, sEnd) {
  const out = [];
  const sampleAt = (target) => {
    for (let i = 0; i < cum.length - 1; i++) {
      if (target <= cum[i + 1] || i === cum.length - 2) {
        const span = cum[i + 1] - cum[i];
        const t = span > 1e-6 ? Math.max(0, Math.min(1, (target - cum[i]) / span)) : 0;
        return {
          x: Math.round(dense[i].x + (dense[i + 1].x - dense[i].x) * t),
          y: Math.round(dense[i].y + (dense[i + 1].y - dense[i].y) * t)
        };
      }
    }
    return { x: Math.round(dense[dense.length - 1].x), y: Math.round(dense[dense.length - 1].y) };
  };

  out.push(sampleAt(sStart));
  for (let i = 1; i < dense.length - 1; i++) {
    if (cum[i] > sStart + 1 && cum[i] < sEnd - 1) {
      out.push({ x: Math.round(dense[i].x), y: Math.round(dense[i].y) });
    }
  }
  out.push(sampleAt(sEnd));
  return out;
}

function simplifyPolylinePts(pts, tol = 0.9) {
  if (pts.length <= 2) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDist(pts[i].x, pts[i].y, a, b);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > tol) {
    const left = simplifyPolylinePts(pts.slice(0, idx + 1), tol);
    const right = simplifyPolylinePts(pts.slice(idx), tol);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function pointToSegmentDist(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

window.addEventListener('DOMContentLoaded', () => {
  window.__mapApp = new VirtualMapApp();
});

window.__openVrmapFromDesktop = (rawText) => {
  if (window.__mapApp) {
    window.__mapApp.loadVrmapText(rawText);
  }
};
