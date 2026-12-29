/**
 * External Map Importers:
 * 1. QGIS Vector & DEM: GeoJSON (.geojson/.json), KML (.kml), GPX (.gpx), Esri ASCII Grid (.asc)
 * 2. Cities: Skylines / OpenTTD Heightmap PNG (true 16-bit & 8-bit grayscale PNG decoder)
 * 3. OpenTTD Save / Scenario (.sav / .scn, OTTZ zlib & OTTN raw)
 */

import { BASE_MAX_WORLD } from './terrain.js?v=3';
import { Decompress } from './vendor/fzstd.js?v=3';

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
    if (tag === 'OTTS' || tag === 'OTTZ' || tag === 'OTTN' || tag === 'OTTD' || tag === 'OTTX') return 'openttd';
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
// 4. OPENTTD SAVEGAME / SCENARIO (.sav / .scn) STREAMING PARSER (OTTS / OTTZ / OTTN)
// ============================================================================

function tryReadGamma(buf, pos) {
  if (pos >= buf.length) return null;
  const b = buf[pos];
  if ((b & 0x80) === 0) return { val: b, next: pos + 1 };
  if ((b & 0xc0) === 0x80) {
    if (pos + 2 > buf.length) return null;
    return { val: ((b & 0x3f) << 8) | buf[pos + 1], next: pos + 2 };
  }
  if ((b & 0xe0) === 0xc0) {
    if (pos + 3 > buf.length) return null;
    return { val: ((b & 0x1f) << 16) | (buf[pos + 1] << 8) | buf[pos + 2], next: pos + 3 };
  }
  if ((b & 0xf0) === 0xe0) {
    if (pos + 4 > buf.length) return null;
    return { val: ((b & 0x0f) << 24) | (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3], next: pos + 4 };
  }
  if (pos + 5 > buf.length) return null;
  const v = ((buf[pos + 1] << 24) | (buf[pos + 2] << 16) | (buf[pos + 3] << 8) | buf[pos + 4]) >>> 0;
  return { val: v, next: pos + 5 };
}

