/**
 * Heightfield Terrain, Sea-Level Coastline & Marching Squares Contour Engine
 * Supports configurable map dimensions in km while keeping crisp contour & coastline resolution.
 */

export const BASE_MAX_WORLD = 2400;
export const GRID_CELL = 10;

export const TERRAIN_BIOME_STYLES = {
  temperate: {
    paperFill: '#fcfcf7',
    contourStroke: '#8db88b',
    indexContourStroke: '#5a8e58',
    coastStroke: '#2d6fa6',
    waterShallow: [192, 229, 248],
    waterDeep: [168, 211, 240]
  },
  mountain: {
    paperFill: '#f6f8f4',
    contourStroke: '#73a172',
    indexContourStroke: '#3f6e42',
    coastStroke: '#286399',
    waterShallow: [184, 221, 245],
    waterDeep: [152, 198, 234]
  },
  desert: {
    paperFill: '#fbf5e4',
    contourStroke: '#c9a268',
    indexContourStroke: '#966b32',
    coastStroke: '#2b7b94',
    waterShallow: [176, 224, 236],
    waterDeep: [142, 200, 222]
  },
  tropical: {
    paperFill: '#f3faee',
    contourStroke: '#64af6c',
    indexContourStroke: '#31803f',
    coastStroke: '#1a88a8',
    waterShallow: [166, 232, 246],
    waterDeep: [122, 204, 232]
  },
  coastal: {
    paperFill: '#fcfcf7',
    contourStroke: '#83b490',
    indexContourStroke: '#4c855f',
    coastStroke: '#246ca8',
    waterShallow: [186, 228, 248],
    waterDeep: [148, 202, 238]
  }
};

export class TerrainEngine {
  constructor(widthKm = 12, heightKm = 9) {
    this.seaLevel = 0;
    this.contourInterval = 10;
    this.baseElevation = 5; // Default flat land above sea level (blank map "백지도")
    this.biome = 'temperate';

    this.coastlines = [];
    this.contours = [];
    this.waterCanvas = document.createElement('canvas');
    this.seaMaskCanvas = document.createElement('canvas');
    this.dirty = true;

    this._initGrid(widthKm, heightKm);
    this.clearFlat(5);
  }

  _initGrid(widthKm, heightKm) {
    const wKm = Math.max(0.5, Math.min(500, Number(widthKm) || 12));
    const hKm = Math.max(0.5, Math.min(500, Number(heightKm) || 9));
    this.widthKm = wKm;
    this.heightKm = hKm;
    this.pxPerKm = BASE_MAX_WORLD / Math.max(wKm, hKm);
    this.worldW = Math.max(200, Math.round(wKm * this.pxPerKm));
    this.worldH = Math.max(200, Math.round(hKm * this.pxPerKm));
    this.gridCell = GRID_CELL;
    this.gridCols = Math.floor(this.worldW / this.gridCell) + 1;
    this.gridRows = Math.floor(this.worldH / this.gridCell) + 1;
    this.heights = new Float32Array(this.gridCols * this.gridRows);

    this.waterCanvas.width = Math.max(80, Math.round(this.worldW / 5));
    this.waterCanvas.height = Math.max(80, Math.round(this.worldH / 5));
    this.seaMaskCanvas.width = Math.max(160, Math.min(1000, Math.round(this.worldW / 2)));
    this.seaMaskCanvas.height = Math.max(120, Math.min(1000, Math.round(this.worldH / 2)));
  }

  /**
   * Resize map dimensions in km, optionally preserving existing terrain relief proportionally.
   */
  resizeDimensions(newWidthKm, newHeightKm, preserveTerrain = true) {
    const oldCols = this.gridCols;
    const oldRows = this.gridRows;
    const oldHeights = this.heights;

    this._initGrid(newWidthKm, newHeightKm);

    if (preserveTerrain && oldHeights && oldHeights.length > 0) {
      for (let r = 0; r < this.gridRows; r++) {
        const sy = (r / Math.max(1, this.gridRows - 1)) * (oldRows - 1);
        const iy = Math.min(oldRows - 2, Math.floor(sy));
        const fy = sy - iy;
        for (let c = 0; c < this.gridCols; c++) {
          const sx = (c / Math.max(1, this.gridCols - 1)) * (oldCols - 1);
          const ix = Math.min(oldCols - 2, Math.floor(sx));
          const fx = sx - ix;
          const i00 = iy * oldCols + ix;
          const h0 = oldHeights[i00] * (1 - fx) + oldHeights[i00 + 1] * fx;
          const h1 = oldHeights[i00 + oldCols] * (1 - fx) + oldHeights[i00 + oldCols + 1] * fx;
          this.heights[r * this.gridCols + c] = h0 * (1 - fy) + h1 * fy;
        }
      }
    } else {
      this.heights.fill(this.baseElevation);
      this.seaLevel = 0;
    }

    this.dirty = true;
  }

