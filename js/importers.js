/**
 * External Map Importers:
 * 1. QGIS Vector & DEM: GeoJSON (.geojson/.json), KML (.kml), GPX (.gpx), Esri ASCII Grid (.asc)
 * 2. Cities: Skylines / OpenTTD Heightmap PNG (true 16-bit & 8-bit grayscale PNG decoder)
 * 3. OpenTTD Save / Scenario (.sav / .scn, OTTZ zlib & OTTN raw)
 */

import { BASE_MAX_WORLD } from './terrain.js?v=3';

export function detectExternalFileKind(fileName, bytes = null) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'geojson';
  if (lower.endsWith('.kml')) return 'kml';
  if (lower.endsWith('.gpx')) return 'gpx';
  if (lower.endsWith('.asc') || lower.endsWith('.grd')) return 'asc';
  if (lower.endsWith('.png')) return 'heightmap_png';
  if (lower.endsWith('.sav') || lower.endsWith('.scn')) return 'openttd';
  if (bytes && bytes.length >= 4) {
    const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (tag === 'OTTZ' || tag === 'OTTN' || tag === 'OTTD' || tag === 'OTTX') return 'openttd';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'heightmap_png';
  }
  return 'unknown';
}

// ============================================================================
// 1. 16-bit & 8-bit PNG HEIGHTMAP DECODER (Cities: Skylines / OpenTTD / DEM)
// ============================================================================

