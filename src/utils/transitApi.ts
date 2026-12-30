import {
  loadSpbTransitIndex,
  findNearbyStopsInIndex,
  lookupStopRoutesInIndex,
  parseRouteNumberQuery,
  resolveCampusLocationStatic,
  searchStopsInIndex,
} from '../data/spbTransitIndex';
import {
  type BusArrivalEstimate,
  type DiscoveredTransitStop,
  type LatLngPoint,
  type StopArrivalsSnapshot,
  type TransitStopConfig,
  haversineDistanceMeters,
} from './transitLogic';

export interface PlaceSearchResult {
  id: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  availableBuses?: string[];
  distanceMeters?: number;
}

const addressCache = new Map<string, PlaceSearchResult[]>();
const stopSearchCache = new Map<string, PlaceSearchResult[]>();
const osrmCache = new Map<string, { encodedPolyline?: string; estimatedRideMinutes?: number }>();
const reverseCache = new Map<string, { address: string; placeId?: string }>();

export function isStandaloneMobileWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const proto = window.location.protocol;
  return (
    host === 'appassets.androidplatform.net' ||
    proto === 'app:' ||
    proto === 'file:' ||
    proto === 'capacitor:'
  );
}

function formatDistanceLabel(meters?: number): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '';
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded} м`;
  return `${(rounded / 1000).toFixed(1)} км`;
}

export { formatDistanceLabel };

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    district?: string;
    city?: string;
  };
}

async function queryPhotonPlaces(
  q: string,
  lat: number,
  lng: number,
  options?: { stopsOnly?: boolean }
): Promise<PlaceSearchResult[]> {
  const tags = options?.stopsOnly
    ? '&osm_tag=highway:bus_stop&osm_tag=railway:tram_stop&osm_tag=public_transport:platform'
    : '';
  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}` +
    `&lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}` +
    `&bbox=29.7,59.65,30.85,60.18&limit=10${tags}`;

  const resp = await fetch(url, { signal: AbortSignal.timeout(3800) });
  if (!resp.ok) return [];
  const ct = resp.headers.get('content-type') || '';
  if (!ct.includes('json')) return [];
  const json = (await resp.json()) as { features?: PhotonFeature[] };

  const mapped = (json.features ?? [])
    .filter((f) => Array.isArray(f.geometry?.coordinates) && f.geometry!.coordinates!.length >= 2)
    .map((f, idx) => {
      const p = f.properties ?? {};
      const streetLine = [p.street, p.housenumber].filter(Boolean).join(', ');
      const title = p.name?.trim() || streetLine || 'Выбранная точка';
      const addr = [streetLine && streetLine !== title ? streetLine : '', p.district, p.city]
        .filter(Boolean)
        .join(', ');
      const ptLat = f.geometry!.coordinates![1];
      const ptLng = f.geometry!.coordinates![0];
      const isAddress =
        p.type === 'house' || p.type === 'street' || p.osm_key === 'building' || !p.name;
      return {
        id: `photon-${p.osm_id ?? idx}-${ptLat.toFixed(4)}`,
        placeId: `photon-${p.osm_id ?? idx}`,
        name: title,
        address: addr || title,
        lat: ptLat,
        lng: ptLng,
        _rank: isAddress ? 0 : 1,
      };
    });

  if (!options?.stopsOnly) {
    mapped.sort((a, b) => a._rank - b._rank);
  }
  return mapped.map(({ _rank: _ignored, ...rest }) => rest);
}

async function queryNominatimSearch(
  q: string,
  stopsOnly = false
): Promise<PlaceSearchResult[]> {
  const fullQ = /санкт-петербург|петербург|спб/i.test(q) ? q : `${q}, Санкт-Петербург`;
  const url =
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fullQ)}` +
    `&format=json&limit=8&accept-language=ru&countrycodes=ru&viewbox=29.7,60.18,30.85,59.65&bounded=1`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!resp.ok) return [];
  const data = (await resp.json()) as Array<{
    osm_id?: number;
    class?: string;
    type?: string;
    name?: string;
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;

  const filtered = stopsOnly
    ? data.filter(
        (d) =>
          d.class === 'highway' ||
          d.class === 'railway' ||
          d.class === 'public_transport'
      )
    : data;
  const list = filtered.length > 0 ? filtered : data;

  return list
    .filter((x) => x.lat && x.lon)
    .map((x, idx) => ({
      id: `nom-${x.osm_id ?? idx}`,
      placeId: `nom-${x.osm_id ?? idx}`,
      name: x.name?.trim() || x.display_name?.split(',')[0]?.trim() || q,
      address: x.display_name?.split(',').slice(0, 4).join(', ').trim() || '',
      lat: Number(x.lat),
      lng: Number(x.lon),
    }));
}

/**
 * Fast address search (~120–350ms, works both on web and inside standalone Android APK).
 */
export async function searchAddressFast(
  rawQuery: string,
  biasLat: number,
  biasLng: number
): Promise<PlaceSearchResult[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];
  const cacheKey = `${q.toLowerCase()}|${biasLat.toFixed(2)},${biasLng.toFixed(2)}`;
  const cached = addressCache.get(cacheKey);
  if (cached) return cached;

  // Query Photon directly (very fast, CORS-enabled) with Nominatim backup if empty
  let places = await queryPhotonPlaces(q, biasLat, biasLng).catch(() => [] as PlaceSearchResult[]);

  if (places.length === 0) {
    places = await queryNominatimSearch(q, false).catch(() => [] as PlaceSearchResult[]);
  }

  if (places.length === 0 && !isStandaloneMobileWebView()) {
    try {
      const res = await fetch(
        `/api/transit/search-place?q=${encodeURIComponent(q)}&lat=${biasLat}&lng=${biasLng}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.places)) places = data.places;
      }
    } catch {
      // ignore
    }
  }

  if (places.length > 0) {
    addressCache.set(cacheKey, places);
  }
  return places;
}