  clearFlat(elev = 5) {
    this.baseElevation = elev;
    this.biome = 'temperate';
    this.heights.fill(elev);
    this.seaLevel = 0;
    this.dirty = true;
  }

  getBiomeStyle() {
    return TERRAIN_BIOME_STYLES[this.biome] || TERRAIN_BIOME_STYLES.temperate;
  }

  cloneState() {
    return {
      widthKm: this.widthKm,
      heightKm: this.heightKm,
      heights: new Float32Array(this.heights),
      seaLevel: this.seaLevel,
      contourInterval: this.contourInterval,
      biome: this.biome
    };
  }

  restoreState(state) {
    if (!state) return;
    if (state.widthKm && state.heightKm && (state.widthKm !== this.widthKm || state.heightKm !== this.heightKm)) {
      this._initGrid(state.widthKm, state.heightKm);
    }
    if (state.heights && state.heights.length === this.heights.length) {
      this.heights.set(state.heights);
    }
    this.seaLevel = Number(state.seaLevel) || 0;
    this.contourInterval = Number(state.contourInterval) || 10;
    this.biome = TERRAIN_BIOME_STYLES[state.biome] ? state.biome : 'temperate';
    this.dirty = true;
  }

  /**
   * Resample an imported heightmap/DEM grid onto the terrain heightfield.
   */
  importElevationGrid(srcCols, srcRows, srcGrid, minElev = 0, maxElev = 400, isNormalized = false) {
    const span = maxElev - minElev;
    for (let r = 0; r < this.gridRows; r++) {
      const sy = (r / Math.max(1, this.gridRows - 1)) * (srcRows - 1);
      const iy = Math.min(srcRows - 2, Math.floor(sy));
      const fy = sy - iy;
      for (let c = 0; c < this.gridCols; c++) {
        const sx = (c / Math.max(1, this.gridCols - 1)) * (srcCols - 1);
        const ix = Math.min(srcCols - 2, Math.floor(sx));
        const fx = sx - ix;
        const i00 = iy * srcCols + ix;
        const h0 = srcGrid[i00] * (1 - fx) + srcGrid[i00 + 1] * fx;
        const h1 = srcGrid[i00 + srcCols] * (1 - fx) + srcGrid[i00 + srcCols + 1] * fx;
        const val = h0 * (1 - fy) + h1 * fy;
        this.heights[r * this.gridCols + c] = isNormalized ? minElev + val * span : val;
      }
    }
    this.dirty = true;
  }

  sampleElevation(wx, wy) {
    const gx = Math.max(0, Math.min(this.gridCols - 1.001, wx / this.gridCell));
    const gy = Math.max(0, Math.min(this.gridRows - 1.001, wy / this.gridCell));
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const i00 = iy * this.gridCols + ix;
    const i10 = i00 + 1;
    const i01 = i00 + this.gridCols;
    const i11 = i01 + 1;

    const h0 = this.heights[i00] * (1 - fx) + this.heights[i10] * fx;
    const h1 = this.heights[i01] * (1 - fx) + this.heights[i11] * fx;
    return h0 * (1 - fy) + h1 * fy;
  }

