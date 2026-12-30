export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface UserLocationSetting {
  lat: number;
  lng: number;
  address: string;
  placeId?: string;
}

export interface InstitutionLocationSetting {
  lat: number;
  lng: number;
  address: string;
  name?: string;
  placeId?: string;
}

export interface TransitStopConfig {
  id: string;
  name: string;
  address?: string;
  placeId?: string;
  lat: number;
  lng: number;
  selectedBuses: string[];
  availableBuses?: string[];
  /** Minutes after leaving home (or leaving previous stop) when tracker switches automatically to this stop if live GPS isn't available */
  switchAfterMinutes: number;
}

export interface TransitRouteInfo {
  routeNumber: string;
  vehicleType: 'bus' | 'trolleybus' | 'tram' | 'subway' | 'other';
  routeName: string;
  interval?: string;
}

export interface BusArrivalEstimate {
  routeNumber: string;
  headsign: string;
  stopName: string;
  departureTimeIso: string;
  departureTimeText: string;
  arrivalTimeAtCampusText?: string;
  minutesUntil: number;
  lineColor?: string;
  polyline?: string;
  vehiclePosition?: LatLngPoint | null;
  routeName?: string;
  interval?: string;
  source: 'live_schedule' | 'osm_route' | 'no_upcoming' | 'google_routes';
}

export interface StopArrivalsSnapshot {
  stopId: string;
  stopName: string;
  campusCode: string | null;
  campusName: string;
  campusLocation?: LatLngPoint;
  arrivals: BusArrivalEstimate[];
  availableBuses: string[];
  routeInfos?: TransitRouteInfo[];
  estimatedRideMinutes?: number;
  routePolylines: Array<{
    routeNumber: string;
    encodedPolyline: string;
    color?: string;
  }>;
  fetchedAt: string;
}

export interface DiscoveredTransitStop {
  id: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  availableBuses?: string[];
  routeInfos?: TransitRouteInfo[];
}

export function buildYandexStopUrl(lat: number, lng: number, stopName?: string): string {
  const ll = `${lng.toFixed(6)},${lat.toFixed(6)}`;
  const text = stopName ? `&text=${encodeURIComponent(`остановка ${stopName}`)}` : '';
  return `https://yandex.ru/maps/?ll=${ll}&z=17${text}`;
}

export function buildTwoGisStopUrl(lat: number, lng: number): string {
  return `https://2gis.ru/spb/geo/${lng.toFixed(6)},${lat.toFixed(6)}?m=${lng.toFixed(6)}%2C${lat.toFixed(6)}%2F17`;
}

export const SPB_DEFAULT_CENTER: LatLngPoint = {
  lat: 59.911,
  lng: 30.365,
};

export function normalizeBusNumber(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^№/, '');
}