/**
 * Fast stop & bus-route search (supports BOTH stop/metro names AND bus numbers like "115", "115А", "11").
 */
export async function searchStopsAndRoutesFast(
  rawQuery: string,
  biasLat: number,
  biasLng: number,
  campusPoint?: LatLngPoint | null
): Promise<PlaceSearchResult[]> {
  const q = rawQuery.trim();
  if (q.length < 1) return [];

  const routeNum = parseRouteNumberQuery(q);
  const index = await loadSpbTransitIndex();

  // Route number query (e.g., "115", "115А", "11") -> 0ms instant lookup across all 8,761 SPb stops!
  if (routeNum && index) {
    const routeStops = searchStopsInIndex(index, routeNum, biasLat, biasLng, {
      campusPoint,
      limit: 20,
    });
    return routeStops.map((s) => ({
      id: s.id,
      placeId: s.placeId,
      name: s.name,
      address: `${formatDistanceLabel(s.distanceMeters)} · ${s.address}`,
      lat: s.lat,
      lng: s.lng,
      availableBuses: s.availableBuses,
      distanceMeters: s.distanceMeters,
    }));
  }

  if (q.length < 2) return [];

  const cacheKey = `${q.toLowerCase()}|${biasLat.toFixed(2)},${biasLng.toFixed(2)}`;
  const cached = stopSearchCache.get(cacheKey);
  if (cached) return cached;

  const out: PlaceSearchResult[] = [];
  const pushUnique = (item: PlaceSearchResult) => {
    const dup = out.some(
      (x) =>
        x.placeId === item.placeId ||
        (Math.abs(x.lat - item.lat) < 0.00035 &&
          Math.abs(x.lng - item.lng) < 0.00035 &&
          x.name.toLowerCase() === item.name.toLowerCase())
    );
    if (!dup) out.push(item);
  };

  // 1. 0ms local SPb stop index search
  if (index) {
    const idxMatches = searchStopsInIndex(index, q, biasLat, biasLng, {
      campusPoint,
      limit: 12,
    });
    for (const st of idxMatches) {
      pushUnique({
        id: st.id,
        placeId: st.placeId,
        name: st.name,
        address: st.address,
        lat: st.lat,
        lng: st.lng,
        availableBuses: st.availableBuses,
        distanceMeters: st.distanceMeters,
      });
    }
  }

  // 2. If few direct stop-name hits (e.g. searching a metro/district/street like "Пролетарская" or "Котина"),
  // query Photon stops + Photon place in parallel (~150ms) and attach nearby real SPb stops from index!
  if (out.length < 6) {
    const [photonStops, photonGeneral] = await Promise.all([
      queryPhotonPlaces(q, biasLat, biasLng, { stopsOnly: true }).catch(
        () => [] as PlaceSearchResult[]
      ),
      out.length === 0
        ? queryPhotonPlaces(q, biasLat, biasLng, { stopsOnly: false }).catch(
            () => [] as PlaceSearchResult[]
          )
        : Promise.resolve([] as PlaceSearchResult[]),
    ]);

    for (const ps of photonStops) {
      if (index) {
        const nearbyRoutes = lookupStopRoutesInIndex(index, ps.lat, ps.lng, ps.name);
        if (nearbyRoutes.length > 0) {
          ps.availableBuses = nearbyRoutes.map((r) => r.routeNumber);
        }
      }
      ps.distanceMeters = haversineDistanceMeters({ lat: biasLat, lng: biasLng }, { lat: ps.lat, lng: ps.lng });
      pushUnique(ps);
    }

    // If user typed a place/metro/street name (e.g., "Дыбенко" / "Будапештская 74"), show stops right near that place!
    if (photonGeneral.length > 0 && index) {
      const anchor = photonGeneral[0];
      const anchorStops = findNearbyStopsInIndex(index, anchor.lat, anchor.lng, 8, 900);
      for (const st of anchorStops) {
        pushUnique({
          id: st.id,
          placeId: st.placeId,
          name: st.name,
          address: `рядом с «${anchor.name}»`,
          lat: st.lat,
          lng: st.lng,
          availableBuses: st.availableBuses,
          distanceMeters: haversineDistanceMeters(
            { lat: biasLat, lng: biasLng },
            { lat: st.lat, lng: st.lng }
          ),
        });
      }
    }
  }

  const finalResults = out.slice(0, 16);
  if (finalResults.length > 0) {
    stopSearchCache.set(cacheKey, finalResults);
  }
  return finalResults;
}

