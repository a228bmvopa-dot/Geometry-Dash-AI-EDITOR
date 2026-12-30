import {
  type DiscoveredTransitStop,
  type LatLngPoint,
  type TransitRouteInfo,
  haversineDistanceMeters,
  normalizeBusNumber,
} from '../utils/transitLogic';

export interface CompactSpbRoute {
  /** Short route number, e.g. "115А", "11", "54" */
  r: string;
  /** Route long name */
  n: string;
  /** Transport type: bus | trolley | tram | subway */
  t: string;
  /** Typical daytime interval in minutes (from GTFS frequencies.txt) */
  i?: number;
}

export interface CompactSpbStop {
  /** GTFS stop_id */
  i: string;
  /** Stop name */
  n: string;
  /** Latitude */
  a: number;
  /** Longitude */
  o: number;
  /** Transport type */
  t: string;
  /** Array of route_ids */
  r: string[];
}

export interface SpbTransitIndexData {
  routes: Record<string, CompactSpbRoute>;
  stops: CompactSpbStop[];
}

export const SPB_CAMPUS_LOCATIONS: Record<
  string,
  { lat: number; lng: number; name: string; address: string; placeId: string }
> = {
  Ф: {
    lat: 59.86545,
    lng: 30.46482,
    name: 'Площадка «Ф» (Академия машиностроения им. Ж.Я. Котина)',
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
    lat: 59.84995,
    lng: 30.4759,
    name: 'Площадка У-11 (Академия машиностроения им. Ж.Я. Котина)',
    address: 'Прогонная ул., 11, Санкт-Петербург',
    placeId: 'osm-campus-u11',
  },
  'У-7М': {
    lat: 59.89812,
    lng: 30.40945,
    name: 'Площадка У-7М (Академия машиностроения им. Ж.Я. Котина)',
    address: 'ул. Седова, 15, Санкт-Петербург',
    placeId: 'osm-campus-u7m',
  },
};

export function resolveCampusLocationStatic(campusCode?: string | null) {
  const code = (campusCode ?? '').trim().toUpperCase();
  if (code && SPB_CAMPUS_LOCATIONS[code]) {
    return SPB_CAMPUS_LOCATIONS[code];
  }
  if (code.includes('7А') || code.includes('7A')) return SPB_CAMPUS_LOCATIONS['У-7А'];
  if (code.includes('11')) return SPB_CAMPUS_LOCATIONS['У-11'];
  if (code.includes('7М') || code.includes('7M')) return SPB_CAMPUS_LOCATIONS['У-7М'];
  return SPB_CAMPUS_LOCATIONS['Ф'];
}

let cachedIndex: SpbTransitIndexData | null = null;
let loadingPromise: Promise<SpbTransitIndexData | null> | null = null;

export function setPreloadedSpbTransitIndex(data: SpbTransitIndexData | null) {
  cachedIndex = data;
}

export async function loadSpbTransitIndex(): Promise<SpbTransitIndexData | null> {
  if (cachedIndex) return cachedIndex;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  if (!loadingPromise) {
    loadingPromise = fetch('/spb-transit-index.json', { cache: 'force-cache' })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = (await res.json()) as SpbTransitIndexData;
        if (json && Array.isArray(json.stops) && json.routes) {
          cachedIndex = json;
          return json;
        }
        return null;
      })
      .catch(() => null);
  }
  return loadingPromise;
}