  /**
   * Sculpt elevation smoothly around (wx, wy) in circle or rotated ellipse shape
   */
  applyBrush(wx, wy, radius, delta, options = {}) {
    const shape = options.shape || 'circle';
    const aspect = Math.max(1.2, Math.min(4.5, Number(options.aspect) || 2.4));
    const rad = ((Number(options.angle) || 0) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    const rx = shape === 'ellipse' ? radius * 1.35 : radius;
    const ry = shape === 'ellipse' ? (radius * 1.35) / aspect : radius;
    const boundR = Math.max(rx, ry);

    const minCol = Math.max(0, Math.floor((wx - boundR) / this.gridCell));
    const maxCol = Math.min(this.gridCols - 1, Math.ceil((wx + boundR) / this.gridCell));
    const minRow = Math.max(0, Math.floor((wy - boundR) / this.gridCell));
    const maxRow = Math.min(this.gridRows - 1, Math.ceil((wy + boundR) / this.gridCell));

    for (let r = minRow; r <= maxRow; r++) {
      const py = r * this.gridCell;
      const dy = py - wy;
      for (let c = minCol; c <= maxCol; c++) {
        const px = c * this.gridCell;
        const dx = px - wx;
        let t;
        if (shape === 'ellipse') {
          const lx = dx * cosA + dy * sinA;
          const ly = -dx * sinA + dy * cosA;
          t = Math.hypot(lx / rx, ly / ry);
        } else {
          t = Math.hypot(dx, dy) / radius;
        }
        if (t >= 1) continue;
        const weight = 0.5 * (1 + Math.cos(Math.PI * t));
        const idx = r * this.gridCols + c;
        this.heights[idx] = Math.max(-200, Math.min(1200, this.heights[idx] + delta * weight));
      }
    }
    this.dirty = true;
  }

  /**
   * Sculpt a straight linear ridge or valley along segment (x1, y1) -> (x2, y2)
   */
  applyLineBrush(x1, y1, x2, y2, radius, delta) {
    const minCol = Math.max(0, Math.floor((Math.min(x1, x2) - radius) / this.gridCell));
    const maxCol = Math.min(this.gridCols - 1, Math.ceil((Math.max(x1, x2) + radius) / this.gridCell));
    const minRow = Math.max(0, Math.floor((Math.min(y1, y2) - radius) / this.gridCell));
    const maxRow = Math.min(this.gridRows - 1, Math.ceil((Math.max(y1, y2) + radius) / this.gridCell));

    const segDx = x2 - x1;
    const segDy = y2 - y1;
    const len2 = segDx * segDx + segDy * segDy;

    for (let r = minRow; r <= maxRow; r++) {
      const py = r * this.gridCell;
      for (let c = minCol; c <= maxCol; c++) {
        const px = c * this.gridCell;
        const tProj = len2 > 1e-4 ? Math.max(0, Math.min(1, ((px - x1) * segDx + (py - y1) * segDy) / len2)) : 0;
        const cx = x1 + tProj * segDx;
        const cy = y1 + tProj * segDy;
        const t = Math.hypot(px - cx, py - cy) / radius;
        if (t >= 1) continue;
        const weight = 0.5 * (1 + Math.cos(Math.PI * t));
        const idx = r * this.gridCols + c;
        this.heights[idx] = Math.max(-200, Math.min(1200, this.heights[idx] + delta * weight));
      }
    }
    this.dirty = true;
  }

  /**
   * Generate scale-aware natural terrain across 5 biome archetypes:
   * 'temperate' (온대지형), 'mountain' (산악지형), 'desert' (사막지형),
   * 'tropical' (열대지형), 'coastal' (해안지형).
   * Feature density scales smoothly with physical map size in km so large maps
   * (e.g. 100x75 km) remain richly detailed rather than stretched out.
   */
  generateNaturalTerrain(seed = Math.floor(Math.random() * 100000), biome = this.biome || 'temperate') {
    const activeBiome = TERRAIN_BIOME_STYLES[biome] ? biome : 'temperate';
    this.biome = activeBiome;

    const rand2D = (ix, iy) => {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 17.3) * 43758.5453123;
      return n - Math.floor(n);
    };

    const smoothNoise = (x, y) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = rand2D(ix, iy);
      const b = rand2D(ix + 1, iy);
      const c = rand2D(ix, iy + 1);
      const d = rand2D(ix + 1, iy + 1);
      return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
    };

    const fbm = (x, y, octaves = 5) => {
      let val = 0;
      let amp = 0.5;
      let freq = 1;
      for (let i = 0; i < octaves; i++) {
        val += amp * smoothNoise(x * freq, y * freq);
        freq *= 2.02;
        amp *= 0.5;
      }
      return val;
    };