/**
 * Discovers nearby public transit stops around (lat, lng).
 * Instant 0ms across all of Saint Petersburg via bundled ORGP GTFS index;
 * falls back to backend /api/transit/nearby-stops if outside SPb.
 */
export async function discoverNearbyStopsFast(
  lat: number,
  lng: number,
  limit = 14
): Promise<DiscoveredTransitStop[]> {
  const index = await loadSpbTransitIndex();
  if (index) {
    const localStops = findNearbyStopsInIndex(index, lat, lng, limit, 2200);
    if (localStops.length > 0) {
      return localStops;
    }
  }

  if (!isStandaloneMobileWebView()) {
    try {
      const res = await fetch(
        `/api/transit/nearby-stops?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.stops)) {
          return data.stops as DiscoveredTransitStop[];
        }
      }
    } catch {
      // fall through
    }
  }

  return [];
}

export async function reverseGeocodeFast(
  lat: number,
  lng: number
): Promise<{ address: string; placeId?: string }> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = reverseCache.get(key);
  if (cached) return cached;

  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ru`;
    const resp = await fetch(nomUrl, { signal: AbortSignal.timeout(3800) });
    if (resp.ok) {
      const json = (await resp.json()) as {
        display_name?: string;
        name?: string;
        osm_id?: number;
      };
      const label =
        json.name?.trim() ||
        json.display_name?.split(',').slice(0, 3).join(', ').trim();
      if (label) {
        const result = {
          address: label,
          placeId: json.osm_id ? `osm-${json.osm_id}` : undefined,
        };
        reverseCache.set(key, result);
        return result;
      }
    }
  } catch {
    // fallback below
  }

  return { address: `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
}

export async function fetchStopSnapshotFast(
  stop: TransitStopConfig,
  campusCode: string | null
): Promise<StopArrivalsSnapshot> {
  const campusTarget = resolveCampusLocationStatic(campusCode);
  const index = await loadSpbTransitIndex();

  let routeInfos = index
    ? lookupStopRoutesInIndex(index, stop.lat, stop.lng, stop.name)
    : [];

  // Fetch OSRM driving route polyline & ride duration directly (cached, CORS-enabled)
  const osrmKey = `${stop.lng.toFixed(4)},${stop.lat.toFixed(4)}->${campusTarget.lng.toFixed(4)},${campusTarget.lat.toFixed(4)}`;
  let osrmData = osrmCache.get(osrmKey);
  if (!osrmData) {
    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${stop.lng},${stop.lat};${campusTarget.lng},${campusTarget.lat}?overview=full&geometries=polyline`;
      const resp = await fetch(osrmUrl, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const json = (await resp.json()) as {
          routes?: Array<{ geometry?: string; duration?: number }>;
        };
        const r0 = json.routes?.[0];
        osrmData = {
          encodedPolyline: r0?.geometry,
          estimatedRideMinutes:
            typeof r0?.duration === 'number' && Number.isFinite(r0.duration)
              ? Math.max(1, Math.round(r0.duration / 60))
              : undefined,
        };
        osrmCache.set(osrmKey, osrmData);
      }
    } catch {
      osrmData = {};
    }
  }

  // If routeInfos not found in SPb index (e.g., outside SPb) and running on web server, try backend fallback
  if (routeInfos.length === 0 && !isStandaloneMobileWebView()) {
    try {
      const res = await fetch('/api/transit/arrivals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stopId: stop.id,
          stopName: stop.name,
          stopLat: stop.lat,
          stopLng: stop.lng,
          campusCode,
          selectedBuses: stop.selectedBuses,
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const snap = (await res.json()) as StopArrivalsSnapshot;
        if (snap.routeInfos?.length) routeInfos = snap.routeInfos;
      }
    } catch {
      // keep index fallback
    }
  }

  const availableBuses = routeInfos.map((r) => r.routeNumber);
  const arrivals: BusArrivalEstimate[] = routeInfos.map((ri) => ({
    routeNumber: ri.routeNumber,
    headsign: ri.routeName,
    stopName: stop.name,
    departureTimeIso: '',
    departureTimeText: '—',
    minutesUntil: -1,
    routeName: ri.routeName,
    interval: ri.interval,
    source: 'osm_route',
  }));

  const routePolylines = osrmData?.encodedPolyline
    ? [
        {
          routeNumber: 'PATH',
          encodedPolyline: osrmData.encodedPolyline,
          color: '#1d4ed8',
        },
      ]
    : [];

  return {
    stopId: stop.id,
    stopName: stop.name,
    campusCode: campusCode || null,
    campusName: campusTarget.name,
    campusLocation: {
      lat: campusTarget.lat,
      lng: campusTarget.lng,
    },
    arrivals,
    availableBuses,
    routeInfos,
    estimatedRideMinutes: osrmData?.estimatedRideMinutes,
    routePolylines,
    fetchedAt: new Date().toISOString(),
  };
}