export function normalizeUserLocationSetting(raw: unknown): UserLocationSetting | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const lat = Number(obj.lat);
  const lng = Number(obj.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    lat,
    lng,
    address: typeof obj.address === 'string' && obj.address.trim()
      ? obj.address.trim()
      : `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    placeId: typeof obj.placeId === 'string' && obj.placeId.trim() ? obj.placeId.trim() : undefined,
  };
}

export function normalizeInstitutionLocationSetting(
  raw: unknown
): InstitutionLocationSetting | null {
  const base = normalizeUserLocationSetting(raw);
  if (!base) return null;
  const obj = raw as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : undefined;
  return {
    ...base,
    name,
  };
}

export function normalizeTransitStops(raw: unknown): TransitStopConfig[] {
  if (!Array.isArray(raw)) return [];
  const out: TransitStopConfig[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const lat = Number(obj.lat);
    const lng = Number(obj.lng);
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const selectedBuses = Array.isArray(obj.selectedBuses)
      ? Array.from(
          new Set(
            obj.selectedBuses
              .map((b) => (typeof b === 'string' ? normalizeBusNumber(b) : ''))
              .filter(Boolean)
          )
        )
      : [];

    const availableBuses = Array.isArray(obj.availableBuses)
      ? Array.from(
          new Set(
            obj.availableBuses
              .map((b) => (typeof b === 'string' ? normalizeBusNumber(b) : ''))
              .filter(Boolean)
          )
        )
      : undefined;

    const rawSwitch = Number(obj.switchAfterMinutes);
    const switchAfterMinutes =
      Number.isFinite(rawSwitch) && rawSwitch >= 0
        ? Math.min(180, Math.round(rawSwitch))
        : i === 0
          ? 0
          : i * 12;

    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `stop-${i + 1}`,
      name,
      address: typeof obj.address === 'string' && obj.address.trim() ? obj.address.trim() : undefined,
      placeId: typeof obj.placeId === 'string' && obj.placeId.trim() ? obj.placeId.trim() : undefined,
      lat,
      lng,
      selectedBuses,
      availableBuses,
      switchAfterMinutes,
    });
  }
  return out;
}

/**
 * Great-circle distance in meters using Haversine formula.
 */
export function haversineDistanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface ActiveStopResolution {
  index: number;
  stop: TransitStopConfig;
  reason: 'manual' | 'gps' | 'elapsed' | 'default';
  elapsedTravelMinutes: number;
}

/**
 * Resolves which ordered stop (Stop 1, Stop 2, ...) should currently be displayed in the top banner:
 * 1. Manual selection override if set and valid.
 * 2. Live GPS proximity: if the student is within `gpsProximityMeters` (default 280m) of a later stop
 *    OR closer to Stop K (K > 0) than Stop 1 while already away from home/Stop 1.
 * 3. Elapsed travel time: once departure time has passed (departureCountdownSeconds <= 0),
 *    calculates `elapsedTravelMinutes = Math.abs(departureCountdownSeconds) / 60` and picks the
 *    furthest stop whose `switchAfterMinutes <= elapsedTravelMinutes`.
 * 4. Otherwise defaults to Stop 0 (first stop).
 */
export function resolveActiveStop(params: {
  stops: TransitStopConfig[];
  manualStopId?: string | null;
  liveCoords?: LatLngPoint | null;
  departureCountdownSeconds?: number | null;
  gpsProximityMeters?: number;
}): ActiveStopResolution | null {
  const {
    stops,
    manualStopId = null,
    liveCoords = null,
    departureCountdownSeconds = null,
    gpsProximityMeters = 280,
  } = params;

  if (stops.length === 0) return null;

  const elapsedTravelMinutes =
    departureCountdownSeconds !== null && departureCountdownSeconds < 0
      ? Math.floor(Math.abs(departureCountdownSeconds) / 60)
      : 0;

  if (manualStopId) {
    const manualIdx = stops.findIndex((s) => s.id === manualStopId);
    if (manualIdx >= 0) {
      return {
        index: manualIdx,
        stop: stops[manualIdx],
        reason: 'manual',
        elapsedTravelMinutes,
      };
    }
  }

  if (liveCoords && stops.length > 1) {
    // Check from furthest transfer stop backward so approaching Stop 2+ triggers cleanly
    for (let i = stops.length - 1; i >= 1; i -= 1) {
      const distToCandidate = haversineDistanceMeters(liveCoords, stops[i]);
      const distToFirst = haversineDistanceMeters(liveCoords, stops[0]);
      if (
        distToCandidate <= gpsProximityMeters ||
        (distToFirst > 450 && distToCandidate + 120 < distToFirst)
      ) {
        return {
          index: i,
          stop: stops[i],
          reason: 'gps',
          elapsedTravelMinutes,
        };
      }
    }
  }

  if (departureCountdownSeconds !== null && departureCountdownSeconds <= 0 && stops.length > 1) {
    let bestIdx = 0;
    for (let i = 1; i < stops.length; i += 1) {
      if (stops[i].switchAfterMinutes > 0 && elapsedTravelMinutes >= stops[i].switchAfterMinutes) {
        bestIdx = i;
      }
    }
    if (bestIdx > 0) {
      return {
        index: bestIdx,
        stop: stops[bestIdx],
        reason: 'elapsed',
        elapsedTravelMinutes,
      };
    }
  }

  return {
    index: 0,
    stop: stops[0],
    reason: 'default',
    elapsedTravelMinutes,
  };
}

/**
 * Decodes a Google encoded polyline string into an array of LatLng points.
 */
export function decodeEncodedPolyline(encoded: string): LatLngPoint[] {
  if (!encoded) return [];
  const points: LatLngPoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}

/**
 * Filters/prioritizes arrivals for a stop's selected bus numbers.
 * Preserves the order of selectedBuses; if no upcoming route matches a chosen bus number,
 * returns a transparent `no_upcoming` entry so the user knows which selected buses had no immediate departure.
 */
export function selectArrivalsForStop(
  stop: TransitStopConfig,
  allArrivals: BusArrivalEstimate[],
  maxPerBus = 1
): BusArrivalEstimate[] {
  const availableEntries = allArrivals.filter((a) => a.source !== 'no_upcoming');

  if (stop.selectedBuses.length === 0) {
    return availableEntries.slice(0, 4);
  }

  const results: BusArrivalEstimate[] = [];
  for (const busNum of stop.selectedBuses) {
    const normBus = normalizeBusNumber(busNum);
    const matches = availableEntries
      .filter((a) => normalizeBusNumber(a.routeNumber) === normBus)
      .sort((a, b) => {
        const aTime = a.minutesUntil >= 0 ? a.minutesUntil : Number.MAX_SAFE_INTEGER;
        const bTime = b.minutesUntil >= 0 ? b.minutesUntil : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      })
      .slice(0, maxPerBus);

    if (matches.length > 0) {
      results.push(...matches);
    } else {
      results.push({
        routeNumber: normBus,
        headsign: 'Нет данных по расписанию',
        stopName: stop.name,
        departureTimeIso: '',
        departureTimeText: '—',
        minutesUntil: -1,
        source: 'no_upcoming',
      });
    }
  }

  return results;
}

export function formatMinutesUntilBus(minutesUntil: number): string {
  if (minutesUntil < 0) return 'выбран';
  if (minutesUntil <= 1) return 'подъезжает';
  return `через ${minutesUntil} мин`;
}