async function inflateZlibBytes(compressed) {
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  throw new Error('DecompressionStream is not supported in this browser.');
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export async function decodePngHeightmap(uint8) {
  if (uint8.length < 33 || uint8[0] !== 0x89 || uint8[1] !== 0x50 || uint8[2] !== 0x4e || uint8[3] !== 0x47) {
    throw new Error('PNG_INVALID');
  }

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 0;
  let interlace = 0;
  const idatParts = [];
  const palette = [];

  const dv = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
  while (pos + 8 <= uint8.length) {
    const len = dv.getUint32(pos, false);
    const type = String.fromCharCode(uint8[pos + 4], uint8[pos + 5], uint8[pos + 6], uint8[pos + 7]);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > uint8.length) break;

    if (type === 'IHDR') {
      width = dv.getUint32(dataStart, false);
      height = dv.getUint32(dataStart + 4, false);
      bitDepth = uint8[dataStart + 8];
      colorType = uint8[dataStart + 9];
      interlace = uint8[dataStart + 12];
    } else if (type === 'PLTE') {
      for (let i = dataStart; i + 2 < dataEnd; i += 3) {
        palette.push([uint8[i], uint8[i + 1], uint8[i + 2]]);
      }
    } else if (type === 'IDAT') {
      idatParts.push(uint8.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    pos = dataEnd + 4; // skip CRC
  }

  if (!width || !height || idatParts.length === 0 || interlace !== 0) {
    throw new Error('PNG_UNSUPPORTED');
  }

  const totalIdat = idatParts.reduce((s, p) => s + p.length, 0);
  const idatBuf = new Uint8Array(totalIdat);
  let off = 0;
  for (const p of idatParts) {
    idatBuf.set(p, off);
    off += p.length;
  }

  const raw = await inflateZlibBytes(idatBuf);

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) throw new Error('PNG_UNSUPPORTED');

  const bitsPerPixel = channels * bitDepth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));

  // Unfilter scanlines
  const pixels = new Uint8Array(width * height * bpp);
  let prevLine = new Uint8Array(stride);
  let curLine = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + 1 + x];
      const a = x >= bpp ? curLine[x - bpp] : 0;
      const b = prevLine[x];
      const c = x >= bpp ? prevLine[x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      curLine[x] = recon;
    }

    if (bitsPerPixel >= 8) {
      pixels.set(curLine, y * stride);
    } else {
      // Unpack 1/2/4-bit packed rows into 8-bit samples
      const mask = (1 << bitDepth) - 1;
      const perByte = 8 / bitDepth;
      for (let x = 0; x < width; x++) {
        const byteVal = curLine[Math.floor(x / perByte)];
        const shift = (perByte - 1 - (x % perByte)) * bitDepth;
        const idxVal = (byteVal >> shift) & mask;
        pixels[y * width + x] = colorType === 3 ? idxVal : Math.round((idxVal / mask) * 255);
      }
    }

    const tmp = prevLine;
    prevLine = curLine;
    curLine = tmp;
  }

  // Downsample cleanly to max 300x300 grid for instant TerrainEngine injection
  const targetCols = Math.min(width, 280);
  const targetRows = Math.min(height, 280);
  const norm = new Float32Array(targetCols * targetRows);

  const sampleNorm = (px, py) => {
    const i = py * width + px;
    if (bitDepth === 16) {
      const byteOff = i * bpp;
      if (colorType === 0 || colorType === 4) {
        return ((pixels[byteOff] << 8) | pixels[byteOff + 1]) / 65535;
      }
      const r = ((pixels[byteOff] << 8) | pixels[byteOff + 1]) / 65535;
      const g = ((pixels[byteOff + 2] << 8) | pixels[byteOff + 3]) / 65535;
      const b = ((pixels[byteOff + 4] << 8) | pixels[byteOff + 5]) / 65535;
      return 0.299 * r + 0.587 * g + 0.114 * b;
    }
    if (colorType === 3 && palette.length > 0) {
      const pal = palette[pixels[i]] || [0, 0, 0];
      return (0.299 * pal[0] + 0.587 * pal[1] + 0.114 * pal[2]) / 255;
    }
    const byteOff = i * bpp;
    if (colorType === 0 || colorType === 4) {
      return pixels[byteOff] / 255;
    }
    return (0.299 * pixels[byteOff] + 0.587 * pixels[byteOff + 1] + 0.114 * pixels[byteOff + 2]) / 255;
  };

  for (let r = 0; r < targetRows; r++) {
    const sy = Math.min(height - 1, Math.round((r / Math.max(1, targetRows - 1)) * (height - 1)));
    for (let c = 0; c < targetCols; c++) {
      const sx = Math.min(width - 1, Math.round((c / Math.max(1, targetCols - 1)) * (width - 1)));
      norm[r * targetCols + c] = sampleNorm(sx, sy);
    }
  }

  // Detect Cities: Skylines presets
  let presetLabel = `${width}×${height} PNG (${bitDepth}-bit)`;
  let suggestedWidthKm = 12;
  let suggestedHeightKm = Math.max(1, Math.round((12 * height) / width * 10) / 10);
  let suggestedSeaLevel = 40;
  let suggestedMaxElev = 420;

  if (width === 1081 && height === 1081) {
    presetLabel = `Cities: Skylines 1 (${width}×${height}, ${bitDepth}-bit)`;
    suggestedWidthKm = 18;
    suggestedHeightKm = 18;
    suggestedSeaLevel = 40;
    suggestedMaxElev = 512;
  } else if (width === 4096 && height === 4096) {
    presetLabel = `Cities: Skylines 2 (${width}×${height}, ${bitDepth}-bit)`;
    suggestedWidthKm = 14.34;
    suggestedHeightKm = 14.34;
    suggestedSeaLevel = 40;
    suggestedMaxElev = 512;
  } else if (width === height && (width === 256 || width === 512 || width === 1024 || width === 2048)) {
    presetLabel = `Heightmap (${width}×${height}, ${bitDepth}-bit)`;
    suggestedWidthKm = +(width * 0.05).toFixed(1);
    suggestedHeightKm = suggestedWidthKm;
    suggestedSeaLevel = 15;
    suggestedMaxElev = 300;
  }

  return {
    kind: 'heightmap',
    label: presetLabel,
    srcWidth: width,
    srcHeight: height,
    bitDepth,
    cols: targetCols,
    rows: targetRows,
    normGrid: norm,
    suggestedWidthKm,
    suggestedHeightKm,
    suggestedSeaLevel,
    suggestedMaxElev
  };
}

// ============================================================================
// 2. QGIS Esri ASCII GRID DEM (.asc)
// ============================================================================

