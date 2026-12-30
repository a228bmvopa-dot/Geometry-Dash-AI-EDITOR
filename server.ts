import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import * as XLSX from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.oasis.opendocument.spreadsheet',
]);

const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const STANDARD_BELL_TIMES: Record<number, { startTime: string; endTime: string }> = {
  1: { startTime: '09:00', endTime: '10:30' },
  2: { startTime: '10:40', endTime: '12:10' },
  3: { startTime: '12:40', endTime: '14:10' },
  4: { startTime: '14:30', endTime: '16:00' },
  5: { startTime: '16:20', endTime: '17:50' },
  6: { startTime: '18:00', endTime: '19:30' },
  7: { startTime: '19:40', endTime: '21:10' },
};

interface ParseRequestBody {
  mode?: 'full' | 'override';
  targetDate?: string;
  groupName?: string;
  fileName?: string;
  mimeType?: string;
  base64Data?: string;
  extraNotes?: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeTime(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const match = /(\d{1,2})[:.](\d{2})/.exec(raw.trim());
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const OSM_USER_AGENT = 'DnevnikDZ/1.0 (student transit tracker)';

function haversineMetersServer(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const CAMPUS_PRESETS: Record<
  string,
  { lat: number; lng: number; name: string; address: string; placeId: string }
> = {
  Ф: {
    lat: 59.862172,
    lng: 30.461406,
    name: 'Академия машиностроения им. Ж.Я. Котина (ФБФО)',
    address: 'ул. Бабушкина, 119, Санкт-Петербург',
    placeId: 'osm-campus-f',
  },
  'У-7А': {
    lat: 59.850826,
    lng: 30.475025,
    name: 'Площадка У-7А (Академия машиностроения им. Ж.Я. Котина)',
    address: 'Прогонная ул., 7, Санкт-Петербург',
    placeId: 'osm-campus-u7a',
  },
  'У-11': {
    lat: 59.850585,
    lng: 30.472394,
    name: 'Площадка У-11 (Академия машиностроения им. Ж.Я. Котина)',
    address: 'Прогонная ул., 11, Санкт-Петербург',
    placeId: 'osm-campus-u11',
  },
  'У-7М': {
    lat: 59.896485,
    lng: 30.408323,
    name: 'Площадка У-7М (Академия машиностроения им. Ж.Я. Котина)',
    address: 'ул. Седова, 15, Санкт-Петербург',
    placeId: 'osm-campus-u7m',
  },
};

function resolveCampusCoordinates(campusCode: string | null | undefined) {
  const code = (campusCode ?? '').trim();
  if (code && CAMPUS_PRESETS[code]) {
    return CAMPUS_PRESETS[code];
  }
  return CAMPUS_PRESETS['Ф'];
}

function normalizeBusNumServer(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '').replace(/^№/, '');
}

interface OsmRouteMeta {
  routeNumber: string;
  vehicleType: 'bus' | 'trolleybus' | 'tram' | 'subway' | 'other';
  routeName: string;
  interval?: string;
}

interface OsmAreaStop {
  id: string;
  placeId: string;
  osmNodeId: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  availableBuses: string[];
  routeInfos: OsmRouteMeta[];
}

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  members?: Array<{ type: string; ref: number; role?: string }>;
}

interface CompactSpbRouteServer {
  r: string;
  n: string;
  t: string;
  i?: number;
}

interface CompactSpbStopServer {
  i: string;
  n: string;
  a: number;
  o: number;
  t: string;
  r: string[];
}

interface SpbTransitIndexServer {
  routes: Record<string, CompactSpbRouteServer>;
  stops: CompactSpbStopServer[];
}

function formatSpbStopNameServer(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').replace(/"/g, '«').replace(/«([^«»]+)«/g, '«$1»');
  if (!trimmed) return 'Остановка';
  const upperLetters = (trimmed.match(/[А-ЯЁ]/g) || []).length;
  const lowerLetters = (trimmed.match(/[а-яё]/g) || []).length;
  if (upperLetters <= lowerLetters) return trimmed;
  const lowerWords = new Set([
    'ул.', 'пр.', 'пер.', 'ш.', 'наб.', 'бул.', 'б-р', 'пл.', 'пос.', 'д.', 'им.',
    'станция', 'метро', 'угол', 'по', 'требованию', 'аллея', 'проезд', 'дорога',
    'линия', 'парк', 'мост', 'завод', 'завода', 'дома', 'культуры', 'имени',
    'музей', 'истории', 'округ',
  ]);
  const keepUpper = new Set(['ЖК', 'СПБ', 'Ж.-Д.', 'ТЦ', 'ТРК', 'ДК', 'ГРЭС', 'ТЭЦ', 'НИИ', 'ФГБОУ']);
  return trimmed
    .split(' ')
    .map((tok, idx) => {
      const clean = tok.replace(/[«»",]/g, '');
      if (keepUpper.has(clean.toUpperCase())) return tok.toUpperCase();
      const lower = tok.toLowerCase();
      if (idx > 0 && lowerWords.has(lower.replace(/[«»",]/g, ''))) return lower;
      return lower.replace(/(^|[«-])([a-zа-яё])/gi, (_, pre: string, ch: string) => `${pre}${ch.toUpperCase()}`);
    })
    .join(' ');
}

function buildRouteInfosServer(
  stop: CompactSpbStopServer,
  routes: Record<string, CompactSpbRouteServer>
): OsmRouteMeta[] {
  const map = new Map<string, OsmRouteMeta>();
  for (const rid of stop.r) {
    const meta = routes[rid];
    if (!meta) continue;
    const num = normalizeBusNumServer(meta.r);
    if (!num || map.has(num)) continue;
    const vType = normalizeVehicleType(meta.t === 'trolley' ? 'trolleybus' : meta.t);
    const prefix = vType === 'tram' ? 'Трамвай' : vType === 'trolleybus' ? 'Троллейбус' : 'Автобус';
    const prettyLong = meta.n ? formatSpbStopNameServer(meta.n) : '';
    map.set(num, {
      routeNumber: num,
      vehicleType: vType,
      routeName: prettyLong ? `${prefix} № ${num}: ${prettyLong}` : `${prefix} № ${num}`,
      interval: meta.i ? `${meta.i} мин` : undefined,
    });
  }
  return Array.from(map.values());
}

function parseRouteNumberQueryServer(rawQuery: string): string | null {
  const cleaned = rawQuery
    .trim()
    .replace(/^(?:автобус|авт\.?|троллейбус|трамвай|маршрут|№)\s*/i, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) return null;
  return /^\d{1,3}[А-ЯA-Z]?$/.test(cleaned) ? cleaned : null;
}

function findNearbyStopsInServerIndex(
  index: SpbTransitIndexServer,
  lat: number,
  lng: number,
  limit = 16,
  maxDistanceMeters = 2400
) {
  const candidates: Array<{
    id: string;
    placeId: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    distanceMeters: number;
    availableBuses: string[];
    routeInfos: OsmRouteMeta[];
  }> = [];
  for (const st of index.stops) {
    if (Math.abs(st.a - lat) > 0.025 || Math.abs(st.o - lng) > 0.045) continue;
    const dist = haversineMetersServer(lat, lng, st.a, st.o);
    if (dist > maxDistanceMeters) continue;
    const routeInfos = buildRouteInfosServer(st, index.routes);
    if (routeInfos.length === 0) continue;
    candidates.push({
      id: `spb-${st.i}`,
      placeId: `spb-${st.i}`,
      name: formatSpbStopNameServer(st.n),
      address: 'Санкт-Петербург',
      lat: st.a,
      lng: st.o,
      distanceMeters: dist,
      availableBuses: routeInfos.map((r) => r.routeNumber),
      routeInfos,
    });
  }
  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
  const out: typeof candidates = [];
  for (const st of candidates) {
    const stNorm = st.name.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
    const existing = out.find(
      (x) =>
        haversineMetersServer(x.lat, x.lng, st.lat, st.lng) <= 40 &&
        x.name.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim() === stNorm
    );
    if (existing) {
      const seen = new Set(existing.availableBuses);
      for (const ri of st.routeInfos) {
        if (!seen.has(ri.routeNumber)) {
          seen.add(ri.routeNumber);
          existing.routeInfos.push(ri);
        }
      }
      existing.availableBuses = Array.from(seen);
    } else {
      out.push(st);
      if (out.length >= limit) break;
    }
  }
  return out;
}

function searchStopsInServerIndex(
  index: SpbTransitIndexServer,
  query: string,
  biasLat: number,
  biasLng: number,
  limit = 18
) {
  const routeQuery = parseRouteNumberQueryServer(query);
  if (routeQuery) {
    const matchingRouteIds = new Set<string>();
    for (const [rid, meta] of Object.entries(index.routes)) {
      const rNorm = normalizeBusNumServer(meta.r);
      if (rNorm === routeQuery || (rNorm.startsWith(routeQuery) && /^[А-ЯA-Z]/.test(rNorm.slice(routeQuery.length)))) {
        matchingRouteIds.add(rid);
      }
    }
    if (matchingRouteIds.size === 0) return [];
    const matched = [];
    for (const st of index.stops) {
      if (!st.r.some((rid) => matchingRouteIds.has(rid))) continue;
      const routeInfos = buildRouteInfosServer(st, index.routes);
      matched.push({
        id: `spb-${st.i}`,
        placeId: `spb-${st.i}`,
        name: formatSpbStopNameServer(st.n),
        address: 'Санкт-Петербург',
        lat: st.a,
        lng: st.o,
        distanceMeters: haversineMetersServer(biasLat, biasLng, st.a, st.o),
        availableBuses: routeInfos.map((r) => r.routeNumber),
        routeInfos,
      });
    }
    matched.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return matched.slice(0, limit);
  }
  const words = query.trim().toLowerCase().replace(/ё/g, 'е').split(/[\s,]+/).filter((w) => w.length >= 2);
  if (words.length === 0) return [];
  const matched = [];
  for (const st of index.stops) {
    const norm = st.n.toLowerCase().replace(/ё/g, 'е');
    if (!words.every((w) => norm.includes(w))) continue;
    const routeInfos = buildRouteInfosServer(st, index.routes);
    if (routeInfos.length === 0) continue;
    matched.push({
      id: `spb-${st.i}`,
      placeId: `spb-${st.i}`,
      name: formatSpbStopNameServer(st.n),
      address: 'Санкт-Петербург',
      lat: st.a,
      lng: st.o,
      distanceMeters: haversineMetersServer(biasLat, biasLng, st.a, st.o),
      availableBuses: routeInfos.map((r) => r.routeNumber),
      routeInfos,
    });
  }
  matched.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return matched.slice(0, limit);
}

function lookupStopRoutesInServerIndex(
  index: SpbTransitIndexServer,
  lat: number,
  lng: number,
  stopName?: string
): OsmRouteMeta[] {
  const normTarget = (stopName ?? '').toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
  const outMap = new Map<string, OsmRouteMeta>();
  for (const st of index.stops) {
    if (Math.abs(st.a - lat) > 0.003 || Math.abs(st.o - lng) > 0.005) continue;
    const dist = haversineMetersServer(lat, lng, st.a, st.o);
    const normSt = st.n.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
    const sameName =
      normTarget.length >= 4 &&
      (normSt.includes(normTarget.slice(0, 8)) || normTarget.includes(normSt.slice(0, 8)));
    if (dist <= 45 || (sameName && dist <= 180)) {
      for (const ri of buildRouteInfosServer(st, index.routes)) {
        if (!outMap.has(ri.routeNumber)) outMap.set(ri.routeNumber, ri);
      }
    }
  }
  return Array.from(outMap.values());
}

const osmAreaCache = new Map<
  string,
  { timestamp: number; stops: Omit<OsmAreaStop, 'distanceMeters'>[] }
>();

function normalizeVehicleType(raw?: string): OsmRouteMeta['vehicleType'] {
  if (raw === 'bus') return 'bus';
  if (raw === 'trolleybus') return 'trolleybus';
  if (raw === 'tram') return 'tram';
  if (raw === 'subway') return 'subway';
  return 'other';
}

async function fetchOsmStopsAndRoutes(
  lat: number,
  lng: number,
  dLat = 0.004,
  dLng = 0.0068
): Promise<OsmAreaStop[]> {
  const cellKey = `${lat.toFixed(3)},${lng.toFixed(3)},${dLat.toFixed(4)}`;
  const cached = osmAreaCache.get(cellKey);
  if (cached && Date.now() - cached.timestamp < 5 * 60_000) {
    return cached.stops
      .map((s) => ({
        ...s,
        distanceMeters: haversineMetersServer(lat, lng, s.lat, s.lng),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }

  const bbox = `${(lng - dLng).toFixed(5)},${(lat - dLat).toFixed(5)},${(lng + dLng).toFixed(5)},${(lat + dLat).toFixed(5)}`;
  const resp = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`, {
    headers: {
      'User-Agent': OSM_USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8500),
  });

  if (!resp.ok) {
    if (dLat > 0.0025) {
      return fetchOsmStopsAndRoutes(lat, lng, 0.0022, 0.0038);
    }
    throw new Error(`OpenStreetMap returned ${resp.status}`);
  }

  const json = (await resp.json()) as { elements?: OsmElement[] };
  const els = json.elements ?? [];

  const rawStopNodes = els.filter(
    (e) =>
      e.type === 'node' &&
      typeof e.lat === 'number' &&
      typeof e.lon === 'number' &&
      e.tags &&
      (e.tags.highway === 'bus_stop' ||
        e.tags.public_transport === 'platform' ||
        e.tags.railway === 'tram_stop')
  );

  const routeRelations = els.filter(
    (e) =>
      e.type === 'relation' &&
      e.tags?.type === 'route' &&
      (e.tags.route === 'bus' ||
        e.tags.route === 'trolleybus' ||
        e.tags.route === 'tram') &&
      e.tags.ref
  );

  const routesByNodeId = new Map<number, OsmRouteMeta[]>();
  for (const rel of routeRelations) {
    const refNorm = normalizeBusNumServer(rel.tags?.ref ?? '');
    if (!refNorm) continue;
    const meta: OsmRouteMeta = {
      routeNumber: refNorm,
      vehicleType: normalizeVehicleType(rel.tags?.route),
      routeName:
        rel.tags?.name?.trim() ||
        [rel.tags?.from, rel.tags?.to].filter(Boolean).join(' → ') ||
        `Маршрут ${refNorm}`,
      interval: rel.tags?.interval?.trim() || undefined,
    };

    for (const member of rel.members ?? []) {
      if (member.type !== 'node') continue;
      const list = routesByNodeId.get(member.ref) ?? [];
      if (!list.some((x) => x.routeNumber === meta.routeNumber && x.routeName === meta.routeName)) {
        list.push(meta);
      }
      routesByNodeId.set(member.ref, list);
    }
  }

  const parsedStops: Omit<OsmAreaStop, 'distanceMeters'>[] = rawStopNodes
    .filter((n) => Boolean(n.tags?.name?.trim()))
    .map((node) => {
      const sName = node.tags!.name!.trim();
      const sLat = node.lat!;
      const sLng = node.lon!;
      const streetHint = node.tags?.['addr:street'] || node.tags?.description || 'Санкт-Петербург';

      const directRoutes = routesByNodeId.get(node.id) ?? [];
      const refTagBuses = (node.tags?.route_ref ?? '')
        .split(/[;,]/)
        .map((r) => normalizeBusNumServer(r))
        .filter(Boolean);

      const routeInfoMap = new Map<string, OsmRouteMeta>();
      for (const rm of directRoutes) {
        if (!routeInfoMap.has(rm.routeNumber)) {
          routeInfoMap.set(rm.routeNumber, rm);
        }
      }
      for (const b of refTagBuses) {
        if (!routeInfoMap.has(b)) {
          routeInfoMap.set(b, {
            routeNumber: b,
            vehicleType: node.tags?.tram === 'yes' ? 'tram' : 'bus',
            routeName: `Маршрут № ${b}`,
          });
        }
      }

      const routeInfos = Array.from(routeInfoMap.values());
      return {
        id: `osm-node-${node.id}`,
        placeId: `osm-node-${node.id}`,
        osmNodeId: node.id,
        name: sName,
        address: streetHint,
        lat: sLat,
        lng: sLng,
        availableBuses: routeInfos.map((r) => r.routeNumber),
        routeInfos,
      };
    });

  osmAreaCache.set(cellKey, { timestamp: Date.now(), stops: parsedStops });

  return parsedStops
    .map((s) => ({
      ...s,
      distanceMeters: haversineMetersServer(lat, lng, s.lat, s.lng),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  function readAppVersionMeta(): {
    version: string;
    tag: string;
    releaseDate: string;
    changelog: string[];
  } {
    try {
      const migPath = path.resolve(__dirname, 'src', 'utils', 'storageMigration.ts');
      const src = fs.readFileSync(migPath, 'utf8');
      const verMatch = src.match(/export const APP_VERSION = '([^']+)'/);
      const dateMatch = src.match(/export const APP_RELEASE_DATE = '([^']+)'/);
      const logMatch = src.match(/export const APP_CHANGELOG: string\[\] = \[([\s\S]*?)\];/);
      const version = verMatch?.[1]?.trim() || '1.8.0';
      const releaseDate = dateMatch?.[1]?.trim() || '2026-12-23';
      const changelog: string[] = [];
      if (logMatch?.[1]) {
        const lineRe = /'((?:\\'|[^'])*)'/g;
        let m: RegExpExecArray | null;
        while ((m = lineRe.exec(logMatch[1])) !== null && changelog.length < 5) {
          changelog.push(m[1].replace(/\\'/g, "'"));
        }
      }
      return {
        version,
        tag: `v${version}`,
        releaseDate,
        changelog,
      };
    } catch {
      return {
        version: '1.8.0',
        tag: 'v1.8.0',
        releaseDate: '2026-12-23',
        changelog: [],
      };
    }
  }

  const appVersionMeta = readAppVersionMeta();
  const SERVER_APP_VERSION = appVersionMeta.version;
  const SERVER_APP_VERSION_TAG = appVersionMeta.tag;
  const SERVER_RELEASE_DATE = appVersionMeta.releaseDate;
  const SERVER_CHANGELOG = appVersionMeta.changelog;

  app.get('/api/download-apk', (_req: Request, res: Response) => {
    const folderApkPath = path.resolve(__dirname, 'апк', 'dnevnik-dz.apk');
    const legacyApkPath = path.resolve(__dirname, 'public', 'downloads', 'dnevnik-dz.apk');
    const apkPath = fs.existsSync(folderApkPath) ? folderApkPath : legacyApkPath;
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({ error: 'APK-файл ещё не собран.' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dnevnik-dz-${SERVER_APP_VERSION_TAG}.apk"`
    );
    res.sendFile(apkPath);
  });

  app.get('/api/download-extension', (_req: Request, res: Response) => {
    const extPath = path.resolve(__dirname, 'расширение', 'dnevnik-dz-extension.zip');
    if (!fs.existsSync(extPath)) {
      res.status(404).json({ error: 'Архив расширения ещё не собран.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dnevnik-dz-extension-${SERVER_APP_VERSION_TAG}.zip"`
    );
    res.sendFile(extPath);
  });

  app.get('/api/download-build-rust', (_req: Request, res: Response) => {
    const batPath = path.resolve(__dirname, 'build-rust.bat');
    if (!fs.existsSync(batPath)) {
      res.status(404).json({ error: 'Файл build-rust.bat не найден.' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="build-rust.bat"');
    res.sendFile(batPath);
  });

  app.get('/api/download-prompt', (_req: Request, res: Response) => {
    const promptPath = path.resolve(__dirname, 'APP_ARCHITECTURE_PROMPT.txt');
    if (!fs.existsSync(promptPath)) {
      res.status(404).json({ error: 'Файл APP_ARCHITECTURE_PROMPT.txt не найден.' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="APP_ARCHITECTURE_PROMPT.txt"');
    res.sendFile(promptPath);
  });

  const EXE_DOWNLOAD_CANDIDATES: Record<string, { fileName: string; candidates: string[] }> = {
    setup: {
      fileName: `DnevnikDZ-Setup-${SERVER_APP_VERSION_TAG}.exe`,
      candidates: [`DnevnikDZ-Setup-${SERVER_APP_VERSION_TAG}.exe`, 'DnevnikDZ-Setup.exe'],
    },
  };
  const EXE_CHUNK_SIZE = 4 * 1024 * 1024;
  const EXE_MAX_CHUNK_SIZE = 8 * 1024 * 1024;
  interface CachedExeMeta {
    fileName: string;
    filePath: string;
    size: number;
    mtimeMs: number;
    sha256: string;
    etag: string;
    lastModified: string;
  }
  const exeMetaCache = new Map<string, CachedExeMeta>();

  async function getExeMeta(variantRaw: string): Promise<CachedExeMeta | null> {
    const entry = EXE_DOWNLOAD_CANDIDATES[variantRaw.toLowerCase()];
    if (!entry) return null;
    let filePath: string | null = null;
    let stat: fs.Stats | null = null;
    for (const candidateName of entry.candidates) {
      const candidatePath = path.resolve(__dirname, 'exe', candidateName);
      try {
        const s = await fs.promises.stat(candidatePath);
        if (s.isFile()) {
          filePath = candidatePath;
          stat = s;
          break;
        }
      } catch {
        // try next candidate
      }
    }
    if (!filePath || !stat) {
      exeMetaCache.delete(entry.fileName);
      return null;
    }

    const cached = exeMetaCache.get(entry.fileName);
    if (
      cached &&
      cached.filePath === filePath &&
      cached.size === stat.size &&
      cached.mtimeMs === stat.mtimeMs
    ) {
      return cached;
    }

    const sha256 = await new Promise<string>((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath!);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });

    const meta: CachedExeMeta = {
      fileName: entry.fileName,
      filePath,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      sha256,
      etag: `"${sha256.slice(0, 32)}"`,
      lastModified: stat.mtime.toUTCString(),
    };
    exeMetaCache.set(entry.fileName, meta);
    return meta;
  }

  function resolveExeMetaOrError(req: Request, res: Response): Promise<CachedExeMeta | null> {
    const variant = String(req.params.variant || '').toLowerCase();
    if (!EXE_DOWNLOAD_CANDIDATES[variant]) {
      res.status(404).json({ error: 'Файл не найден.' });
      return Promise.resolve(null);
    }
    return getExeMeta(variant).then((meta) => {
      if (!meta) {
        res.status(404).json({ error: 'EXE-файл ещё не собран.' });
        return null;
      }
      return meta;
    });
  }

  app.get('/api/app-version', async (_req: Request, res: Response) => {
    try {
      const setupMeta = await getExeMeta('setup');
      const folderApkPath = path.resolve(__dirname, 'апк', 'dnevnik-dz.apk');
      const legacyApkPath = path.resolve(__dirname, 'public', 'downloads', 'dnevnik-dz.apk');
      const apkPath = fs.existsSync(folderApkPath) ? folderApkPath : legacyApkPath;
      let apkSize: number | null = null;
      if (fs.existsSync(apkPath)) {
        try {
          apkSize = fs.statSync(apkPath).size;
        } catch {
          apkSize = null;
        }
      }
      const extPath = path.resolve(__dirname, 'расширение', 'dnevnik-dz-extension.zip');
      let extSize: number | null = null;
      if (fs.existsSync(extPath)) {
        try {
          extSize = fs.statSync(extPath).size;
        } catch {
          extSize = null;
        }
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        version: SERVER_APP_VERSION,
        tag: SERVER_APP_VERSION_TAG,
        releaseDate: SERVER_RELEASE_DATE,
        changelog: SERVER_CHANGELOG,
        downloads: {
          setup: setupMeta
            ? {
                fileName: setupMeta.fileName,
                size: setupMeta.size,
                sha256: setupMeta.sha256,
              }
            : null,
          apk:
            apkSize !== null
              ? {
                  fileName: `dnevnik-dz-${SERVER_APP_VERSION_TAG}.apk`,
                  size: apkSize,
                }
              : null,
          extension:
            extSize !== null
              ? {
                  fileName: `dnevnik-dz-extension-${SERVER_APP_VERSION_TAG}.zip`,
                  size: extSize,
                }
              : null,
        },
      });
    } catch (error) {
      console.error('app-version error:', error);
      res.status(500).json({ error: 'Не удалось получить информацию о версии.' });
    }
  });

  app.get('/api/download-exe/:variant/info', async (req: Request, res: Response) => {
    try {
      const meta = await resolveExeMetaOrError(req, res);
      if (!meta) return;
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        fileName: meta.fileName,
        size: meta.size,
        chunkSize: EXE_CHUNK_SIZE,
        sha256: meta.sha256,
      });
    } catch (error) {
      console.error('EXE info error:', error);
      res.status(500).json({ error: 'Не удалось прочитать файл.' });
    }
  });

  app.get('/api/download-exe/:variant/chunk', async (req: Request, res: Response) => {
    try {
      const meta = await resolveExeMetaOrError(req, res);
      if (!meta) return;

      const startRaw = String(req.query.start ?? '');
      const endRaw = String(req.query.end ?? '');
      if (!/^\d+$/.test(startRaw) || !/^\d+$/.test(endRaw)) {
        res.status(400).json({ error: 'Укажите корректные параметры start и end.' });
        return;
      }

      const start = Number(startRaw);
      const end = Number(endRaw);
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 0 ||
        end < start ||
        end >= meta.size ||
        end - start + 1 > EXE_MAX_CHUNK_SIZE
      ) {
        res.status(416).json({ error: 'Недопустимый диапазон байт.' });
        return;
      }

      const length = end - start + 1;
      res.status(200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Accept-Ranges', 'none');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('ETag', meta.etag);

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(meta.filePath, { start, end });
      req.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.on('error', (err) => {
        console.error('EXE chunk stream error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Ошибка чтения файла.' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch (error) {
      console.error('EXE chunk error:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Ошибка чтения фрагмента.' });
      }
    }
  });

  app.get('/api/download-exe/:variant', async (req: Request, res: Response) => {
    try {
      const meta = await resolveExeMetaOrError(req, res);
      if (!meta) return;

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${meta.fileName}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('ETag', meta.etag);
      res.setHeader('Last-Modified', meta.lastModified);
      res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      res.setHeader('X-Accel-Buffering', 'no');

      let rangeHeader = req.headers.range;
      const ifRange = req.headers['if-range'];
      if (rangeHeader && typeof ifRange === 'string') {
        const matchesEtag = ifRange === meta.etag || ifRange === `W/${meta.etag}`;
        const matchesDate = Date.parse(ifRange) === Date.parse(meta.lastModified);
        if (!matchesEtag && !matchesDate) {
          rangeHeader = undefined;
        }
      }

      let start = 0;
      let end = meta.size - 1;
      let isPartial = false;

      if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (!match || (match[1] === '' && match[2] === '')) {
          res.setHeader('Content-Range', `bytes */${meta.size}`);
          res.status(416).end();
          return;
        }
        if (match[1] === '') {
          const suffix = Number(match[2]);
          if (!Number.isSafeInteger(suffix) || suffix <= 0) {
            res.setHeader('Content-Range', `bytes */${meta.size}`);
            res.status(416).end();
            return;
          }
          start = Math.max(0, meta.size - suffix);
          end = meta.size - 1;
        } else {
          start = Number(match[1]);
          end = match[2] === '' ? meta.size - 1 : Number(match[2]);
        }

        if (
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          start < 0 ||
          start >= meta.size ||
          end < start
        ) {
          res.setHeader('Content-Range', `bytes */${meta.size}`);
          res.status(416).end();
          return;
        }
        end = Math.min(end, meta.size - 1);
        isPartial = true;
      }

      const contentLength = end - start + 1;
      res.status(isPartial ? 206 : 200);
      res.setHeader('Content-Length', String(contentLength));
      if (isPartial) {
        res.setHeader('Content-Range', `bytes ${start}-${end}/${meta.size}`);
      }

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(meta.filePath, { start, end });
      req.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.on('error', (err) => {
        console.error('EXE stream error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Ошибка передачи файла.' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch (error) {
      console.error('EXE download error:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Не удалось скачать файл.' });
      }
    }
  });

  let serverSpbIndex: SpbTransitIndexServer | null = null;
  try {
    const idxPath = path.resolve(__dirname, 'public', 'spb-transit-index.json');
    if (fs.existsSync(idxPath)) {
      serverSpbIndex = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as SpbTransitIndexServer;
    }
  } catch {
    serverSpbIndex = null;
  }

  // Nearby Bus, Trolleybus & Tram Stops + Serving Route Numbers (0ms from SPb index, OSM fallback outside SPb)
  app.get('/api/transit/nearby-stops', async (req: Request, res: Response) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({ error: 'Укажите корректные координаты lat и lng.' });
        return;
      }

      if (serverSpbIndex) {
        const local = findNearbyStopsInServerIndex(serverSpbIndex, lat, lng, 16, 2400);
        if (local.length > 0) {
          res.json({ stops: local });
          return;
        }
      }

      const stops = await fetchOsmStopsAndRoutes(lat, lng);
      const limited = stops.slice(0, 16);
      res.json({ stops: limited });
    } catch (error) {
      console.error('OSM nearby stops error:', error);
      res.status(502).json({ error: 'Не удалось получить остановки OpenStreetMap.' });
    }
  });

  // Free OpenStreetMap Photon + Nominatim Place / Stop Search
  app.get('/api/transit/search-place', async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 1) {
        res.status(400).json({ error: 'Введите поисковый запрос.' });
        return;
      }

      const biasLat = Number(req.query.lat);
      const biasLng = Number(req.query.lng);
      const lat = Number.isFinite(biasLat) ? biasLat : 59.9311;
      const lng = Number.isFinite(biasLng) ? biasLng : 30.3609;
      const stopsOnly = req.query.stopsOnly === '1';

      if (stopsOnly && serverSpbIndex) {
        const routeMatch = parseRouteNumberQueryServer(q);
        const indexHits = searchStopsInServerIndex(serverSpbIndex, q, lat, lng, 18);
        if (routeMatch || indexHits.length >= 4) {
          res.json({ places: indexHits });
          return;
        }
      }

      if (q.length < 2) {
        res.json({ places: [] });
        return;
      }

      let places: Array<{
        id: string;
        placeId: string;
        name: string;
        address: string;
        lat: number;
        lng: number;
        availableBuses?: string[];
      }> = [];

      if (places.length === 0) {
        const tags = stopsOnly
          ? '&osm_tag=highway:bus_stop&osm_tag=railway:tram_stop&osm_tag=public_transport:platform'
          : '';
        const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lng}&bbox=29.7,59.65,30.85,60.18&limit=8${tags}`;
        const phResp = await fetch(photonUrl, {
          headers: { 'User-Agent': OSM_USER_AGENT },
          signal: AbortSignal.timeout(4000),
        });
        if (phResp.ok) {
          const phJson = (await phResp.json()) as {
            features?: Array<{
              geometry?: { coordinates?: [number, number] };
              properties?: {
                osm_id?: number;
                name?: string;
                street?: string;
                housenumber?: string;
                district?: string;
                city?: string;
              };
            }>;
          };
          places = (phJson.features ?? [])
            .filter(
              (f) =>
                Array.isArray(f.geometry?.coordinates) &&
                f.geometry!.coordinates!.length >= 2
            )
            .map((f, idx) => {
              const p = f.properties ?? {};
              const streetLine = [p.street, p.housenumber].filter(Boolean).join(', ');
              const title = p.name?.trim() || streetLine || 'Выбранная точка';
              const addr = [streetLine !== title ? streetLine : '', p.district, p.city]
                .filter(Boolean)
                .join(', ');
              return {
                id: `photon-${p.osm_id ?? idx}`,
                placeId: `photon-${p.osm_id ?? idx}`,
                name: title,
                address: addr || title,
                lat: f.geometry!.coordinates![1],
                lng: f.geometry!.coordinates![0],
              };
            });
        }
      }

      if (places.length === 0) {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&accept-language=ru&countrycodes=ru`;
        const nomResp = await fetch(nomUrl, {
          headers: { 'User-Agent': OSM_USER_AGENT },
          signal: AbortSignal.timeout(6000),
        });
        if (nomResp.ok) {
          const nomData = (await nomResp.json()) as Array<{
            osm_id?: number;
            name?: string;
            display_name?: string;
            lat?: string;
            lon?: string;
          }>;
          places = nomData
            .filter((x) => x.lat && x.lon)
            .map((x, idx) => ({
              id: `nom-${x.osm_id ?? idx}`,
              placeId: `nom-${x.osm_id ?? idx}`,
              name: x.name?.trim() || x.display_name?.split(',')[0]?.trim() || q,
              address: x.display_name?.trim() || '',
              lat: Number(x.lat),
              lng: Number(x.lon),
            }));
        }
      }

      res.json({ places });
    } catch (error) {
      console.error('OSM search place error:', error);
      res.status(502).json({ error: 'Не удалось выполнить поиск по карте.' });
    }
  });

  // Free Nominatim Reverse Geocoding
  app.get('/api/transit/reverse-geocode', async (req: Request, res: Response) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({ error: 'Некорректные координаты.' });
        return;
      }

      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ru`;
      const resp = await fetch(nomUrl, {
        headers: { 'User-Agent': OSM_USER_AGENT },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          display_name?: string;
          name?: string;
          osm_id?: number;
        };
        const label = json.name?.trim() || json.display_name?.split(',').slice(0, 3).join(', ').trim();
        if (label) {
          res.json({
            address: label,
            placeId: json.osm_id ? `osm-${json.osm_id}` : undefined,
          });
          return;
        }
      }

      res.json({ address: `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
    } catch {
      res.json({ address: 'Выбранная точка на карте' });
    }
  });

  // Resolved academy campus coordinates (free, cached)
  app.get('/api/transit/campus-location', (req: Request, res: Response) => {
    const campusCode = typeof req.query.campusCode === 'string' ? req.query.campusCode : '';
    const resolved = resolveCampusCoordinates(campusCode);
    res.json(resolved);
  });

  // Free OpenStreetMap routes at stop + OSRM road corridor polyline to campus
  app.post('/api/transit/arrivals', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        stopId?: string;
        stopName?: string;
        stopLat?: number;
        stopLng?: number;
        campusCode?: string | null;
        selectedBuses?: string[];
      };

      const stopLat = Number(body.stopLat);
      const stopLng = Number(body.stopLng);
      const stopName = typeof body.stopName === 'string' ? body.stopName.trim() : 'Остановка';
      const campusCode = typeof body.campusCode === 'string' ? body.campusCode.trim() : null;

      if (!Number.isFinite(stopLat) || !Number.isFinite(stopLng)) {
        res.status(400).json({ error: 'Координаты остановки не указаны.' });
        return;
      }

      const campusTarget = resolveCampusCoordinates(campusCode);

      const indexRouteInfos = serverSpbIndex
        ? lookupStopRoutesInServerIndex(serverSpbIndex, stopLat, stopLng, stopName)
        : [];

      const [nearbyOsmStops, osrmResult] = await Promise.all([
        indexRouteInfos.length > 0
          ? Promise.resolve([] as OsmAreaStop[])
          : fetchOsmStopsAndRoutes(stopLat, stopLng, 0.0022, 0.0038).catch(
              () => [] as OsmAreaStop[]
            ),
        fetch(
          `https://router.project-osrm.org/route/v1/driving/${stopLng},${stopLat};${campusTarget.lng},${campusTarget.lat}?overview=full&geometries=polyline`,
          {
            headers: { 'User-Agent': OSM_USER_AGENT },
            signal: AbortSignal.timeout(4500),
          }
        )
          .then(async (r) => {
            if (!r.ok) return null;
            return (await r.json()) as {
              routes?: Array<{ geometry?: string; duration?: number }>;
            };
          })
          .catch(() => null),
      ]);

      const routeInfoMap = new Map<string, OsmRouteMeta>();
      for (const ri of indexRouteInfos) {
        if (!routeInfoMap.has(ri.routeNumber)) {
          routeInfoMap.set(ri.routeNumber, ri);
        }
      }
      for (const st of nearbyOsmStops) {
        const sameName =
          stopName &&
          st.name.toLowerCase().includes(stopName.toLowerCase().slice(0, 8));
        if (st.distanceMeters <= 45 || (sameName && st.distanceMeters <= 160)) {
          for (const ri of st.routeInfos) {
            if (!routeInfoMap.has(ri.routeNumber)) {
              routeInfoMap.set(ri.routeNumber, ri);
            }
          }
        }
      }

      const routeInfos = Array.from(routeInfoMap.values());
      const availableBuses = routeInfos.map((r) => r.routeNumber);
      const arrivals = routeInfos.map((ri) => ({
        routeNumber: ri.routeNumber,
        headsign: ri.routeName,
        stopName,
        departureTimeIso: '',
        departureTimeText: '—',
        minutesUntil: -1,
        routeName: ri.routeName,
        interval: ri.interval,
        source: 'osm_route' as const,
      }));

      const routePolylines: Array<{
        routeNumber: string;
        encodedPolyline: string;
        color?: string;
      }> = [];
      const osrmRoute = osrmResult?.routes?.[0];
      if (osrmRoute?.geometry) {
        routePolylines.push({
          routeNumber: 'PATH',
          encodedPolyline: osrmRoute.geometry,
          color: '#1d4ed8',
        });
      }

      const estimatedRideMinutes =
        typeof osrmRoute?.duration === 'number' && Number.isFinite(osrmRoute.duration)
          ? Math.max(1, Math.round(osrmRoute.duration / 60))
          : undefined;

      res.json({
        stopId: body.stopId || '',
        stopName,
        campusCode: campusCode || null,
        campusName: campusTarget.name,
        campusLocation: {
          lat: campusTarget.lat,
          lng: campusTarget.lng,
        },
        arrivals,
        availableBuses,
        routeInfos,
        estimatedRideMinutes,
        routePolylines,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('OSM transit route lookup error:', error);
      res.status(502).json({
        error: 'Не удалось загрузить маршруты для остановки.',
      });
    }
  });

  app.post('/api/schedule/parse', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as ParseRequestBody;
      const mode = body.mode === 'override' ? 'override' : 'full';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
      const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
      const targetDate = typeof body.targetDate === 'string' ? body.targetDate.trim() : '';
      const groupName = typeof body.groupName === 'string' && body.groupName.trim() ? body.groupName.trim() : 'ТМ 425';
      const extraNotes = typeof body.extraNotes === 'string' ? body.extraNotes.trim() : '';

      if (!base64Data) {
        res.status(400).json({ error: 'Файл не передан. Выберите фото, PDF или текстовый файл расписания.' });
        return;
      }

      const lowerName = (body.fileName ?? '').toLowerCase();
      const isExcelPayload =
        mimeType.includes('spreadsheetml') ||
        mimeType.includes('ms-excel') ||
        mimeType.includes('opendocument.spreadsheet') ||
        /\.(xlsx|xls|xlsm|ods)$/.test(lowerName);

      if (!ALLOWED_MIME_TYPES.has(mimeType) && !isExcelPayload) {
        res.status(400).json({
          error: `Неподдерживаемый формат файла (${mimeType || 'неизвестен'}). Загрузите фото (PNG/JPG/WEBP), PDF, Excel (.xlsx/.xls) или текст.`,
        });
        return;
      }

      if (mode === 'override' && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        res.status(400).json({ error: 'Укажите корректную дату (ГГГГ-ММ-ДД) для корректировки расписания.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(500).json({
          error: 'Ключ GEMINI_API_KEY не задан на сервере. Укажите его в Settings > Secrets, чтобы распознавать фото, PDF и Excel.',
        });
        return;
      }

      let filePart: { inlineData: { mimeType: string; data: string } } | { text: string };
      if (isExcelPayload) {
        const workbook = XLSX.read(Buffer.from(base64Data, 'base64'), { type: 'buffer' });
        const sheetTexts: string[] = [];
        for (const sheetName of workbook.SheetNames) {
          const sheet = workbook.Sheets[sheetName];
          if (!sheet) continue;
          const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
            header: 1,
            defval: '',
            blankrows: false,
          });
          const lines = rows
            .map((r) => r.map((c) => String(c ?? '').replace(/\r?\n+/g, ' ').trim()))
            .filter((cells) => cells.some((c) => c.length > 0))
            .map((cells) => cells.join(' | '));
          if (lines.length > 0) {
            sheetTexts.push(`=== Лист: ${sheetName} ===\n${lines.join('\n')}`);
          }
        }
        filePart = {
          text: `Содержимое Excel-таблицы (${body.fileName || 'schedule.xlsx'}):\n${sheetTexts.join('\n\n')}`,
        };
      } else {
        filePart = {
          inlineData: {
            mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
            data: base64Data,
          },
        };
      }

      if (mode === 'full') {
        const promptText = [
          `Распознай расписание занятий (школы, гимназии, лицея, колледжа, академии или вуза) из этого файла для класса/группы "${groupName}".`,
          'В файле или Excel-таблице может быть произвольная разметка: по дням (Пн–Сб/Вс), по столбцам или строкам, для одного класса/группы или нескольких. Извлеки ТОЛЬКО уроки/пары, относящиеся к "' + groupName + '" (или единственное расписание, если группа/класс одна).',
          'Верни JSON со списком дней недели (ключи: mon, tue, wed, thu, fri, sat, sun), а также при наличии в шапке дат недели укажи weekStart (ГГГГ-ММ-ДД) и weekEnd (ГГГГ-ММ-ДД).',
          'Для каждого занятия укажи: pairNumber (номер урока или пары от 1 до 9), startTime (ЧЧ:ММ — если не указано, оставь пустым), endTime (ЧЧ:ММ — если не указано, оставь пустым), subject (название предмета), rawRoom (кабинет и/или корпус как в файле, например "407 Ф", "213 У-7А", "каб. 12", "Д"), teacher (ФИО преподавателя/учителя).',
          extraNotes ? `Дополнительное пояснение пользователя: ${extraNotes}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts: [filePart, { text: promptText }] },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                weekStart: { type: Type.STRING },
                weekEnd: { type: Type.STRING },
                days: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      weekday: {
                        type: Type.STRING,
                        description: 'One of: mon, tue, wed, thu, fri, sat, sun',
                      },
                      lessons: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            pairNumber: { type: Type.INTEGER },
                            startTime: { type: Type.STRING },
                            endTime: { type: Type.STRING },
                            subject: { type: Type.STRING },
                            rawRoom: { type: Type.STRING },
                            teacher: { type: Type.STRING },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = JSON.parse(response.text ?? '{}') as {
          weekStart?: string;
          weekEnd?: string;
          days?: Array<{
            weekday?: string;
            lessons?: Array<{
              pairNumber?: number;
              startTime?: string;
              endTime?: string;
              subject?: string;
              rawRoom?: string;
              teacher?: string;
            }>;
          }>;
        };

        const schedule: Record<string, Array<{
          id: string;
          pairNumber?: number;
          startTime: string;
          endTime: string;
          subject: string;
          rawRoom: string;
          teacher?: string;
        }>> = {
          mon: [],
          tue: [],
          wed: [],
          thu: [],
          fri: [],
          sat: [],
          sun: [],
        };

        for (const dayObj of parsed.days ?? []) {
          const key = WEEKDAY_KEYS.includes((dayObj.weekday ?? '').toLowerCase() as typeof WEEKDAY_KEYS[number])
            ? (dayObj.weekday!.toLowerCase())
            : 'mon';
          const lessons = (dayObj.lessons ?? [])
            .filter((l) => typeof l.subject === 'string' && l.subject.trim().length > 0)
            .map((l, idx) => {
              const pNum = typeof l.pairNumber === 'number' && l.pairNumber >= 1 && l.pairNumber <= 7
                ? l.pairNumber
                : idx + 1;
              const defaultBell = STANDARD_BELL_TIMES[pNum] ?? { startTime: '09:00', endTime: '10:30' };
              return {
                id: `${key}-${Date.now()}-${idx}`,
                pairNumber: pNum,
                startTime: sanitizeTime(l.startTime, defaultBell.startTime),
                endTime: sanitizeTime(l.endTime, defaultBell.endTime),
                subject: l.subject!.trim(),
                rawRoom: typeof l.rawRoom === 'string' && l.rawRoom.trim() ? l.rawRoom.trim() : '—',
                teacher: typeof l.teacher === 'string' && l.teacher.trim() ? l.teacher.trim() : undefined,
              };
            });
          schedule[key] = lessons;
        }

        const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
        const weekStart =
          typeof parsed.weekStart === 'string' && isoRegex.test(parsed.weekStart.trim())
            ? parsed.weekStart.trim()
            : undefined;
        const weekEnd =
          typeof parsed.weekEnd === 'string' && isoRegex.test(parsed.weekEnd.trim())
            ? parsed.weekEnd.trim()
            : undefined;

        res.json({ mode: 'full', groupName, weekStart, weekEnd, schedule });
        return;
      }

      // mode === 'override'
      const overridePrompt = [
        `Распознай из файла изменения / сокращённое расписание звонков и пар для группы "${groupName}" на дату ${targetDate}.`,
        'Если в файле даны только новые времена звонков (например, 1 пара 09:00-10:00, 2 пара 10:10-11:10), верни lessons с этими startTime и endTime, а если указаны и предметы/кабинеты — верни их тоже (если предмет не указан, оставь subject пустой строкой, чтобы подставились предметы из основного расписания).',
        extraNotes ? `Пояснение пользователя: ${extraNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts: [filePart, { text: overridePrompt }] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              bellTimesOnly: { type: Type.BOOLEAN },
              lessons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lessonNumber: { type: Type.INTEGER },
                    startTime: { type: Type.STRING },
                    endTime: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    rawRoom: { type: Type.STRING },
                    teacher: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(response.text ?? '{}') as {
        label?: string;
        bellTimesOnly?: boolean;
        lessons?: Array<{
          lessonNumber?: number;
          startTime?: string;
          endTime?: string;
          subject?: string;
          rawRoom?: string;
          teacher?: string;
        }>;
      };

      res.json({
        mode: 'override',
        targetDate,
        label: parsed.label?.trim() || 'Изменённое расписание',
        bellTimesOnly: Boolean(parsed.bellTimesOnly),
        lessons: (parsed.lessons ?? []).map((l, idx) => ({
          id: `ovr-${targetDate}-${Date.now()}-${idx}`,
          lessonNumber: typeof l.lessonNumber === 'number' ? l.lessonNumber : idx + 1,
          startTime: sanitizeTime(l.startTime, '09:00'),
          endTime: sanitizeTime(l.endTime, '10:00'),
          subject: typeof l.subject === 'string' ? l.subject.trim() : '',
          rawRoom: typeof l.rawRoom === 'string' ? l.rawRoom.trim() : '',
          teacher: typeof l.teacher === 'string' && l.teacher.trim() ? l.teacher.trim() : undefined,
        })),
      });
    } catch (error) {
      console.error('Schedule parse error:', error);
      const message =
        error instanceof Error ? error.message : 'Не удалось распознать расписание.';
      res.status(502).json({
        error: `Ошибка распознавания расписания: ${message}`,
      });
    }
  });

  // DeepSeek now opens directly as a regular browser window/tab just like Gemini, Claude, and ChatGPT.
  // Local AI models connect directly from the user's PC/device (Ollama, LM Studio, llama.cpp, vLLM).


  app.post('/api/ai/command', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { prompt?: unknown; context?: unknown };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : '';
    const context = typeof body.context === 'string' ? body.context.trim().slice(0, 24000) : '';
    if (!prompt) {
      res.status(400).json({ error: 'Введите запрос для нейросети.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Серверный ключ GEMINI_API_KEY не задан. Вы можете скопировать инструкцию выше, отправить её в DeepSeek/Gemini/Claude/ChatGPT и вставить ответ вручную.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: [
                  context || 'Ты помощник приложения «Дневник ДЗ». Если пользователь просит изменить данные, верни JSON-массив команд в блоке ```dnevnik-action```.',
                  '',
                  `Запрос пользователя: ${prompt}`,
                ].join('\n'),
              },
            ],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 1500,
        },
      });
      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini вернул пустой ответ. Попробуйте переформулировать запрос.' });
        return;
      }
      res.json({ reply });
    } catch (error) {
      const rawErr = error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown error';
      const safeErr = rawErr.replace(/AIza[A-Za-z0-9_-]+/g, 'AIza***').slice(0, 140);
      console.error('[ai-command] failed:', safeErr);
      res.status(502).json({ error: 'Не удалось получить ответ от Gemini. Попробуйте ещё раз чуть позже.' });
    }
  });

  // --- Editor snapshot auth & safe file persistence (AI_EDITOR_CHANGES.md) ---
  const EDITOR_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
  const EDITOR_AUTH_WINDOW_MS = 5 * 60 * 1000;
  const EDITOR_AUTH_MAX_ATTEMPTS = 15;
  const editorAdminTokens = new Map<string, number>();
  const editorAuthAttempts = new Map<string, { count: number; resetAt: number }>();

  function getConfiguredAdminPasscodeSha256(): string | null {
    const envHash = process.env.ADMIN_PASSCODE_SHA256?.trim().toLowerCase();
    if (envHash && /^[0-9a-f]{64}$/.test(envHash)) {
      return envHash;
    }
    const envPlain = process.env.ADMIN_PASSCODE?.trim();
    if (envPlain) {
      return crypto.createHash('sha256').update(envPlain, 'utf8').digest('hex');
    }
    // Fallback: read the existing non-plaintext SHA-256 digest from src/utils/changelogLogic.ts
    try {
      const logicPath = path.resolve(__dirname, 'src/utils/changelogLogic.ts');
      const content = fs.readFileSync(logicPath, 'utf8');
      const match = /const\s+ADMIN_PASSCODE_SHA256\s*=\s*['"]([0-9a-f]{64})['"]/i.exec(content);
      return match ? match[1].toLowerCase() : null;
    } catch {
      return null;
    }
  }

  function safeHexEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
    } catch {
      return false;
    }
  }

  function pruneExpiredEditorTokens(now: number): void {
    for (const [token, exp] of editorAdminTokens.entries()) {
      if (exp <= now) editorAdminTokens.delete(token);
    }
    if (editorAdminTokens.size > 100) {
      const entries = Array.from(editorAdminTokens.entries()).sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < entries.length - 50; i += 1) {
        editorAdminTokens.delete(entries[i][0]);
      }
    }
  }

  function isValidEditorBearerToken(authHeader: string | undefined): boolean {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const provided = authHeader.slice(7).trim();
    if (!/^[0-9a-f]{64}$/.test(provided)) return false;
    const now = Date.now();
    pruneExpiredEditorTokens(now);
    for (const [stored, exp] of editorAdminTokens.entries()) {
      if (exp > now && safeHexEqual(provided, stored)) {
        return true;
      }
    }
    return false;
  }

  app.post('/api/editor-snapshot/auth', (req: Request, res: Response) => {
    const now = Date.now();
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const bucket = editorAuthAttempts.get(clientIp);
    if (bucket && bucket.resetAt > now) {
      if (bucket.count >= EDITOR_AUTH_MAX_ATTEMPTS) {
        res.status(429).json({ error: 'Слишком много попыток. Повторите через несколько минут.' });
        return;
      }
      bucket.count += 1;
    } else {
      editorAuthAttempts.set(clientIp, { count: 1, resetAt: now + EDITOR_AUTH_WINDOW_MS });
    }

    const body = (req.body ?? {}) as { passcode?: unknown };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode || passcode.length > 256) {
      res.status(400).json({ error: 'Введите пароль администратора.' });
      return;
    }

    const expectedSha = getConfiguredAdminPasscodeSha256();
    if (!expectedSha) {
      res.status(503).json({ error: 'Проверка пароля не настроена на сервере.' });
      return;
    }

    const actualSha = crypto.createHash('sha256').update(passcode, 'utf8').digest('hex');
    if (!safeHexEqual(actualSha, expectedSha)) {
      res.status(403).json({ error: 'Неверный пароль администратора.' });
      return;
    }

    editorAuthAttempts.delete(clientIp);
    pruneExpiredEditorTokens(now);
    const token = crypto.randomBytes(32).toString('hex');
    editorAdminTokens.set(token, now + EDITOR_TOKEN_TTL_MS);
    res.json({ token, expiresInMs: EDITOR_TOKEN_TTL_MS });
  });

  app.post('/api/editor-snapshot', (req: Request, res: Response) => {
    if (!isValidEditorBearerToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Требуется подтверждённый пароль администратора.' });
      return;
    }

    const body = (req.body ?? {}) as { markdown?: unknown; cards?: unknown };
    const markdown = typeof body.markdown === 'string' ? body.markdown : '';
    const cards = Array.isArray(body.cards) ? body.cards : null;

    if (!markdown.trim() || markdown.length > 200_000) {
      res.status(400).json({ error: 'Некорректный размер или пустой текст файла сохранения.' });
      return;
    }
    if (!cards || cards.length > 500) {
      res.status(400).json({ error: 'Некорректный список карточек изменений.' });
      return;
    }

    try {
      const baseDir = path.resolve(__dirname);
      const fileName = 'AI_EDITOR_CHANGES.md';
      const targetPath = path.resolve(baseDir, fileName);
      if (!targetPath.startsWith(baseDir + path.sep)) {
        res.status(400).json({ error: 'Недопустимый путь сохранения.' });
        return;
      }
      const nextBlock = markdown.trim();
      let finalContent = nextBlock + '\n';
      if (fs.existsSync(targetPath)) {
        const existing = fs.readFileSync(targetPath, 'utf8').trim();
        if (existing.length > 0) {
          finalContent = `${existing}\n\n---\n\n${nextBlock}\n`;
        }
      }
      if (finalContent.length > 1_000_000) {
        res.status(413).json({ error: 'Файл AI_EDITOR_CHANGES.md превысил 1 МБ. Очистите старые записи.' });
        return;
      }
      fs.writeFileSync(targetPath, finalContent, 'utf8');
      res.json({ ok: true, fileName, savedAt: new Date().toISOString() });
    } catch {
      res.status(500).json({ error: 'Не удалось записать файл AI_EDITOR_CHANGES.md.' });
    }
  });

  if (!isProd) {
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    decline() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