function createOpenTtdStreamParser() {
  const GRID = 256;
  const N_CELLS = GRID * GRID;
  const cellSumH = new Float32Array(N_CELLS);
  const cellCount = new Uint32Array(N_CELLS);
  const cellH0Count = new Uint32Array(N_CELLS);
  const cellWaterCount = new Uint32Array(N_CELLS);
  const cellSeaCount = new Uint32Array(N_CELLS);
  const cellRiverCount = new Uint32Array(N_CELLS);

  const railCount = new Uint16Array(N_CELLS);
  const roadCount = new Uint16Array(N_CELLS);
  const houseCount = new Uint16Array(N_CELLS);
  const stationCount = new Uint16Array(N_CELLS);
  const industryCount = new Uint16Array(N_CELLS);
  let maxTileH = 1;

  let dimX = 0;
  let dimY = 0;
  let wmapDone = false;
  let maphDone = false;
  let maptDone = false;
  let finished = false;

  // Streaming state
  let modeState = 'CHUNK_HDR'; // CHUNK_HDR | SKIP | CAPTURE_MAPS | ARR_REC_HDR | TBL_HDR_LEN | WMAP | MAPH | MAPT
  let curTag = '';
  let curArrMode = 0;
  let remaining = 0;
  let captureBuf = null;
  let capturePos = 0;
  let pending = new Uint8Array(0);

  // Tile streaming cursors
  let tileBytePos = 0;
  let tileSlot = 0;
  let curTileType = 0;
  let curTileIndex = 0;

  const appendPending = (chunk) => {
    if (pending.length === 0) return chunk;
    const merged = new Uint8Array(pending.length + chunk.length);
    merged.set(pending, 0);
    merged.set(chunk, pending.length);
    pending = new Uint8Array(0);
    return merged;
  };

  const recordTile = (tileIdx, tType, h) => {
    if (h > maxTileH) maxTileH = h;
    const tx = tileIdx % dimX;
    const ty = (tileIdx / dimX) | 0;
    const gx = Math.min(GRID - 1, ((tx * GRID) / dimX) | 0);
    const gy = Math.min(GRID - 1, ((ty * GRID) / dimY) | 0);
    const gi = gy * GRID + gx;

    cellSumH[gi] += h;
    cellCount[gi]++;
    if (h === 0) cellH0Count[gi]++;
    if (tType === 6) {
      cellWaterCount[gi]++;
      if (h === 0) cellSeaCount[gi]++;
      else cellRiverCount[gi]++;
    } else if (tType === 1) {
      railCount[gi]++;
    } else if (tType === 2) {
      roadCount[gi]++;
    } else if (tType === 3) {
      houseCount[gi]++;
    } else if (tType === 5) {
      stationCount[gi]++;
    } else if (tType === 8) {
      industryCount[gi]++;
    } else if (tType === 9) {
      // MP_TUNNELBRIDGE connects roads/rails across valleys & rivers
      railCount[gi]++;
      roadCount[gi]++;
    }
  };

  const recordMaphOnly = (tileIdx, h) => {
    if (h > maxTileH) maxTileH = h;
    const tx = tileIdx % dimX;
    const ty = (tileIdx / dimX) | 0;
    const gx = Math.min(GRID - 1, ((tx * GRID) / dimX) | 0);
    const gy = Math.min(GRID - 1, ((ty * GRID) / dimY) | 0);
    const gi = gy * GRID + gx;
    cellSumH[gi] += h;
    cellCount[gi]++;
    if (h === 0) cellH0Count[gi]++;
  };

  const recordMaptOnly = (tileIdx, tType) => {
    const tx = tileIdx % dimX;
    const ty = (tileIdx / dimX) | 0;
    const gx = Math.min(GRID - 1, ((tx * GRID) / dimX) | 0);
    const gy = Math.min(GRID - 1, ((ty * GRID) / dimY) | 0);
    const gi = gy * GRID + gx;
    if (tType === 6) cellWaterCount[gi]++;
    else if (tType === 1) railCount[gi]++;
    else if (tType === 2) roadCount[gi]++;
    else if (tType === 3) houseCount[gi]++;
    else if (tType === 5) stationCount[gi]++;
    else if (tType === 8) industryCount[gi]++;
    else if (tType === 9) {
      railCount[gi]++;
      roadCount[gi]++;
    }
  };

  const pushChunk = (rawChunk) => {
    if (finished || !rawChunk || rawChunk.length === 0) return;
    let buf = appendPending(rawChunk);
    let pos = 0;

    while (pos < buf.length && !finished) {
      if (modeState === 'SKIP') {
        const take = Math.min(remaining, buf.length - pos);
        pos += take;
        remaining -= take;
        if (remaining === 0) {
          modeState = curArrMode > 0 ? 'ARR_REC_HDR' : 'CHUNK_HDR';
        }
        continue;
      }

      if (modeState === 'CAPTURE_MAPS') {
        const take = Math.min(remaining, buf.length - pos);
        const copyLen = Math.min(take, captureBuf.length - capturePos);
        if (copyLen > 0) {
          captureBuf.set(buf.subarray(pos, pos + copyLen), capturePos);
          capturePos += copyLen;
        }
        pos += take;
        remaining -= take;
        if (remaining === 0) {
          if (capturePos >= 8) {
            const cdv = new DataView(captureBuf.buffer);
            dimX = cdv.getUint32(0, false);
            dimY = cdv.getUint32(4, false);
          }
          modeState = curArrMode > 0 ? 'ARR_REC_HDR' : 'CHUNK_HDR';
        }
        continue;
      }

      if (modeState === 'WMAP') {
        const totalTiles = dimX * dimY;
        const tileSectionEnd = totalTiles * 8;
        const avail = Math.min(remaining, buf.length - pos);
        const endPos = pos + avail;

        while (pos < endPos && tileBytePos < tileSectionEnd) {
          if (tileSlot === 0 && pos + 8 <= endPos) {
            const tType = buf[pos] >> 4;
            const h = buf[pos + 1];
            recordTile(curTileIndex, tType, h);
            curTileIndex++;
            pos += 8;
            tileBytePos += 8;
            remaining -= 8;
          } else {
            const b = buf[pos++];
            remaining--;
            if (tileSlot === 0) curTileType = b >> 4;
            else if (tileSlot === 1) recordTile(curTileIndex, curTileType, b);
            tileSlot++;
            tileBytePos++;
            if (tileSlot === 8) {
              tileSlot = 0;
              curTileIndex++;
            }
          }
        }

        if (tileBytePos >= tileSectionEnd) {
          wmapDone = true;
          finished = true;
          break;
        }

        if (remaining > 0 && pos < endPos) {
          const skipRem = Math.min(remaining, endPos - pos);
          pos += skipRem;
          remaining -= skipRem;
        }
        if (remaining === 0) {
          wmapDone = true;
          finished = true;
          break;
        }
        continue;
      }

      if (modeState === 'MAPH' || modeState === 'MAPT') {
        const totalTiles = dimX * dimY;
        const isH = modeState === 'MAPH';
        const avail = Math.min(remaining, buf.length - pos);
        const endPos = pos + avail;
        while (pos < endPos && curTileIndex < totalTiles) {
          const b = buf[pos++];
          remaining--;
          if (isH) recordMaphOnly(curTileIndex, b);
          else recordMaptOnly(curTileIndex, b >> 4);
          curTileIndex++;
        }
        if (remaining > 0 && pos < endPos) {
          const skipRem = Math.min(remaining, endPos - pos);
          pos += skipRem;
          remaining -= skipRem;
        }
        if (remaining === 0) {
          if (isH) maphDone = true;
          else maptDone = true;
          if (maphDone && maptDone) {
            finished = true;
            break;
          }
          modeState = 'CHUNK_HDR';
        }
        continue;
      }

      if (modeState === 'TBL_HDR_LEN') {
        const g = tryReadGamma(buf, pos);
        if (!g) break;
        pos = g.next;
        if (g.val > 1) {
          remaining = g.val - 1;
          modeState = 'SKIP';
        } else {
          modeState = 'ARR_REC_HDR';
        }
        continue;
      }

      if (modeState === 'ARR_REC_HDR') {
        const g = tryReadGamma(buf, pos);
        if (!g) break;
        if (g.val === 0) {
          pos = g.next;
          curArrMode = 0;
          modeState = 'CHUNK_HDR';
          continue;
        }
        let recPos = g.next;
        if (curArrMode === 2 || curArrMode === 4) {
          const idxG = tryReadGamma(buf, recPos);
          if (!idxG) break;
          recPos = idxG.next;
        }
        pos = recPos;
        const bodyLen = Math.max(0, g.val - 1);
        if (bodyLen === 0) continue;
        remaining = bodyLen;
        if (curTag === 'MAPS' && dimX === 0 && bodyLen >= 8) {
          captureBuf = new Uint8Array(8);
          capturePos = 0;
          modeState = 'CAPTURE_MAPS';
        } else {
          modeState = 'SKIP';
        }
        continue;
      }

      // CHUNK_HDR
      if (pos + 4 > buf.length) break;
      const tag = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
      if (tag === '\0\0\0\0') {
        finished = true;
        break;
      }
      if (pos + 5 > buf.length) break;
      const m = buf[pos + 4];
      const mode = m & 0x0f;

      if (mode === 0) {
        if (pos + 8 > buf.length) break;
        const sz = ((m >> 4) << 24) | (buf[pos + 5] << 16) | (buf[pos + 6] << 8) | buf[pos + 7];
        pos += 8;
        curTag = tag;
        curArrMode = 0;
        remaining = sz;

        if (tag === 'MAPS' && sz >= 8) {
          captureBuf = new Uint8Array(8);
          capturePos = 0;
          modeState = 'CAPTURE_MAPS';
        } else if (tag === 'WMAP' && dimX > 0 && dimY > 0) {
          tileBytePos = 0;
          tileSlot = 0;
          curTileIndex = 0;
          modeState = 'WMAP';
        } else if (tag === 'MAPH' && dimX > 0 && dimY > 0) {
          curTileIndex = 0;
          modeState = 'MAPH';
        } else if (tag === 'MAPT' && dimX > 0 && dimY > 0) {
          curTileIndex = 0;
          modeState = 'MAPT';
        } else {
          modeState = sz > 0 ? 'SKIP' : 'CHUNK_HDR';
        }
      } else if (mode === 1 || mode === 2) {
        pos += 5;
        curTag = tag;
        curArrMode = mode;
        modeState = 'ARR_REC_HDR';
      } else if (mode === 3 || mode === 4) {
        pos += 5;
        curTag = tag;
        curArrMode = mode;
        modeState = 'TBL_HDR_LEN';
      } else {
        finished = true;
        break;
      }
    }

    if (pos < buf.length && !finished) {
      pending = buf.slice(pos);
    }
  };

  return {
    pushChunk,
    isFinished: () => finished,
    getResult: () => ({
      dimX,
      dimY,
      wmapDone,
      maphDone,
      maptDone,
      cellSumH,
      cellCount,
      cellH0Count,
      cellWaterCount,
      cellSeaCount,
      cellRiverCount,
      railCount,
      roadCount,
      houseCount,
      stationCount,
      industryCount,
      maxTileH,
      GRID
    })
  };
}