export function parseAsciiDem(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = {};
  let dataStartLine = 0;

  for (let i = 0; i < Math.min(12, lines.length); i++) {
    const line = lines[i].trim();
    const m = line.match(/^([a-zA-Z_]+)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)$/);
    if (m) {
      header[m[1].toLowerCase()] = Number(m[2]);
      dataStartLine = i + 1;
    } else {
      break;
    }
  }

  const ncols = Math.round(header.ncols || 0);
  const nrows = Math.round(header.nrows || 0);
  const cellsize = header.cellsize || 10;
  const nodata = header.nodata_value ?? -9999;

  if (!ncols || !nrows) throw new Error('ASC_INVALID');

  const rawValues = new Float32Array(ncols * nrows);
  let idx = 0;
  let minV = Infinity;
  let maxV = -Infinity;

  for (let i = dataStartLine; i < lines.length && idx < rawValues.length; i++) {
    const parts = lines[i].trim().split(/\s+/);
    for (const p of parts) {
      if (!p || idx >= rawValues.length) continue;
      const v = Number(p);
      rawValues[idx++] = v;
      if (v !== nodata && Number.isFinite(v)) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
  }

  if (!Number.isFinite(minV)) {
    minV = 0;
    maxV = 100;
  }

  // Estimate km dimensions (degree vs meter heuristic)
  let widthKm, heightKm;
  if (cellsize < 0.05) {
    const midLat = (header.yllcorner ?? header.yllcenter ?? 37) + (nrows * cellsize) / 2;
    const kmPerDegY = 111.32;
    const kmPerDegX = 111.32 * Math.cos((midLat * Math.PI) / 180);
    widthKm = Math.max(0.5, +(ncols * cellsize * kmPerDegX).toFixed(2));
    heightKm = Math.max(0.5, +(nrows * cellsize * kmPerDegY).toFixed(2));
  } else {
    widthKm = Math.max(0.5, +((ncols * cellsize) / 1000).toFixed(2));
    heightKm = Math.max(0.5, +((nrows * cellsize) / 1000).toFixed(2));
  }

  const targetCols = Math.min(ncols, 260);
  const targetRows = Math.min(nrows, 260);
  const elevGrid = new Float32Array(targetCols * targetRows);

  for (let r = 0; r < targetRows; r++) {
    const sr = Math.min(nrows - 1, Math.round((r / Math.max(1, targetRows - 1)) * (nrows - 1)));
    for (let c = 0; c < targetCols; c++) {
      const sc = Math.min(ncols - 1, Math.round((c / Math.max(1, targetCols - 1)) * (ncols - 1)));
      const v = rawValues[sr * ncols + sc];
      elevGrid[r * targetCols + c] = v === nodata || !Number.isFinite(v) ? minV : v;
    }
  }

  return {
    kind: 'dem',
    label: `QGIS ASCII DEM (${ncols}×${nrows}, ${Math.round(minV)}~${Math.round(maxV)}m)`,
    cols: targetCols,
    rows: targetRows,
    elevGrid,
    minElev: minV,
    maxElev: maxV,
    suggestedWidthKm: Math.min(500, widthKm),
    suggestedHeightKm: Math.min(500, heightKm),
    suggestedSeaLevel: minV <= 0 && maxV > 0 ? 0 : Math.floor(minV)
  };
}

// ============================================================================
// 3. QGIS VECTOR PARSERS (GeoJSON / KML / GPX)
// ============================================================================

export function parseVectorText(fileName, text) {
  const lower = fileName.toLowerCase();
  let geojson;

  if (lower.endsWith('.kml')) {
    geojson = kmlToGeoJson(text);
  } else if (lower.endsWith('.gpx')) {
    geojson = gpxToGeoJson(text);
  } else {
    const parsed = JSON.parse(text);
    if (parsed.type === 'FeatureCollection') geojson = parsed;
    else if (parsed.type === 'Feature') geojson = { type: 'FeatureCollection', features: [parsed] };
    else if (parsed.type && parsed.coordinates) {
      geojson = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: parsed }] };
    } else {
      throw new Error('GEOJSON_INVALID');
    }
  }

  return convertGeoJsonToImportData(geojson, fileName);
}