export function formatSpbStopName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').replace(/"/g, '«').replace(/«([^«»]+)«/g, '«$1»');
  if (!trimmed) return 'Остановка';
  // Check if mostly ALL CAPS Cyrillic
  const upperLetters = (trimmed.match(/[А-ЯЁ]/g) || []).length;
  const lowerLetters = (trimmed.match(/[а-яё]/g) || []).length;
  if (upperLetters <= lowerLetters) return trimmed;

  const lowerWords = new Set([
    'ул.',
    'пр.',
    'пер.',
    'ш.',
    'наб.',
    'бул.',
    'б-р',
    'пл.',
    'пос.',
    'д.',
    'им.',
    'станция',
    'метро',
    'угол',
    'по',
    'требованию',
    'аллея',
    'проезд',
    'дорога',
    'линия',
    'парк',
    'мост',
    'завод',
    'завода',
    'дома',
    'культуры',
    'имени',
    'музей',
    'истории',
    'округ',
  ]);
  const keepUpper = new Set(['ЖК', 'СПБ', 'Ж.-Д.', 'ТЦ', 'ТРК', 'ДК', 'ГРЭС', 'ТЭЦ', 'НИИ', 'ФГБОУ']);

  const tokens = trimmed.split(' ');
  return tokens
    .map((tok, idx) => {
      const clean = tok.replace(/[«»",]/g, '');
      if (keepUpper.has(clean.toUpperCase())) {
        return tok.toUpperCase();
      }
      const lower = tok.toLowerCase();
      if (idx > 0 && lowerWords.has(lower.replace(/[«»",]/g, ''))) {
        return lower;
      }
      // Title-case word, preserving leading quote «
      return lower.replace(/(^|[«-])([a-zа-яё])/gi, (_, pre: string, ch: string) => `${pre}${ch.toUpperCase()}`);
    })
    .join(' ');
}

function mapVehicleType(raw?: string): TransitRouteInfo['vehicleType'] {
  if (raw === 'tram') return 'tram';
  if (raw === 'trolley' || raw === 'trolleybus') return 'trolleybus';
  if (raw === 'subway') return 'subway';
  if (raw === 'bus') return 'bus';
  return 'other';
}

function buildRouteInfosForStop(
  stop: CompactSpbStop,
  routes: Record<string, CompactSpbRoute>
): TransitRouteInfo[] {
  const map = new Map<string, TransitRouteInfo>();
  for (const rid of stop.r) {
    const meta = routes[rid];
    if (!meta) continue;
    const num = normalizeBusNumber(meta.r);
    if (!num || map.has(num)) continue;
    const prefix =
      meta.t === 'tram'
        ? 'Трамвай'
        : meta.t === 'trolley'
          ? 'Троллейбус'
          : 'Автобус';
    const prettyLong = meta.n ? formatSpbStopName(meta.n) : '';
    map.set(num, {
      routeNumber: num,
      vehicleType: mapVehicleType(meta.t),
      routeName: prettyLong ? `${prefix} № ${num}: ${prettyLong}` : `${prefix} № ${num}`,
      interval: meta.i ? `${meta.i} мин` : undefined,
    });
  }
  return Array.from(map.values());
}

/**
 * Merges coincident stops (e.g., bus & trolley platforms < 38m apart with matching name)
 * so nearby stop lists show distinct boarding points cleanly.
 */
function clusterNearbyStops(stops: DiscoveredTransitStop[]): DiscoveredTransitStop[] {
  const out: DiscoveredTransitStop[] = [];
  for (const st of stops) {
    const stNormName = st.name.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
    const existing = out.find((x) => {
      if (haversineDistanceMeters({ lat: x.lat, lng: x.lng }, { lat: st.lat, lng: st.lng }) > 40) {
        return false;
      }
      const xNorm = x.name.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
      return xNorm === stNormName;
    });
    if (existing) {
      const mergedInfos = [...(existing.routeInfos ?? [])];
      const existingSet = new Set(existing.availableBuses ?? []);
      for (const ri of st.routeInfos ?? []) {
        if (!existingSet.has(ri.routeNumber)) {
          existingSet.add(ri.routeNumber);
          mergedInfos.push(ri);
        }
      }
      existing.routeInfos = mergedInfos;
      existing.availableBuses = Array.from(existingSet);
    } else {
      out.push({
        ...st,
        availableBuses: [...(st.availableBuses ?? [])],
        routeInfos: [...(st.routeInfos ?? [])],
      });
    }
  }
  return out;
}

export function findNearbyStopsInIndex(
  index: SpbTransitIndexData,
  lat: number,
  lng: number,
  limit = 14,
  maxDistanceMeters = 2500
): DiscoveredTransitStop[] {
  const candidates: DiscoveredTransitStop[] = [];
  // Fast bounding pre-filter (~0.025 deg lat/lng) before exact haversine
  for (const st of index.stops) {
    if (Math.abs(st.a - lat) > 0.025 || Math.abs(st.o - lng) > 0.045) continue;
    const dist = haversineDistanceMeters({ lat, lng }, { lat: st.a, lng: st.o });
    if (dist > maxDistanceMeters) continue;
    const routeInfos = buildRouteInfosForStop(st, index.routes);
    if (routeInfos.length === 0) continue;
    candidates.push({
      id: `spb-${st.i}`,
      placeId: `spb-${st.i}`,
      name: formatSpbStopName(st.n),
      address: 'Санкт-Петербург',
      lat: st.a,
      lng: st.o,
      distanceMeters: dist,
      availableBuses: routeInfos.map((r) => r.routeNumber),
      routeInfos,
    });
  }

  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return clusterNearbyStops(candidates).slice(0, limit);
}

/**
 * Returns normalized route number if query looks like a bus/trolley/tram route query
 * (e.g. "115", "115а", "№ 54", "авт 11"), else null.
 */
export function parseRouteNumberQuery(rawQuery: string): string | null {
  const cleaned = rawQuery
    .trim()
    .replace(/^(?:автобус|авт\.?|троллейбус|трамвай|маршрут|№)\s*/i, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) return null;
  if (/^\d{1,3}[А-ЯA-Z]?$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function searchStopsInIndex(
  index: SpbTransitIndexData,
  query: string,
  biasLat: number,
  biasLng: number,
  options?: {
    campusPoint?: LatLngPoint | null;
    limit?: number;
  }
): DiscoveredTransitStop[] {
  const limit = options?.limit ?? 20;
  const routeQuery = parseRouteNumberQuery(query);
  const campusPt = options?.campusPoint ?? null;

  if (routeQuery) {
    // Match exact route number OR same-digit letter variants (e.g. "115" matches "115" and "115А")
    const matchingRouteIds = new Set<string>();
    const exactRouteIds = new Set<string>();
    for (const [rid, meta] of Object.entries(index.routes)) {
      const rNorm = normalizeBusNumber(meta.r);
      if (rNorm === routeQuery) {
        matchingRouteIds.add(rid);
        exactRouteIds.add(rid);
      } else if (
        rNorm.startsWith(routeQuery) &&
        /^[А-ЯA-Z]/.test(rNorm.slice(routeQuery.length))
      ) {
        matchingRouteIds.add(rid);
      }
    }

    if (matchingRouteIds.size === 0) return [];

    const matched: Array<DiscoveredTransitStop & { sortScore: number }> = [];
    for (const st of index.stops) {
      const hasRoute = st.r.some((rid) => matchingRouteIds.has(rid));
      if (!hasRoute) continue;
      const isExact = st.r.some((rid) => exactRouteIds.has(rid));
      const routeInfos = buildRouteInfosForStop(st, index.routes);
      // Put matching route(s) first in availableBuses so badge is immediately visible!
      routeInfos.sort((a, b) => {
        const aMatch = matchingRouteIds.has(
          Object.keys(index.routes).find((id) => normalizeBusNumber(index.routes[id].r) === a.routeNumber) ?? ''
        );
        const bMatch = matchingRouteIds.has(
          Object.keys(index.routes).find((id) => normalizeBusNumber(index.routes[id].r) === b.routeNumber) ?? ''
        );
        const aStarts = a.routeNumber === routeQuery || a.routeNumber.startsWith(routeQuery);
        const bStarts = b.routeNumber === routeQuery || b.routeNumber.startsWith(routeQuery);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        if (aMatch !== bMatch) return aMatch ? -1 : 1;
        return 0;
      });
      const distBias = haversineDistanceMeters({ lat: biasLat, lng: biasLng }, { lat: st.a, lng: st.o });
      const distCampus = campusPt
        ? haversineDistanceMeters(campusPt, { lat: st.a, lng: st.o })
        : distBias;
      // Favor stops closer to the corridor/campus + exact number matches
      const sortScore = (isExact ? 0 : 1200) + Math.min(distBias, distCampus * 1.15);
      matched.push({
        id: `spb-${st.i}`,
        placeId: `spb-${st.i}`,
        name: formatSpbStopName(st.n),
        address: 'Санкт-Петербург',
        lat: st.a,
        lng: st.o,
        distanceMeters: distBias,
        availableBuses: routeInfos.map((r) => r.routeNumber),
        routeInfos,
        sortScore,
      });
    }

    matched.sort((a, b) => a.sortScore - b.sortScore);
    // Dedupe same-name stops within 90m so 28 stops on one route span more distinct stations cleanly
    const deduped: DiscoveredTransitStop[] = [];
    for (const item of matched) {
      const normName = item.name.toLowerCase().replace(/ё/g, 'е');
      const dup = deduped.find(
        (x) =>
          x.name.toLowerCase().replace(/ё/g, 'е') === normName &&
          haversineDistanceMeters({ lat: x.lat, lng: x.lng }, { lat: item.lat, lng: item.lng }) < 110
      );
      if (dup) {
        const merged = new Set([...(dup.availableBuses ?? []), ...(item.availableBuses ?? [])]);
        dup.availableBuses = Array.from(merged);
        continue;
      }
      deduped.push(item);
      if (deduped.length >= limit) break;
    }
    return deduped;
  }

  // Stop name search (words, case-insensitive, ё->е)
  const normQuery = query
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\bостановка\b/g, '')
    .trim();
  const words = normQuery.split(/[\s,]+/).filter((w) => w.length >= 2);
  if (words.length === 0) return [];

  const matched: Array<DiscoveredTransitStop & { score: number }> = [];
  for (const st of index.stops) {
    const normName = st.n.toLowerCase().replace(/ё/g, 'е');
    if (!words.every((w) => normName.includes(w))) continue;
    const distBias = haversineDistanceMeters({ lat: biasLat, lng: biasLng }, { lat: st.a, lng: st.o });
    const startsMatch = normName.startsWith(words[0]) ? -1500 : 0;
    const routeInfos = buildRouteInfosForStop(st, index.routes);
    if (routeInfos.length === 0) continue;
    matched.push({
      id: `spb-${st.i}`,
      placeId: `spb-${st.i}`,
      name: formatSpbStopName(st.n),
      address: 'Санкт-Петербург',
      lat: st.a,
      lng: st.o,
      distanceMeters: distBias,
      availableBuses: routeInfos.map((r) => r.routeNumber),
      routeInfos,
      score: distBias + startsMatch,
    });
  }

  matched.sort((a, b) => a.score - b.score);
  return clusterNearbyStops(matched).slice(0, limit);
}

export function lookupStopRoutesInIndex(
  index: SpbTransitIndexData,
  lat: number,
  lng: number,
  stopName?: string
): TransitRouteInfo[] {
  const normTarget = (stopName ?? '').toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
  const outMap = new Map<string, TransitRouteInfo>();

  for (const st of index.stops) {
    if (Math.abs(st.a - lat) > 0.003 || Math.abs(st.o - lng) > 0.005) continue;
    const dist = haversineDistanceMeters({ lat, lng }, { lat: st.a, lng: st.o });
    const normSt = st.n.toLowerCase().replace(/ё/g, 'е').replace(/["«».,]/g, '').trim();
    const sameName =
      normTarget.length >= 4 &&
      (normSt.includes(normTarget.slice(0, 8)) || normTarget.includes(normSt.slice(0, 8)));

    if (dist <= 45 || (sameName && dist <= 180)) {
      for (const ri of buildRouteInfosForStop(st, index.routes)) {
        if (!outMap.has(ri.routeNumber)) {
          outMap.set(ri.routeNumber, ri);
        }
      }
    }
  }
  return Array.from(outMap.values());
}