function rdpSimplifyPoints(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    let d;
    if (len2 < 1e-6) {
      d = Math.hypot(p.x - a.x, p.y - a.y);
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    }
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = rdpSimplifyPoints(pts.slice(0, idx + 1), eps);
    const right = rdpSimplifyPoints(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function traceOpenTtdNetwork(countGrid, minTileCount, GRID, worldW, worldH, lineType, maxLines, nextId) {
  const N = GRID * GRID;
  const active = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (countGrid[i] >= minTileCount) active[i] = 1;
  }

  const visited = new Uint8Array(N);
  const dirs = [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [-1, -1],
    [1, -1]
  ];

  const toWorld = (gx, gy) => ({
    x: Math.round((gx / (GRID - 1)) * worldW),
    y: Math.round((gy / (GRID - 1)) * worldH)
  });

  const walkChain = (startX, startY, initDx, initDy) => {
    const chain = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    let pdx = initDx;
    let pdy = initDy;

    while (chain.length < 320) {
      let best = null;
      let bestScore = -Infinity;
      const pLen = Math.hypot(pdx, pdy) || 1;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) continue;
        const ni = ny * GRID + nx;
        if (!active[ni] || visited[ni]) continue;
        const dLen = Math.hypot(dx, dy);
        const dirDot = initDx === 0 && initDy === 0 ? 0 : (pdx * dx + pdy * dy) / (pLen * dLen);
        const score = dirDot * 4 + (dLen === 1 ? 0.35 : 0) + Math.min(2, countGrid[ni] * 0.02);
        if (score > bestScore) {
          bestScore = score;
          best = [nx, ny, ni, dx, dy];
        }
      }
      if (!best) break;
      visited[best[2]] = 1;
      pdx = best[3];
      pdy = best[4];
      cx = best[0];
      cy = best[1];
      chain.push([cx, cy]);
    }
    return chain;
  };

  const candidates = [];
  const tolPx = Math.max(4, (worldW / GRID) * 0.95);

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const idx = y * GRID + x;
      if (!active[idx] || visited[idx]) continue;
      visited[idx] = 1;

      const forward = walkChain(x, y, 0, 0);
      let fullCells = forward;
      if (forward.length >= 2) {
        const f1 = forward[1];
        const backward = walkChain(x, y, x - f1[0], y - f1[1]);
        if (backward.length > 1) {
          fullCells = [...backward.slice(1).reverse(), ...forward];
        }
      }
      if (fullCells.length < 2) continue;

      const rawPts = fullCells.map(([gx, gy]) => toWorld(gx, gy));
      const simplified = rdpSimplifyPoints(rawPts, tolPx);
      if (simplified.length < 2) continue;

      let polyLen = 0;
      for (let i = 1; i < simplified.length; i++) {
        polyLen += Math.hypot(simplified[i].x - simplified[i - 1].x, simplified[i].y - simplified[i - 1].y);
      }
      if (polyLen < tolPx * 1.2) continue;
      candidates.push({ points: simplified, polyLen });
    }
  }

  candidates.sort((a, b) => b.polyLen - a.polyLen);
  const kept = candidates.slice(0, maxLines);
  return kept.map((c) => ({
    id: nextId(),
    kind: 'line',
    type: lineType,
    points: c.points,
    props: { smooth: true, skipGradeWarning: true }
  }));
}