function kmlToGeoJson(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
  const features = [];

  const parseCoords = (str) =>
    str
      .trim()
      .split(/\s+/)
      .map((tok) => tok.split(',').map(Number))
      .filter((c) => c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]))
      .map((c) => [c[0], c[1]]);

  for (const pm of placemarks) {
    const name = pm.getElementsByTagName('name')[0]?.textContent?.trim() || '';
    const desc = pm.getElementsByTagName('description')[0]?.textContent?.trim() || '';
    const props = { name, description: desc };

    for (const pt of Array.from(pm.getElementsByTagName('Point'))) {
      const coords = parseCoords(pt.getElementsByTagName('coordinates')[0]?.textContent || '');
      if (coords.length > 0) {
        features.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: coords[0] } });
      }
    }
    for (const ls of Array.from(pm.getElementsByTagName('LineString'))) {
      const coords = parseCoords(ls.getElementsByTagName('coordinates')[0]?.textContent || '');
      if (coords.length >= 2) {
        features.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } });
      }
    }
    for (const poly of Array.from(pm.getElementsByTagName('Polygon'))) {
      const outer = poly.getElementsByTagName('outerBoundaryIs')[0] || poly;
      const coords = parseCoords(outer.getElementsByTagName('coordinates')[0]?.textContent || '');
      if (coords.length >= 3) {
        features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [coords] } });
      }
    }
  }
  return { type: 'FeatureCollection', features };
}