    const ridged = (x, y, octaves = 4) => {
      let val = 0;
      let amp = 0.55;
      let freq = 1;
      let weight = 1;
      for (let i = 0; i < octaves; i++) {
        let s = 1 - Math.abs(smoothNoise(x * freq, y * freq) * 2 - 1);
        s = s * s * weight;
        weight = Math.max(0.25, Math.min(1, s * 1.6));
        val += s * amp;
        freq *= 2.07;
        amp *= 0.5;
      }
      return val;
    };

    let rngState = (Number(seed) || 1) >>> 0;
    if (rngState === 0) rngState = 2463534242;
    const rng = () => {
      rngState = (rngState + 0x6d2b79f5) >>> 0;
      let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const maxKm = Math.max(this.widthKm, this.heightKm);
    const aspectY = this.heightKm / Math.max(0.2, this.widthKm);
    // Detail multiplier grows smoothly with physical map size so 100x75 km has rich continental detail
    const detailScale = Math.max(0.85, Math.min(4.2, Math.pow(maxKm / 12, 0.62)));
    const octaves = detailScale > 2.2 ? 6 : 5;

    // Seeded local landforms (peaks, valleys/basins, dunes/mesas, islands) scaled by detailScale
    const featureCount = Math.max(4, Math.min(28, Math.round(4 * detailScale)));
    const landmarks = [];
    for (let i = 0; i < featureCount; i++) {
      landmarks.push({
        x: 0.08 + rng() * 0.84,
        y: 0.08 + rng() * 0.84,
        r: (0.045 + rng() * 0.07) / Math.pow(detailScale, 0.65),
        sign: rng() < 0.35 ? -1 : 1,
        amp: 0.55 + rng() * 0.75
      });
    }

    // Coastal bay drift vector for asymmetric continents / coastlines
    const seaEdgeSide = rng() < 0.5 ? 1 : -1;
    const windAng = rng() * Math.PI;
    const cosW = Math.cos(windAng);
    const sinW = Math.sin(windAng);

    for (let r = 0; r < this.gridRows; r++) {
      const ny = r / (this.gridRows - 1);
      for (let c = 0; c < this.gridCols; c++) {
        const nx = c / (this.gridCols - 1);
        const ux = nx * detailScale;
        const uy = ny * aspectY * detailScale;

        const qx = fbm(ux * 1.45 + 3.1, uy * 1.45 + 7.4, 3);
        const qy = fbm(ux * 1.45 + 11.7, uy * 1.45 + 2.3, 3);
        const base = fbm(ux * 3.1 + qx * 1.15, uy * 3.1 + qy * 1.15, octaves);
        const rdg = ridged(ux * 2.5 + qx * 0.9, uy * 2.5 + qy * 0.9, 4);

        let h = 0;
        if (activeBiome === 'mountain') {
          const macroRange = ridged(ux * 1.15 + 4.2, uy * 1.15 + 8.6, 3);
          h = base * 155 + rdg * 165 + macroRange * macroRange * 130 - 38;
          for (const lm of landmarks) {
            const d = Math.hypot(nx - lm.x, (ny - lm.y) * aspectY);
            const falloff = Math.exp(-(d * d) / (lm.r * lm.r));
            h += falloff * (lm.sign > 0 ? 95 : -75) * lm.amp;
          }
          // High valleys keep occasional alpine tarn lakes
          if (h < -8) h = -8 + (h + 8) * 0.35;
        } else if (activeBiome === 'desert') {
          // Sweeping wind-driven sand dunes + rocky plateaus/mesas + rare dry oases
          const wx = ux * cosW - uy * sinW;
          const wy = ux * sinW + uy * cosW;
          const dunePhase = wx * 4.2 + qx * 2.4 + Math.sin(wy * 3.1) * 0.45;
          const duneWave = 1 - Math.abs(Math.sin(dunePhase * Math.PI));
          const dunes = Math.pow(duneWave, 1.45) * 46 * (0.45 + 0.55 * smoothNoise(ux * 1.8, uy * 1.8));
          const mesaRaw = Math.max(0, base - 0.53);
          const mesa = Math.min(115, mesaRaw * 320);
          h = 16 + base * 68 + dunes + mesa + rdg * 26;
          for (const lm of landmarks) {
            const d = Math.hypot(nx - lm.x, (ny - lm.y) * aspectY);
            const falloff = Math.exp(-(d * d) / (lm.r * lm.r * 0.7));
            if (lm.sign < 0 && lm.amp > 0.95) {
              h -= falloff * 82; // Scattered desert oasis depression
            } else if (lm.sign > 0) {
              h += falloff * 42 * lm.amp; // Mesa / inselberg
            }
          }
        } else if (activeBiome === 'tropical') {
          // Volcanic islands, lush coastal archipelagos & warm lagoons
          const islandField = base * 1.15 + rdg * 0.55;
          h = (islandField - 0.74) * 235;
          for (const lm of landmarks) {
            const d = Math.hypot(nx - lm.x, (ny - lm.y) * aspectY);
            const rEff = lm.r * 1.15;
            const falloff = Math.exp(-(d * d) / (rEff * rEff));
            if (lm.sign > 0) {
              h += falloff * 145 * lm.amp; // Volcanic peak / island core
            } else {
              h -= falloff * 75 * lm.amp; // Lagoon / bay basin
            }
          }
          // Gentle caldera flattening / volcanic rim detail on tall cones
          if (h > 190) h = 190 + (h - 190) * 0.55;
        } else if (activeBiome === 'coastal') {
          // Intricate rias/archipelago coastline with deep bays, fjords & island chains
          const edgeDist = seaEdgeSide > 0 ? 1 - nx : nx;
          const shelf = (edgeDist - 0.45) * 84;
          const riaNoise = fbm(ux * 3.8 + qx * 1.5, uy * 3.8 + qy * 1.5, octaves);
          h = (riaNoise - 0.5) * 210 + rdg * 48 + shelf - 24;
          for (const lm of landmarks) {
            const d = Math.hypot(nx - lm.x, (ny - lm.y) * aspectY);
            const falloff = Math.exp(-(d * d) / (lm.r * lm.r));
            h += falloff * lm.sign * 68 * lm.amp;
          }
        } else {
          // 'temperate' (온대지형): balanced rolling mountains, river basins & bays
          h = base * 175 + rdg * 90 - 82;
          const bayAxis = seaEdgeSide > 0 ? 0.8 : 0.2;
          const bayCenterX = bayAxis + 0.065 * Math.sin(ny * Math.PI * 2.2 * Math.sqrt(detailScale));
          const distBay = Math.abs(nx - bayCenterX);
          const bayMask = Math.exp(-(distBay * distBay) / (0.014 / Math.sqrt(detailScale))) * (0.45 + 0.55 * (fbm(ux * 1.5, uy * 1.5, 2)));
          h -= bayMask * 115;

          for (const lm of landmarks) {
            const d = Math.hypot(nx - lm.x, (ny - lm.y) * aspectY);
            const falloff = Math.exp(-(d * d) / (lm.r * lm.r));
            h += falloff * (lm.sign > 0 ? 82 : -52) * lm.amp;
          }
        }

        this.heights[r * this.gridCols + c] = Math.max(-120, Math.min(450, h));
      }
    }
    this.seaLevel = 0;
    this.dirty = true;
  }