function extractPointClusters(countGrid, GRID, worldW, worldH, maxCount) {
  const N = GRID * GRID;
  const visited = new Uint8Array(N);
  const clusters = [];
  const qx = [];
  const qy = [];

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const si = y * GRID + x;
      if (visited[si] || countGrid[si] === 0) continue;
      visited[si] = 1;
      qx.length = 0;
      qy.length = 0;
      qx.push(x);
      qy.push(y);
      let head = 0;
      let sumX = 0;
      let sumY = 0;
      let weight = 0;

      while (head < qx.length) {
        const cx = qx[head];
        const cy = qy[head];
        head++;
        const w = countGrid[cy * GRID + cx];
        sumX += cx * w;
        sumY += cy * w;
        weight += w;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) continue;
            const ni = ny * GRID + nx;
            if (!visited[ni] && countGrid[ni] > 0) {
              visited[ni] = 1;
              qx.push(nx);
              qy.push(ny);
            }
          }
        }
      }

      clusters.push({
        wx: Math.round(((sumX / weight) / (GRID - 1)) * worldW),
        wy: Math.round(((sumY / weight) / (GRID - 1)) * worldH),
        weight
      });
    }
  }

  clusters.sort((a, b) => b.weight - a.weight);
  return clusters.slice(0, maxCount);
}