function gpxToGeoJson(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const features = [];

  for (const wpt of Array.from(doc.getElementsByTagName('wpt'))) {
    const lat = Number(wpt.getAttribute('lat'));
    const lon = Number(wpt.getAttribute('lon'));
    const name = wpt.getElementsByTagName('name')[0]?.textContent?.trim() || '';
    const ele = wpt.getElementsByTagName('ele')[0]?.textContent?.trim();
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      features.push({
        type: 'Feature',
        properties: { name, ele },
        geometry: { type: 'Point', coordinates: [lon, lat] }
      });
    }
  }

  for (const trk of Array.from(doc.getElementsByTagName('trk'))) {
    const name = trk.getElementsByTagName('name')[0]?.textContent?.trim() || '';
    for (const seg of Array.from(trk.getElementsByTagName('trkseg'))) {
      const coords = Array.from(seg.getElementsByTagName('trkpt'))
        .map((p) => [Number(p.getAttribute('lon')), Number(p.getAttribute('lat'))])
        .filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
      if (coords.length >= 2) {
        features.push({
          type: 'Feature',
          properties: { name, highway: 'path' },
          geometry: { type: 'LineString', coordinates: coords }
        });
      }
    }
  }

  for (const rte of Array.from(doc.getElementsByTagName('rte'))) {
    const name = rte.getElementsByTagName('name')[0]?.textContent?.trim() || '';
    const coords = Array.from(rte.getElementsByTagName('rtept'))
      .map((p) => [Number(p.getAttribute('lon')), Number(p.getAttribute('lat'))])
      .filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
    if (coords.length >= 2) {
      features.push({
        type: 'Feature',
        properties: { name, highway: 'secondary' },
        geometry: { type: 'LineString', coordinates: coords }
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

function classifyGeoJsonFeature(geomType, props = {}) {
  const p = {};
  for (const [k, v] of Object.entries(props || {})) {
    p[k.toLowerCase()] = v == null ? '' : String(v);
  }
  const label = p.name || p['name:ko'] || p['name:en'] || p.label || '';
  const hw = (p.highway || '').toLowerCase();
  const rw = (p.railway || '').toLowerCase();
  const ww = (p.waterway || '').toLowerCase();
  const nat = (p.natural || '').toLowerCase();
  const lu = (p.landuse || '').toLowerCase();
  const bnd = (p.boundary || '').toLowerCase();
  const am = (p.amenity || '').toLowerCase();

  if (geomType === 'Point' || geomType === 'MultiPoint') {
    if (rw === 'station' || rw === 'subway_entrance' || p.station) {
      return { kind: 'point', type: 'sym_station', props: { label, color: '#0052A4', stationStyle: 'circle' } };
    }
    if (nat === 'peak' || nat === 'volcano') {
      const eleText = p.ele ? `${label ? label + ' ' : ''}${Math.round(Number(p.ele))}m` : label;
      return { kind: 'point', type: nat === 'volcano' ? 'sym_volcano' : 'sym_mountain', props: { label: eleText } };
    }
    if (am === 'school' || am === 'university' || am === 'college') return { kind: 'point', type: 'sym_school', props: { label } };
    if (am === 'hospital' || am === 'clinic') return { kind: 'point', type: 'sym_hospital', props: { label } };
    if (am === 'place_of_worship') return { kind: 'point', type: 'sym_religion', props: { label } };
    if (am === 'post_office') return { kind: 'point', type: 'sym_post', props: { label } };
    if (p.aeroway === 'aerodrome') return { kind: 'point', type: 'sym_airport', props: { label } };
    if (p.harbour || ww === 'dock') return { kind: 'point', type: 'sym_port', props: { label } };
    if (p.ele && !label) return { kind: 'point', type: 'sym_spot_elev', props: { label: String(Math.round(Number(p.ele))) } };
    if (p.place === 'city') return { kind: 'point', type: 'sym_city_500k', props: { label } };
    if (p.place === 'town' || p.place === 'suburb') return { kind: 'label', type: 'label', props: { label: label || '지명', labelStyle: 'area', fontSize: 15 } };
    return { kind: 'point', type: 'sym_dong', props: { label } };
  }

  if (geomType === 'LineString' || geomType === 'MultiLineString') {
    if (bnd === 'administrative' || p.admin_level) {
      const lvl = Number(p.admin_level);
      const bType = lvl <= 2 ? 'bound_national' : lvl <= 4 ? 'bound_province' : lvl <= 6 ? 'bound_city' : 'bound_town';
      return { kind: 'line', type: bType, props: { smooth: false } };
    }
    if (rw) {
      const rType = rw === 'highspeed' ? 'rail_hsr' : rw === 'subway' || rw === 'light_rail' ? 'rail_subway' : 'rail_double';
      return { kind: 'line', type: rType, props: { label, color: '#9333EA', smooth: true } };
    }
    if (ww) {
      return { kind: 'line', type: ww === 'canal' ? 'canal' : 'river', props: { label, width: ww === 'river' ? 4 : 2.5, smooth: true } };
    }
    if (p.contour || p.elev || p.elevation) {
      const elev = p.elev || p.elevation || p.contour;
      return { kind: 'line', type: 'manual_contour', props: { elevation: Number(elev) || 100, indexContour: true, smooth: true } };
    }
    let roadType = 'road_major';
    if (hw === 'motorway' || hw === 'motorway_link' || hw === 'trunk') roadType = 'road_expressway';
    else if (hw === 'primary' || hw === 'primary_link') roadType = 'road_national';
    else if (hw === 'secondary' || hw === 'tertiary') roadType = 'road_local';
    return { kind: 'line', type: roadType, props: { label, routeNo: p.ref || '', smooth: true } };
  }

  // Polygons
  if (p.building) {
    return { kind: 'building_poly', type: 'building', props: { label, rotation: 0 } };
  }
  if (nat === 'water' || ww === 'riverbank' || lu === 'reservoir' || p.water) {
    return { kind: 'polygon', type: 'zone_water', props: { label } };
  }
  if (nat === 'wetland') return { kind: 'polygon', type: 'zone_wetland', props: { label } };
  if (nat === 'sand' || nat === 'desert') return { kind: 'polygon', type: 'zone_desert', props: { label } };
  if (nat === 'glacier') return { kind: 'polygon', type: 'zone_glacier', props: { label } };
  if (bnd === 'national_park' || p.leisure === 'nature_reserve') return { kind: 'polygon', type: 'zone_natpark', props: { label } };
  if (lu === 'residential' || lu === 'commercial' || lu === 'industrial' || lu === 'retail') {
    return { kind: 'polygon', type: 'zone_urban', props: { label } };
  }
  return { kind: 'polygon', type: 'zone_greenbelt', props: { label } };
}

function convertGeoJsonToImportData(geojson, fileName) {
  const rawFeatures = geojson.features || [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  const visitCoords = (coords) => {
    if (typeof coords[0] === 'number') {
      const [x, y] = coords;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      return;
    }
    for (const c of coords) visitCoords(c);
  };

  for (const f of rawFeatures) {
    if (f?.geometry?.coordinates) visitCoords(f.geometry.coordinates);
  }

  if (!Number.isFinite(minX)) {
    throw new Error('VECTOR_EMPTY');
  }

  const isGeographic = Math.abs(minX) <= 180.1 && Math.abs(maxX) <= 180.1 && Math.abs(minY) <= 90.1 && Math.abs(maxY) <= 90.1;
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);

  let widthKm, heightKm;
  if (isGeographic) {
    const midLat = (minY + maxY) / 2;
    const kmPerDegY = 111.32;
    const kmPerDegX = 111.32 * Math.cos((midLat * Math.PI) / 180);
    widthKm = spanX * kmPerDegX;
    heightKm = spanY * kmPerDegY;
  } else {
    // Projected meters (UTM / Korea TM / EPSG:3857)
    widthKm = spanX / 1000;
    heightKm = spanY / 1000;
  }

  // Add 8% padding around dataset
  const padX = spanX * 0.08;
  const padY = spanY * 0.08;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;
  widthKm = Math.max(0.5, Math.min(500, +(widthKm * 1.16).toFixed(2)));
  heightKm = Math.max(0.5, Math.min(500, +(heightKm * 1.16).toFixed(2)));

  const pxPerKm = BASE_MAX_WORLD / Math.max(widthKm, heightKm);
  const worldW = Math.max(200, Math.round(widthKm * pxPerKm));
  const worldH = Math.max(200, Math.round(heightKm * pxPerKm));

  const project = ([lon, lat]) => ({
    x: Math.round(((lon - minX) / (maxX - minX)) * worldW * 10) / 10,
    y: Math.round((1 - (lat - minY) / (maxY - minY)) * worldH * 10) / 10
  });

  const outFeatures = [];
  let seq = 1;
  const nextId = () => `imp_${Date.now()}_${seq++}`;

  for (const f of rawFeatures) {
    const geom = f?.geometry;
    if (!geom || !geom.coordinates) continue;
    const cls = classifyGeoJsonFeature(geom.type, f.properties);

    const addLine = (coords) => {
      if (!coords || coords.length < 2) return;
      outFeatures.push({
        id: nextId(),
        kind: 'line',
        type: cls.type,
        points: coords.map(project),
        props: { ...cls.props }
      });
    };

    const addPoly = (rings) => {
      if (!rings || !rings[0] || rings[0].length < 3) return;
      const pts = rings[0].map(project);
      if (cls.kind === 'building_poly') {
        let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        for (const p of pts) {
          if (p.x < bx0) bx0 = p.x;
          if (p.y < by0) by0 = p.y;
          if (p.x > bx1) bx1 = p.x;
          if (p.y > by1) by1 = p.y;
        }
        const cx = (bx0 + bx1) / 2;
        const cy = (by0 + by1) / 2;
        outFeatures.push({
          id: nextId(),
          kind: 'building',
          type: 'building',
          x: Math.round(cx),
          y: Math.round(cy),
          w: Math.max(8, Math.round(bx1 - bx0)),
          h: Math.max(8, Math.round(by1 - by0)),
          contours: [pts.map((p) => ({ x: +(p.x - cx).toFixed(1), y: +(p.y - cy).toFixed(1) }))],
          props: { shape: 'merged', rotation: 0, label: cls.props?.label || '' }
        });
      } else {
        outFeatures.push({
          id: nextId(),
          kind: 'polygon',
          type: cls.type,
          points: pts,
          props: { ...cls.props }
        });
      }
    };

    if (geom.type === 'Point') {
      const pt = project(geom.coordinates);
      outFeatures.push({ id: nextId(), kind: cls.kind, type: cls.type, x: Math.round(pt.x), y: Math.round(pt.y), props: { ...cls.props } });
    } else if (geom.type === 'MultiPoint') {
      for (const c of geom.coordinates) {
        const pt = project(c);
        outFeatures.push({ id: nextId(), kind: cls.kind, type: cls.type, x: Math.round(pt.x), y: Math.round(pt.y), props: { ...cls.props } });
      }
    } else if (geom.type === 'LineString') {
      addLine(geom.coordinates);
    } else if (geom.type === 'MultiLineString') {
      for (const line of geom.coordinates) addLine(line);
    } else if (geom.type === 'Polygon') {
      addPoly(geom.coordinates);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) addPoly(poly);
    }
  }

  return {
    kind: 'vector',
    label: `${fileName} (${outFeatures.length}개 객체)`,
    suggestedWidthKm: widthKm,
    suggestedHeightKm: heightKm,
    features: outFeatures
  };
}

// ============================================================================
// 4. OPENTTD SAVEGAME / SCENARIO (.sav / .scn) PARSER (OTTZ / OTTN)
// ============================================================================

function readOpenTtdGamma(buf, state) {
  let b = buf[state.pos++];
  if ((b & 0x80) === 0) return b;
  if ((b & 0xc0) === 0x80) {
    return ((b & 0x3f) << 8) | buf[state.pos++];
  }
  if ((b & 0xe0) === 0xc0) {
    const b1 = buf[state.pos++];
    const b2 = buf[state.pos++];
    return ((b & 0x1f) << 16) | (b1 << 8) | b2;
  }
  if ((b & 0xf0) === 0xe0) {
    const b1 = buf[state.pos++];
    const b2 = buf[state.pos++];
    const b3 = buf[state.pos++];
    return ((b & 0x0f) << 24) | (b1 << 16) | (b2 << 8) | b3;
  }
  const b1 = buf[state.pos++];
  const b2 = buf[state.pos++];
  const b3 = buf[state.pos++];
  const b4 = buf[state.pos++];
  return ((b1 << 24) | (b2 << 16) | (b3 << 8) | b4) >>> 0;
}

export async function parseOpenTtdSave(uint8) {
  if (uint8.length < 16) throw new Error('OPENTTD_INVALID');
  const magic = String.fromCharCode(uint8[0], uint8[1], uint8[2], uint8[3]);

  let decompressed;
  if (magic === 'OTTZ') {
    decompressed = await inflateZlibBytes(uint8.subarray(8));
  } else if (magic === 'OTTN') {
    decompressed = uint8.subarray(8);
  } else if (magic === 'OTTX' || magic === 'OTTD') {
    throw new Error('OPENTTD_UNSUPPORTED_COMP');
  } else {
    throw new Error('OPENTTD_INVALID');
  }

  let dimX = 0;
  let dimY = 0;
  let maph = null;
  let mapt = null;

  const st = { pos: 0 };
  const len = decompressed.length;

  while (st.pos + 5 <= len) {
    const tag = String.fromCharCode(
      decompressed[st.pos],
      decompressed[st.pos + 1],
      decompressed[st.pos + 2],
      decompressed[st.pos + 3]
    );
    st.pos += 4;
    if (tag === '\0\0\0\0') break;

    const m = decompressed[st.pos++];
    const mode = m & 0x0f;

    if (mode === 0) {
      // CH_RIFF
      const sz = ((m >> 4) << 24) | (decompressed[st.pos] << 16) | (decompressed[st.pos + 1] << 8) | decompressed[st.pos + 2];
      st.pos += 3;
      const chunkData = decompressed.subarray(st.pos, st.pos + sz);
      if (tag === 'MAPS' && chunkData.length >= 8) {
        const cdv = new DataView(chunkData.buffer, chunkData.byteOffset, chunkData.byteLength);
        dimX = cdv.getUint32(0, false);
        dimY = cdv.getUint32(4, false);
      } else if (tag === 'MAPH') {
        maph = chunkData;
      } else if (tag === 'MAPT') {
        mapt = chunkData;
      }
      st.pos += sz;
    } else if (mode === 1 || mode === 2) {
      // CH_ARRAY / CH_SPARSE_ARRAY
      while (st.pos < len) {
        const recLen = readOpenTtdGamma(decompressed, st);
        if (recLen === 0) break;
        if (mode === 2) readOpenTtdGamma(decompressed, st); // sparse index
        st.pos += Math.max(0, recLen - 1);
      }
    } else if (mode === 3 || mode === 4) {
      // CH_TABLE / CH_SPARSE_TABLE (OpenTTD 12+)
      const hdrLen = readOpenTtdGamma(decompressed, st);
      if (hdrLen > 0) st.pos += hdrLen - 1;
      let firstRec = null;
      while (st.pos < len) {
        const recLen = readOpenTtdGamma(decompressed, st);
        if (recLen === 0) break;
        if (mode === 4) readOpenTtdGamma(decompressed, st);
        const bodyLen = Math.max(0, recLen - 1);
        if (!firstRec && tag === 'MAPS' && bodyLen >= 8) {
          firstRec = decompressed.subarray(st.pos, st.pos + bodyLen);
        }
        st.pos += bodyLen;
      }
      if (tag === 'MAPS' && firstRec) {
        const cdv = new DataView(firstRec.buffer, firstRec.byteOffset, firstRec.byteLength);
        dimX = cdv.getUint32(0, false);
        dimY = cdv.getUint32(4, false);
      }
    } else {
      break;
    }
  }

  if (!dimX || !dimY || !maph || maph.length < dimX * dimY) {
    throw new Error('OPENTTD_NO_MAP');
  }

  const tileCount = dimX * dimY;
  const cols = Math.min(dimX, 256);
  const rows = Math.min(dimY, 256);
  const elevGrid = new Float32Array(cols * rows);

  let maxTileH = 1;
  for (let i = 0; i < tileCount; i++) {
    if (maph[i] > maxTileH) maxTileH = maph[i];
  }
  const heightStep = maxTileH > 20 ? 12 : 18;

  for (let r = 0; r < rows; r++) {
    const ty = Math.min(dimY - 1, Math.round((r / Math.max(1, rows - 1)) * (dimY - 1)));
    for (let c = 0; c < cols; c++) {
      const tx = Math.min(dimX - 1, Math.round((c / Math.max(1, cols - 1)) * (dimX - 1)));
      const tIdx = ty * dimX + tx;
      const h = maph[tIdx];
      const tType = mapt ? mapt[tIdx] >> 4 : 0;
      if (h === 0 || tType === 6) {
        elevGrid[r * cols + c] = -12; // sea / water tile
      } else {
        elevGrid[r * cols + c] = h * heightStep;
      }
    }
  }

  // Sample representative city houses, industries, roads/railways from MAPT
  const widthKm = +(dimX * 0.05).toFixed(1);
  const heightKm = +(dimY * 0.05).toFixed(1);
  const pxPerKm = BASE_MAX_WORLD / Math.max(widthKm, heightKm);
  const worldW = Math.max(200, Math.round(widthKm * pxPerKm));
  const worldH = Math.max(200, Math.round(heightKm * pxPerKm));

  const extractedFeatures = [];
  let seq = 1;
  if (mapt && mapt.length >= tileCount) {
    const stride = Math.max(1, Math.floor(Math.max(dimX, dimY) / 128));
    const maxHouses = 350;
    const maxOther = 160;
    let houses = 0;
    let others = 0;

    for (let ty = 0; ty < dimY; ty += stride) {
      for (let tx = 0; tx < dimX; tx += stride) {
        const tType = mapt[ty * dimX + tx] >> 4;
        const wx = Math.round((tx / Math.max(1, dimX - 1)) * worldW);
        const wy = Math.round((ty / Math.max(1, dimY - 1)) * worldH);

        if (tType === 3 && houses < maxHouses) {
          // MP_HOUSE -> realistic building footprint
          const tilePx = Math.max(8, Math.round((worldW / dimX) * stride * 0.85));
          extractedFeatures.push({
            id: `ottd_${seq++}`,
            kind: 'building',
            type: 'building',
            x: wx,
            y: wy,
            w: tilePx,
            h: Math.max(7, Math.round(tilePx * 0.72)),
            props: { shape: 'rect', rotation: 0, label: '' }
          });
          houses++;
        } else if (tType === 5 && others < maxOther) {
          // MP_STATION -> station marker
          extractedFeatures.push({
            id: `ottd_${seq++}`,
            kind: 'point',
            type: 'sym_station',
            x: wx,
            y: wy,
            props: { label: '', color: '#0052A4', stationStyle: 'rect', rotation: 0 }
          });
          others++;
        } else if (tType === 8 && others < maxOther) {
          // MP_INDUSTRY -> factory marker
          extractedFeatures.push({
            id: `ottd_${seq++}`,
            kind: 'point',
            type: 'sym_factory',
            x: wx,
            y: wy,
            props: { label: '' }
          });
          others++;
        }
      }
    }
  }

  return {
    kind: 'openttd',
    label: `OpenTTD (${dimX}×${dimY}, ${magic})`,
    cols,
    rows,
    elevGrid,
    features: extractedFeatures,
    suggestedWidthKm: Math.min(500, Math.max(1, widthKm)),
    suggestedHeightKm: Math.min(500, Math.max(1, heightKm)),
    suggestedSeaLevel: 0
  };
}