  ensureCache() {
    if (!this.dirty) return;
    this.dirty = false;

    this._renderWaterMask();
    this.coastlines = this._extractLevelPolylines(this.seaLevel);

    let maxH = -Infinity;
    for (let i = 0; i < this.heights.length; i++) {
      if (this.heights[i] > maxH) maxH = this.heights[i];
    }

    const interval = this.contourInterval;
    const startLevel = Math.ceil((this.seaLevel + 0.001) / interval) * interval;
    const indexStep = interval * 5;
    const result = [];

    for (let level = startLevel; level <= maxH; level += interval) {
      const polylines = this._extractLevelPolylines(level);
      if (polylines.length > 0) {
        const mod = Math.abs(Math.round(level) % indexStep);
        result.push({
          level,
          isIndex: mod === 0,
          polylines
        });
      }
    }
    this.contours = result;
  }

  _renderWaterMask() {
    const w = this.waterCanvas.width;
    const h = this.waterCanvas.height;
    const ctx = this.waterCanvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const sea = this.seaLevel;
    const bStyle = this.getBiomeStyle();
    const [sr, sg, sb] = bStyle.waterShallow;
    const [dr, dg, db] = bStyle.waterDeep;

    for (let py = 0; py < h; py++) {
      const wy = (py / (h - 1)) * this.worldH;
      for (let px = 0; px < w; px++) {
        const wx = (px / (w - 1)) * this.worldW;
        const elev = this.sampleElevation(wx, wy);
        const idx = (py * w + px) * 4;
        if (elev <= sea) {
          const depth = sea - elev;
          const alpha = Math.min(255, Math.max(0, Math.round((depth + 0.6) * 180)));
          const deepRatio = Math.min(1, depth / 45);
          data[idx] = Math.round(sr + (dr - sr) * deepRatio);
          data[idx + 1] = Math.round(sg + (dg - sg) * deepRatio);
          data[idx + 2] = Math.round(sb + (db - sb) * deepRatio);
          data[idx + 3] = alpha;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // High-res binary sea mask for crisp river-mouth clipping at coastlines
    const mw = this.seaMaskCanvas.width;
    const mh = this.seaMaskCanvas.height;
    const mctx = this.seaMaskCanvas.getContext('2d');
    const mimg = mctx.createImageData(mw, mh);
    const mdata = mimg.data;
    for (let py = 0; py < mh; py++) {
      const wy = (py / (mh - 1)) * this.worldH;
      for (let px = 0; px < mw; px++) {
        const wx = (px / (mw - 1)) * this.worldW;
        if (this.sampleElevation(wx, wy) <= sea) {
          mdata[(py * mw + px) * 4 + 3] = 255;
        }
      }
    }
    mctx.putImageData(mimg, 0, 0);
  }

  _extractLevelPolylines(level) {
    const cols = this.gridCols;
    const rows = this.gridRows;
    const h = this.heights;
    const cell = this.gridCell;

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
      const y0 = r * cell;
      const y1 = y0 + cell;
      for (let c = 0; c < cols - 1; c++) {
        const tl = h[rOff + c];
        const tr = h[rOff + c + 1];
        const br = h[rOff + cols + c + 1];
        const bl = h[rOff + cols + c];

        let mask = 0;
        if (tl >= level) mask |= 8;
        if (tr >= level) mask |= 4;
        if (br >= level) mask |= 2;
        if (bl >= level) mask |= 1;

        if (mask === 0 || mask === 15) continue;

        const x0 = c * cell;
        const x1 = x0 + cell;

        let pairs = EDGE_TABLE[mask];
        if (mask === 5 || mask === 10) {
          const avg = (tl + tr + br + bl) * 0.25;
          if (mask === 5 && avg < level) pairs = [[0, 1], [3, 2]];
          if (mask === 10 && avg < level) pairs = [[0, 3], [2, 1]];
        }

        const edgePoint = (e) => {
          switch (e) {
            case 0: return { x: x0 + interp(tl, tr) * cell, y: y0, k: `h_${r}_${c}` };
            case 1: return { x: x1, y: y0 + interp(tr, br) * cell, k: `v_${r}_${c + 1}` };
            case 2: return { x: x0 + interp(bl, br) * cell, y: y1, k: `h_${r + 1}_${c}` };
            case 3: return { x: x0, y: y0 + interp(tl, bl) * cell, k: `v_${r}_${c}` };
          }
        };

        for (const [ea, eb] of pairs) {
          segments.push([edgePoint(ea), edgePoint(eb)]);
        }
      }
    }

    if (segments.length === 0) return [];

    const adj = new Map();
    for (let i = 0; i < segments.length; i++) {
      const [a, b] = segments[i];
      if (!adj.has(a.k)) adj.set(a.k, []);
      if (!adj.has(b.k)) adj.set(b.k, []);
      adj.get(a.k).push({ segIdx: i, nextPt: b, curPt: a });
      adj.get(b.k).push({ segIdx: i, nextPt: a, curPt: b });
    }

    const used = new Uint8Array(segments.length);
    const polylines = [];

    for (let i = 0; i < segments.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const [a, b] = segments[i];
      const line = [a, b];

      let curKey = b.k;
      while (true) {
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

      curKey = a.k;
      while (true) {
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
        line.unshift(found);
        curKey = found.k;
      }

      if (line.length >= 3) {
        polylines.push(line);
      }
    }

    return polylines;
  }
}