export async function parseOpenTtdSave(uint8) {
  if (uint8.length < 16) throw new Error('OPENTTD_INVALID');
  const magic = String.fromCharCode(uint8[0], uint8[1], uint8[2], uint8[3]);
  const parser = createOpenTtdStreamParser();

  if (magic === 'OTTS') {
    const dec = new Decompress((chunk) => {
      if (!parser.isFinished()) parser.pushChunk(chunk);
    });
    const compressed = uint8.subarray(8);
    const sliceSize = 1024 * 1024;
    for (let i = 0; i < compressed.length; i += sliceSize) {
      if (parser.isFinished()) break;
      const end = Math.min(compressed.length, i + sliceSize);
      dec.push(compressed.subarray(i, end), end === compressed.length);
    }
  } else if (magic === 'OTTZ') {
    const decompressed = await inflateZlibBytes(uint8.subarray(8));
    parser.pushChunk(decompressed);
  } else if (magic === 'OTTN') {
    parser.pushChunk(uint8.subarray(8));
  } else if (magic === 'OTTX' || magic === 'OTTD') {
    throw new Error('OPENTTD_UNSUPPORTED_COMP');
  } else {
    throw new Error('OPENTTD_INVALID');
  }

  const res = parser.getResult();
  const {
    dimX,
    dimY,
    wmapDone,
    maphDone,
    cellSumH,
    cellCount,
    cellH0Count,
    cellWaterCount,
    cellSeaCount,
    cellRiverCount,
    railCount,
    roadCount,
    houseCount,
    stationCount,
    industryCount,
    maxTileH,
    GRID
  } = res;
  if (!dimX || !dimY || (!wmapDone && !maphDone)) {
    throw new Error('OPENTTD_NO_MAP');
  }

  // Build clean per-cell elevation using majority sea fraction & mean height (prevents Swiss-cheese single-tile puddles)
  const N_CELLS = GRID * GRID;
  const elevGrid = new Float32Array(N_CELLS);
  const heightStep = maxTileH > 20 ? 8 : 12;
  for (let i = 0; i < N_CELLS; i++) {
    const cnt = cellCount[i];
    if (cnt === 0) {
      elevGrid[i] = -8;
      continue;
    }
    const seaTiles = wmapDone ? cellSeaCount[i] : Math.min(cellH0Count[i], cellWaterCount[i]);
    const seaFrac = seaTiles / cnt;
    const avgH = cellSumH[i] / cnt;
    if (seaFrac >= 0.5) {
      elevGrid[i] = -6 - 14 * Math.min(1, (seaFrac - 0.5) * 2);
    } else if (seaFrac > 0.12) {
      const landWeight = 1 - (seaFrac - 0.12) / 0.38;
      elevGrid[i] = Math.max(1, avgH * heightStep) * landWeight - 2 * (1 - landWeight);
    } else {
      elevGrid[i] = Math.max(1.5, avgH * heightStep);
    }
  }

  // 1 OpenTTD tile ~= 25m -> 256=6.4km, 512=12.8km, 4096=102.4km
  const widthKm = Math.min(500, Math.max(1, +(dimX * 0.025).toFixed(1)));
  const heightKm = Math.min(500, Math.max(1, +(dimY * 0.025).toFixed(1)));
  const pxPerKm = BASE_MAX_WORLD / Math.max(widthKm, heightKm);
  const worldW = Math.max(200, Math.round(widthKm * pxPerKm));
  const worldH = Math.max(200, Math.round(heightKm * pxPerKm));

  const extractedFeatures = [];
  let seq = 1;
  const nextId = () => `ottd_${seq++}`;

  const tilesPerAxis = Math.max(1, dimX / GRID);
  const roadMin = dimX >= 1024 ? Math.max(2, Math.floor(tilesPerAxis * 0.45)) : 1;
  const railMin = dimX >= 2048 ? 2 : 1;
  const riverMin = Math.max(2, Math.floor(tilesPerAxis * 0.4));

  // Extract highland rivers first, then arterial roads & main railways sorted by span length across ENTIRE map
  if (wmapDone) {
    extractedFeatures.push(...traceOpenTtdNetwork(cellRiverCount, riverMin, GRID, worldW, worldH, 'river', 140, nextId));
  }
  extractedFeatures.push(...traceOpenTtdNetwork(roadCount, roadMin, GRID, worldW, worldH, 'road_major', 520, nextId));
  extractedFeatures.push(...traceOpenTtdNetwork(railCount, railMin, GRID, worldW, worldH, 'rail_double', 420, nextId));

  // Extract clustered stations & industries across ENTIRE map
  const stationClusters = extractPointClusters(stationCount, GRID, worldW, worldH, 180);
  for (const st of stationClusters) {
    extractedFeatures.push({
      id: nextId(),
      kind: 'point',
      type: 'sym_station',
      x: st.wx,
      y: st.wy,
      props: { label: '', color: '#0052A4', stationStyle: 'rect', rotation: 0 }
    });
  }

  const industryClusters = extractPointClusters(industryCount, GRID, worldW, worldH, 160);
  for (const ind of industryClusters) {
    extractedFeatures.push({
      id: nextId(),
      kind: 'point',
      type: 'sym_factory',
      x: ind.wx,
      y: ind.wy,
      props: { label: '' }
    });
  }

  // Distribute town buildings proportionally across ALL dense urban cells across the full map
  const houseCells = [];
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const cnt = houseCount[gy * GRID + gx];
      if (cnt > 0) houseCells.push({ gx, gy, cnt });
    }
  }
  const maxBuildings = 680;
  const bSize = Math.max(4, Math.min(9, Math.round((worldW / GRID) * 0.72)));
  const bHeight = Math.max(3, Math.round(bSize * 0.75));
  if (houseCells.length > 0) {
    // Spatial-fair pick: sort by density or pick evenly with deterministic hash across whole map
    const step = houseCells.length > maxBuildings ? houseCells.length / maxBuildings : 1;
    // Prefer denser cells inside each stratified slice so towns keep core buildings everywhere
    const placedBuckets = new Set();
    for (let k = 0; k < Math.min(maxBuildings, houseCells.length); k++) {
      const lo = Math.floor(k * step);
      const hi = Math.min(houseCells.length, Math.floor((k + 1) * step) + 1);
      let best = houseCells[lo];
      for (let m = lo + 1; m < hi; m++) {
        if (houseCells[m].cnt > best.cnt) best = houseCells[m];
      }
      const key = `${Math.floor(best.gx / 2)},${Math.floor(best.gy / 2)}`;
      if (houseCells.length > maxBuildings * 1.5 && placedBuckets.has(key)) continue;
      placedBuckets.add(key);
      extractedFeatures.push({
        id: nextId(),
        kind: 'building',
        type: 'building',
        x: Math.round((best.gx / (GRID - 1)) * worldW),
        y: Math.round((best.gy / (GRID - 1)) * worldH),
        w: bSize,
        h: bHeight,
        props: { shape: 'rect', rotation: 0, label: '' }
      });
    }
  }

  return {
    kind: 'openttd',
    label: `OpenTTD (${dimX}×${dimY}, ${magic}) · ${extractedFeatures.length}개 요소`,
    cols: GRID,
    rows: GRID,
    elevGrid,
    features: extractedFeatures,
    suggestedWidthKm: widthKm,
    suggestedHeightKm: heightKm,
    suggestedSeaLevel: 0
  };
}
