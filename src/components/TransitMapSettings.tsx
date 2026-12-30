import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Bus,
  Check,
  Crosshair,
  ExternalLink,
  Home,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  type DiscoveredTransitStop,
  type InstitutionLocationSetting,
  type LatLngPoint,
  SPB_DEFAULT_CENTER,
  type StopArrivalsSnapshot,
  type TransitStopConfig,
  type UserLocationSetting,
  buildTwoGisStopUrl,
  buildYandexStopUrl,
  decodeEncodedPolyline,
  formatMinutesUntilBus,
  normalizeBusNumber,
  selectArrivalsForStop,
} from '../utils/transitLogic';

import {
  type PlaceSearchResult,
  discoverNearbyStopsFast,
  formatDistanceLabel,
  reverseGeocodeFast,
  searchAddressFast,
  searchStopsAndRoutesFast,
} from '../utils/transitApi';
import {
  loadSpbTransitIndex,
  parseRouteNumberQuery,
  resolveCampusLocationStatic,
} from '../data/spbTransitIndex';

type MapSelectionRole =
  | { type: 'home' }
  | { type: 'institution' }
  | { type: 'stop'; stopIndex: number }
  | { type: 'add_stop' };

interface PendingMapDraft {
  role: MapSelectionRole;
  lat: number;
  lng: number;
  address: string;
  name?: string;
  placeId?: string;
  availableBuses?: string[];
}

interface TransitMapSettingsProps {
  userLocation: UserLocationSetting | null;
  institutionLocation: InstitutionLocationSetting | null;
  institutionLabel: string;
  transitStops: TransitStopConfig[];
  activeCampusCode: string | null;
  stopArrivalsById: Record<string, StopArrivalsSnapshot>;
  isRefreshingTransit: boolean;
  onChangeUserLocation: (loc: UserLocationSetting | null) => void;
  onChangeInstitutionLocation: (loc: InstitutionLocationSetting | null) => void;
  onChangeTransitStops: (stops: TransitStopConfig[]) => void;
  onRefreshArrivals: () => void;
}

function createPinIcon(label: string, bg: string, border: string, small = false) {
  const size = small ? 18 : 28;
  const fontSize = small ? 9 : 11;
  return L.divIcon({
    className: 'osm-custom-pin',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${bg};
      border:2px solid ${border};
      color:#ffffff;
      font-weight:700;
      font-size:${fontSize}px;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 2px 6px rgba(15,23,42,0.35);
      line-height:1;
    ">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function TransitMapSettings({
  userLocation,
  institutionLocation,
  institutionLabel,
  transitStops,
  activeCampusCode,
  stopArrivalsById,
  isRefreshingTransit,
  onChangeUserLocation,
  onChangeInstitutionLocation,
  onChangeTransitStops,
  onRefreshArrivals,
}: TransitMapSettingsProps) {
  const [addressQuery, setAddressQuery] = useState('');
  const [addressResults, setAddressResults] = useState<PlaceSearchResult[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);

  const [stopQuery, setStopQuery] = useState('');
  const [stopSearchResults, setStopSearchResults] = useState<PlaceSearchResult[]>([]);
  const [nearbyStops, setNearbyStops] = useState<DiscoveredTransitStop[]>([]);
  const [isLoadingNearby, setIsLoadingNearby] = useState(false);

  const [activeRole, setActiveRole] = useState<MapSelectionRole>({ type: 'home' });
  const [pendingDraft, setPendingDraft] = useState<PendingMapDraft | null>(null);
  const [manualBusDrafts, setManualBusDrafts] = useState<Record<string, string>>({});
  const campusPin = useMemo(() => {
    if (institutionLocation) {
      return {
        lat: institutionLocation.lat,
        lng: institutionLocation.lng,
        name: institutionLocation.name || institutionLabel,
        address: institutionLocation.address,
        placeId: institutionLocation.placeId || 'custom-institution',
      };
    }
    const targetCode = activeCampusCode && activeCampusCode !== 'Д' ? activeCampusCode : 'Ф';
    return resolveCampusLocationStatic(targetCode);
  }, [institutionLocation, institutionLabel, activeCampusCode]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const lastPannedKeyRef = useRef<string>('');

  // Preload bundled SPb GTFS transit index once so stop/route search is 0ms instant
  useEffect(() => {
    void loadSpbTransitIndex();
  }, []);

  const mapCenter = useMemo<LatLngPoint>(() => {
    if (userLocation) return { lat: userLocation.lat, lng: userLocation.lng };
    if (institutionLocation) {
      return { lat: institutionLocation.lat, lng: institutionLocation.lng };
    }
    if (transitStops.length > 0) {
      return { lat: transitStops[0].lat, lng: transitStops[0].lng };
    }
    return { lat: campusPin.lat, lng: campusPin.lng };
  }, [userLocation, institutionLocation, transitStops, campusPin]);

  const activePolylines = useMemo(() => {
    const out: Array<{ routeNumber: string; encodedPolyline: string; color?: string }> = [];
    for (const stop of transitStops) {
      const snap = stopArrivalsById[stop.id];
      if (snap?.routePolylines.length) {
        out.push(snap.routePolylines[0]);
      }
    }
    return out;
  }, [transitStops, stopArrivalsById]);

  const discoverNearbyStops = useCallback(async (lat: number, lng: number, panMap = false) => {
    setIsLoadingNearby(true);
    setStatusNote(null);
    if (panMap && leafletMapRef.current) {
      leafletMapRef.current.setView([lat, lng], Math.max(leafletMapRef.current.getZoom(), 14), {
        animate: true,
      });
    }
    try {
      const list = await discoverNearbyStopsFast(lat, lng, 14);
      setNearbyStops(list);
      if (list.length === 0) {
        setStatusNote('Рядом остановок не найдено — введите название остановки или номер автобуса.');
      }
    } catch {
      setStatusNote('Ошибка при поиске остановок рядом.');
    } finally {
      setIsLoadingNearby(false);
    }
  }, []);

  function addTransitStop(stop: TransitStopConfig) {
    const exists = transitStops.some(
      (s) =>
        (stop.placeId && s.placeId === stop.placeId) ||
        (Math.abs(s.lat - stop.lat) < 0.00025 && Math.abs(s.lng - stop.lng) < 0.00025)
    );
    if (exists) {
      setStatusNote(`Остановка «${stop.name}» уже добавлена.`);
      return;
    }
    const nextStop: TransitStopConfig = {
      ...stop,
      switchAfterMinutes:
        transitStops.length === 0
          ? 0
          : stop.switchAfterMinutes > 0
            ? stop.switchAfterMinutes
            : transitStops.length * 12,
    };
    onChangeTransitStops([...transitStops, nextStop]);
    setStopQuery('');
    setStopSearchResults([]);
  }

  function formatRoleLabel(role: MapSelectionRole): string {
    if (role.type === 'home') return 'Дом (моё местоположение)';
    if (role.type === 'institution') return institutionLabel;
    if (role.type === 'stop') return `Остановка ${role.stopIndex + 1}`;
    return `Новая остановка ${transitStops.length + 1}`;
  }

  function confirmPendingDraft() {
    if (!pendingDraft) return;
    const { role, lat, lng, address, name, placeId, availableBuses } = pendingDraft;
    if (role.type === 'home') {
      onChangeUserLocation({ lat, lng, address, placeId });
      void discoverNearbyStops(lat, lng);
    } else if (role.type === 'institution') {
      onChangeInstitutionLocation({
        lat,
        lng,
        address,
        name: name || institutionLabel,
        placeId,
      });
    } else if (role.type === 'stop') {
      const target = transitStops[role.stopIndex];
      if (target) {
        onChangeTransitStops(
          transitStops.map((s, idx) =>
            idx === role.stopIndex
              ? {
                  ...s,
                  name: name || address.split(',')[0] || s.name,
                  address,
                  placeId,
                  lat,
                  lng,
                  availableBuses: availableBuses ?? s.availableBuses,
                }
              : s
          )
        );
      }
    } else {
      addTransitStop({
        id: `stop-${Date.now()}`,
        name: name || address.split(',')[0] || `Остановка ${transitStops.length + 1}`,
        address,
        placeId,
        lat,
        lng,
        selectedBuses: [],
        availableBuses,
        switchAfterMinutes: transitStops.length === 0 ? 0 : transitStops.length * 12,
      });
      setActiveRole({ type: 'home' });
    }
    setPendingDraft(null);
  }

  function handleClearAllPoints() {
    setPendingDraft(null);
    onChangeUserLocation(null);
    onChangeInstitutionLocation(null);
    onChangeTransitStops([]);
    setActiveRole({ type: 'home' });
    setStatusNote('Все выбранные точки и остановки очищены.');
  }

  const addTransitStopRef = useRef(addTransitStop);
  addTransitStopRef.current = addTransitStop;

  const handleMapPointPickRef = useRef<(lat: number, lng: number) => Promise<void>>(async () => {});
  handleMapPointPickRef.current = async (lat: number, lng: number) => {
    setStatusNote(null);
    if (activeRole.type === 'stop' || activeRole.type === 'add_stop') {
      const near = await discoverNearbyStopsFast(lat, lng, 10);
      if (near.length > 0) setNearbyStops(near);
      const closest = near[0];
      if (closest && closest.distanceMeters <= 120) {
        setPendingDraft({
          role: activeRole,
          lat: closest.lat,
          lng: closest.lng,
          address: closest.address,
          name: closest.name,
          placeId: closest.placeId,
          availableBuses: closest.availableBuses,
        });
        return;
      }
    }
    const rev = await reverseGeocodeFast(lat, lng);
    setPendingDraft({
      role: activeRole,
      lat,
      lng,
      address: rev.address,
      placeId: rev.placeId,
    });
  };

  // Initialize free Leaflet + OpenStreetMap map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || leafletMapRef.current) return;

    const map = L.map(container, {
      center: [mapCenter.lat, mapCenter.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      void handleMapPointPickRef.current(ev.latlng.lat, ev.latlng.lng);
    });

    leafletMapRef.current = map;
    overlayLayerRef.current = group;

    // Ensure proper tile sizing inside dynamic Settings tab
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      leafletMapRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  // Pan map when userLocation changes
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !userLocation) return;
    const key = `${userLocation.lat.toFixed(5)},${userLocation.lng.toFixed(5)}`;
    if (key !== lastPannedKeyRef.current) {
      lastPannedKeyRef.current = key;
      map.setView([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 14), {
        animate: true,
      });
    }
  }, [userLocation]);

  // Sync markers, stops & OSRM route polylines on Leaflet overlay layer
  useEffect(() => {
    const group = overlayLayerRef.current;
    const map = leafletMapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    for (const polyItem of activePolylines.slice(0, 3)) {
      const coords = decodeEncodedPolyline(polyItem.encodedPolyline);
      if (coords.length < 2) continue;
      L.polyline(
        coords.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
        {
          color: polyItem.color || '#1d4ed8',
          weight: 4,
          opacity: 0.85,
        }
      ).addTo(group);
    }

    if (userLocation) {
      const m = L.marker([userLocation.lat, userLocation.lng], {
        icon: createPinIcon('Я', '#1d4ed8', '#1e3a8a'),
        title: 'Моё местоположение',
      });
      m.bindPopup(
        `<div style="font-size:12px"><strong>Я здесь</strong><br/>${escapeHtml(userLocation.address)}</div>`
      );
      m.addTo(group);
    }

    if (campusPin) {
      const codeLabel = activeCampusCode && activeCampusCode !== 'Д' ? activeCampusCode : 'ВУЗ';
      const m = L.marker([campusPin.lat, campusPin.lng], {
        icon: createPinIcon(codeLabel, '#047857', '#065f46'),
        title: campusPin.name,
      });
      m.bindPopup(
        `<div style="font-size:12px"><strong>${escapeHtml(campusPin.name)}</strong><br/>${escapeHtml(campusPin.address)}</div>`
      );
      m.addTo(group);
    }

    for (const ns of nearbyStops) {
      const alreadyAdded = transitStops.some((s) => s.placeId === ns.placeId);
      if (alreadyAdded) continue;
      const busBadge = ns.availableBuses?.length
        ? `<br/><span style="color:#1d4ed8">Маршруты: ${escapeHtml(ns.availableBuses.slice(0, 6).join(', '))}</span>`
        : '';
      const m = L.marker([ns.lat, ns.lng], {
        icon: createPinIcon('•', '#64748b', '#334155', true),
        title: `Добавить: ${ns.name}`,
      });
      m.on('click', () => {
        addTransitStopRef.current({
          id: `stop-${Date.now()}-${ns.id.slice(-4)}`,
          name: ns.name,
          address: ns.address,
          placeId: ns.placeId,
          lat: ns.lat,
          lng: ns.lng,
          selectedBuses: [],
          availableBuses: ns.availableBuses,
          switchAfterMinutes: transitStops.length === 0 ? 0 : transitStops.length * 12,
        });
      });
      m.bindTooltip(
        `<div style="font-size:11px"><strong>${escapeHtml(ns.name)}</strong> (${ns.distanceMeters} м)${busBadge}<br/><em>Нажмите, чтобы выбрать</em></div>`
      );
      m.addTo(group);
    }

    transitStops.forEach((stop, idx) => {
      const m = L.marker([stop.lat, stop.lng], {
        icon: createPinIcon(String(idx + 1), '#d97706', '#92400e'),
        title: `Ост. ${idx + 1}: ${stop.name}`,
      });
      const busesText = stop.selectedBuses.length
        ? `Выбраны: ${stop.selectedBuses.join(', ')}`
        : 'Нажмите карточки ниже для выбора автобусов';
      m.bindPopup(
        `<div style="font-size:12px"><strong>Ост. ${idx + 1}: ${escapeHtml(stop.name)}</strong><br/>${escapeHtml(busesText)}</div>`
      );
      m.addTo(group);
    });

    if (pendingDraft) {
      const dm = L.marker([pendingDraft.lat, pendingDraft.lng], {
        icon: createPinIcon('?', '#0f766e', '#115e59'),
        title: `Черновик: ${pendingDraft.address}`,
      });
      dm.bindPopup(
        `<div style="font-size:12px"><strong>Черновик точки (нажмите «Подтвердить»)</strong><br/>${escapeHtml(pendingDraft.address)}</div>`
      );
      dm.addTo(group);
    }
  }, [userLocation, campusPin, activeCampusCode, nearbyStops, transitStops, activePolylines, pendingDraft]);

  const runStopSearch = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (q.length < 1) {
        setStopSearchResults([]);
        return;
      }
      const isRoute = parseRouteNumberQuery(q) !== null;
      if (!isRoute && q.length < 2) {
        setStopSearchResults([]);
        return;
      }
      setIsLoadingNearby(true);
      setStatusNote(null);
      try {
        const results = await searchStopsAndRoutesFast(
          q,
          mapCenter.lat,
          mapCenter.lng,
          campusPin
        );
        setStopSearchResults(results);
        if (results.length === 0) {
          setStatusNote(
            isRoute
              ? `Остановок маршрута № ${q} не найдено.`
              : 'Остановка не найдена — попробуйте указать номер автобуса (напр. 115) или нажмите на карту.'
          );
        }
      } catch {
        setStatusNote('Ошибка поиска остановки.');
      } finally {
        setIsLoadingNearby(false);
      }
    },
    [mapCenter.lat, mapCenter.lng, campusPin]
  );

  // Instant live search while typing route number or stop name
  useEffect(() => {
    const q = stopQuery.trim();
    if (!q) {
      setStopSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void runStopSearch(q);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [stopQuery, runStopSearch]);

  async function handleSearchAddress(e: React.FormEvent) {
    e.preventDefault();
    const q = addressQuery.trim();
    if (q.length < 2) return;
    setIsSearchingAddress(true);
    setStatusNote(null);
    try {
      const places = await searchAddressFast(q, mapCenter.lat, mapCenter.lng);
      setAddressResults(places);
      if (places.length === 0) {
        setStatusNote('Адрес не найден — попробуйте уточнить улицу или кликните по карте.');
      }
    } catch {
      setStatusNote('Ошибка поиска адреса.');
    } finally {
      setIsSearchingAddress(false);
    }
  }

  async function handleSearchStopByName(e: React.FormEvent) {
    e.preventDefault();
    await runStopSearch(stopQuery);
  }

  function handleDetectGpsLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusNote('Геолокация не поддерживается в этом браузере.');
      return;
    }
    setGeoLoading(true);
    setStatusNote(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const rev = await reverseGeocodeFast(lat, lng);
        setPendingDraft({
          role: activeRole,
          lat,
          lng,
          address: rev.address,
          placeId: rev.placeId,
        });
        setGeoLoading(false);
        leafletMapRef.current?.setView([lat, lng], 15, { animate: true });
      },
      () => {
        setGeoLoading(false);
        setStatusNote('Не удалось получить геолокацию — выберите точку на карте или через поиск.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function toggleBusForStop(stopId: string, busNumber: string) {
    const norm = normalizeBusNumber(busNumber);
    if (!norm) return;
    onChangeTransitStops(
      transitStops.map((s) => {
        if (s.id !== stopId) return s;
        const has = s.selectedBuses.includes(norm);
        const nextBuses = has
          ? s.selectedBuses.filter((b) => b !== norm)
          : [...s.selectedBuses, norm];
        return { ...s, selectedBuses: nextBuses };
      })
    );
  }

  function addManualBus(stopId: string) {
    const draft = normalizeBusNumber(manualBusDrafts[stopId] ?? '');
    if (!draft) return;
    onChangeTransitStops(
      transitStops.map((s) => {
        if (s.id !== stopId) return s;
        if (s.selectedBuses.includes(draft)) return s;
        return {
          ...s,
          selectedBuses: [...s.selectedBuses, draft],
        };
      })
    );
    setManualBusDrafts((prev) => ({ ...prev, [stopId]: '' }));
  }

  function moveStop(idx: number, dir: -1 | 1) {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= transitStops.length) return;
    const copy = [...transitStops];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    onChangeTransitStops(
      copy.map((s, i) => ({
        ...s,
        switchAfterMinutes: i === 0 ? 0 : Math.max(5, s.switchAfterMinutes || i * 12),
      }))
    );
  }

  function removeStop(stopId: string) {
    const next = transitStops
      .filter((s) => s.id !== stopId)
      .map((s, i) => ({
        ...s,
        switchAfterMinutes: i === 0 ? 0 : s.switchAfterMinutes,
      }));
    onChangeTransitStops(next);
  }

  function updateStopSwitchMinutes(stopId: string, mins: number) {
    const clamped = Math.min(180, Math.max(1, Math.round(mins) || 10));
    onChangeTransitStops(
      transitStops.map((s) =>
        s.id === stopId ? { ...s, switchAfterMinutes: clamped } : s
      )
    );
  }

  return (
    <div
      data-testid="transit-map-settings"
      className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Bus className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            <span>Карта, остановки и маршруты (OpenStreetMap · бесплатно)</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Укажите, где вы находитесь, выберите 1 или несколько остановок и нужные автобусы — в верхнем экране будут отображаться выбранная остановка и маршруты с быстрым переходом к табло.
          </p>
        </div>
        {transitStops.length > 0 && (
          <button
            type="button"
            onClick={onRefreshArrivals}
            disabled={isRefreshingTransit}
            data-testid="refresh-transit-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingTransit ? 'animate-spin' : ''}`} />
            <span>Обновить маршруты</span>
          </button>
        )}
      </div>

      {/* Role Switcher (Home, Institution, Stop 1..N, + Add Stop) + Individual & Clear All */}
      <div className="space-y-3 rounded-xl bg-slate-50/70 p-3.5 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            1. Переключатель точки для выбора на карте или в поиске
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleDetectGpsLocation}
              disabled={geoLoading}
              data-testid="detect-gps-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 dark:bg-blue-950/50 dark:text-blue-300"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{geoLoading ? 'Определяем...' : 'GPS'}</span>
            </button>
            {(userLocation || institutionLocation || transitStops.length > 0 || pendingDraft) && (
              <button
                type="button"
                onClick={handleClearAllPoints}
                data-testid="clear-all-map-points-btn"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Очистить всё</span>
              </button>
            )}
          </div>
        </div>

        {/* Switcher Pills with Individual Clear buttons */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Переключатель точек карты"
          data-testid="map-role-switcher"
        >
          {/* Home switcher */}
          <div
            className={`inline-flex items-center overflow-hidden rounded-lg text-xs font-semibold transition-colors ${
              activeRole.type === 'home'
                ? 'bg-blue-700 text-white dark:bg-blue-600'
                : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveRole({ type: 'home' })}
              data-testid="map-role-home"
              className="inline-flex h-8 items-center gap-1.5 px-2.5"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Дом {userLocation ? '✓' : ''}</span>
            </button>
            {userLocation && (
              <button
                type="button"
                onClick={() => onChangeUserLocation(null)}
                aria-label="Очистить точку Дом"
                data-testid="clear-role-home-btn"
                className={`inline-flex h-8 items-center px-1.5 ${
                  activeRole.type === 'home'
                    ? 'hover:bg-white/20'
                    : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Institution switcher */}
          <div
            className={`inline-flex items-center overflow-hidden rounded-lg text-xs font-semibold transition-colors ${
              activeRole.type === 'institution'
                ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveRole({ type: 'institution' })}
              data-testid="map-role-institution"
              className="inline-flex h-8 items-center gap-1.5 px-2.5"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>
                {institutionLabel} {institutionLocation ? '✓' : ''}
              </span>
            </button>
            {institutionLocation && (
              <button
                type="button"
                onClick={() => onChangeInstitutionLocation(null)}
                aria-label={`Очистить точку ${institutionLabel}`}
                data-testid="clear-role-institution-btn"
                className={`inline-flex h-8 items-center px-1.5 ${
                  activeRole.type === 'institution'
                    ? 'hover:bg-white/20'
                    : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Existing stops switchers (Stop 1, Stop 2, ...) */}
          {transitStops.map((stop, idx) => {
            const isSel = activeRole.type === 'stop' && activeRole.stopIndex === idx;
            return (
              <div
                key={stop.id}
                className={`inline-flex items-center overflow-hidden rounded-lg text-xs font-semibold transition-colors ${
                  isSel
                    ? 'bg-amber-600 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveRole({ type: 'stop', stopIndex: idx });
                    leafletMapRef.current?.setView([stop.lat, stop.lng], 15, { animate: true });
                  }}
                  data-testid={`map-role-stop-${idx}`}
                  className="inline-flex h-8 items-center gap-1 px-2.5"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Остановка {idx + 1} ✓</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeStop(stop.id);
                    if (isSel) setActiveRole({ type: 'home' });
                  }}
                  aria-label={`Очистить остановку ${idx + 1}`}
                  data-testid={`clear-role-stop-${idx}-btn`}
                  className={`inline-flex h-8 items-center px-1.5 ${
                    isSel
                      ? 'hover:bg-white/20'
                      : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}

          {/* Add another stop switcher */}
          <button
            type="button"
            onClick={() => setActiveRole({ type: 'add_stop' })}
            data-testid="map-role-add-stop"
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              activeRole.type === 'add_stop'
                ? 'bg-amber-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Остановка {transitStops.length + 1}</span>
          </button>
        </div>

        <form onSubmit={handleSearchAddress} className="flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              placeholder={`Поиск адреса для «${formatRoleLabel(activeRole)}»...`}
              data-testid="user-address-search-input"
              className="h-9 w-full rounded-lg bg-slate-100 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={isSearchingAddress || addressQuery.trim().length < 2}
            data-testid="user-address-search-btn"
            className="h-9 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-45 dark:bg-blue-600"
          >
            {isSearchingAddress ? 'Поиск...' : 'Найти на карте'}
          </button>
        </form>

        {addressResults.length > 0 && (
          <ul
            data-testid="user-address-results"
            className="space-y-1 rounded-xl bg-slate-50 p-1.5 text-xs dark:bg-slate-950/60"
          >
            {addressResults.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDraft({
                      role: activeRole,
                      lat: place.lat,
                      lng: place.lng,
                      address: place.address || place.name,
                      name: place.name,
                      placeId: place.placeId,
                    });
                    setAddressResults([]);
                    setAddressQuery(place.name);
                    leafletMapRef.current?.setView([place.lat, place.lng], 15, { animate: true });
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-blue-50 dark:hover:bg-slate-800"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {place.name}
                    </div>
                    {place.address && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {place.address}
                      </div>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    Предпросмотр
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Draft Confirmation Bar: prevents accidental taps from wiping saved locations */}
        {pendingDraft && (
          <div
            data-testid="pending-map-confirm-bar"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs dark:bg-teal-950/50"
          >
            <div className="min-w-0 flex-1 text-teal-950 dark:text-teal-100">
              <div className="font-semibold">
                Черновик точки ({formatRoleLabel(pendingDraft.role)}):
              </div>
              <div className="truncate font-mono text-[11px]">
                {pendingDraft.name ? `${pendingDraft.name} · ` : ''}
                {pendingDraft.address}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPendingDraft(null)}
                data-testid="cancel-map-point-btn"
                className="inline-flex h-8 items-center rounded-lg bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200"
              >
                Отменить
              </button>
              <button
                type="button"
                onClick={confirmPendingDraft}
                data-testid="confirm-map-point-btn"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-teal-700 px-3 font-semibold text-white hover:bg-teal-800"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Подтвердить точку</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5 text-slate-700 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              <Navigation className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              {userLocation ? (
                <span>
                  Дом: <strong>{userLocation.address}</strong>
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  Кликните по карте для черновика точки и нажмите «Подтвердить точку».
                </span>
              )}
            </div>
            {institutionLocation && (
              <div className="flex flex-wrap items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {institutionLabel}: <strong>{institutionLocation.address}</strong>
                </span>
              </div>
            )}
          </div>

          {userLocation && (
            <button
              type="button"
              onClick={() => discoverNearbyStops(userLocation.lat, userLocation.lng)}
              disabled={isLoadingNearby}
              data-testid="find-nearby-stops-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Bus className="h-3.5 w-3.5" />
              <span>
                {isLoadingNearby ? 'Ищем остановки...' : 'Найти остановки рядом'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Free OpenStreetMap + Leaflet Map Container */}
      <div className="overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-950">
        <div
          ref={mapContainerRef}
          data-testid="osm-map-canvas"
          className="relative z-0 h-[340px] w-full"
        />
      </div>

      {/* Map legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-700" />
          Я здесь
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600" />
          Выбранные остановки (1, 2...)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-700" />
          Учебный корпус ({activeCampusCode && activeCampusCode !== 'Д' ? activeCampusCode : 'Ф'})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-500" />
          Найденные остановки (нажмите, чтобы добавить)
        </span>
      </div>

      {statusNote && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {statusNote}
        </div>
      )}

      {/* Search & Add Additional Stops (Stop 1, Stop 2 / transfer, or by route number e.g. 115) */}
      <div className="space-y-2.5 rounded-xl bg-slate-50/60 p-3.5 dark:bg-slate-950/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            2. Добавить остановку (название, метро или № автобуса)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void discoverNearbyStops(campusPin.lat, campusPin.lng, true)}
              disabled={isLoadingNearby}
              data-testid="discover-campus-stops-btn"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <MapPin className="h-3 w-3" />
              <span>У корпуса ({activeCampusCode && activeCampusCode !== 'Д' ? activeCampusCode : 'Ф'})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const center = leafletMapRef.current?.getCenter();
                if (center) {
                  void discoverNearbyStops(center.lat, center.lng, false);
                } else {
                  void discoverNearbyStops(mapCenter.lat, mapCenter.lng, false);
                }
              }}
              disabled={isLoadingNearby}
              data-testid="discover-map-center-stops-btn"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-200"
            >
              <Search className="h-3 w-3" />
              <span>В центре карты</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSearchStopByName} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={stopQuery}
            onChange={(e) => setStopQuery(e.target.value)}
            placeholder="Остановка или № автобуса (напр.: 115, 115А, Пролетарская, Рыбацкое)"
            data-testid="stop-search-input"
            className="h-9 min-w-[200px] flex-1 rounded-lg bg-slate-100 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={isLoadingNearby || stopQuery.trim().length < 1}
            data-testid="stop-search-btn"
            className="h-9 rounded-lg bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            Найти остановку
          </button>
        </form>

        {stopSearchResults.length > 0 && (
          <div className="space-y-1.5 pt-1" data-testid="stop-search-results">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {parseRouteNumberQuery(stopQuery)
                ? `Остановки по маршруту № ${parseRouteNumberQuery(stopQuery)} — нажмите, чтобы добавить:`
                : 'Найденные остановки — нажмите, чтобы добавить:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {stopSearchResults.map((st) => {
                const isAdded = transitStops.some(
                  (s) =>
                    (st.placeId && s.placeId === st.placeId) ||
                    (Math.abs(s.lat - st.lat) < 0.00025 && Math.abs(s.lng - st.lng) < 0.00025)
                );
                const searchedRoute = parseRouteNumberQuery(stopQuery);
                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={isAdded}
                    onClick={() => {
                      const preselected = searchedRoute
                        ? (st.availableBuses ?? []).filter((b) =>
                            b === searchedRoute || b.startsWith(searchedRoute)
                          )
                        : [];
                      addTransitStop({
                        id: `stop-${Date.now()}-${st.id.slice(-4)}`,
                        name: st.name,
                        address: st.address,
                        placeId: st.placeId,
                        lat: st.lat,
                        lng: st.lng,
                        selectedBuses: preselected,
                        availableBuses: st.availableBuses,
                        switchAfterMinutes: transitStops.length === 0 ? 0 : transitStops.length * 12,
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      isAdded
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-white text-slate-800 hover:bg-blue-50 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <Plus className="h-3 w-3 shrink-0 text-blue-700" />
                    <span className="font-medium">{st.name}</span>
                    {st.availableBuses && st.availableBuses.length > 0 && (
                      <span className="rounded bg-blue-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {st.availableBuses.slice(0, 4).join(', ')}
                        {st.availableBuses.length > 4 ? '…' : ''}
                      </span>
                    )}
                    {typeof st.distanceMeters === 'number' && (
                      <span className="font-mono text-[10px] opacity-70">
                        {formatDistanceLabel(st.distanceMeters)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {nearbyStops.length > 0 && (
          <div className="space-y-1.5 pt-1" data-testid="nearby-stops-list">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ближайшие остановки — нажмите, чтобы добавить в маршрут:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {nearbyStops.slice(0, 10).map((ns) => {
                const isAdded = transitStops.some(
                  (s) =>
                    s.placeId === ns.placeId ||
                    (Math.abs(s.lat - ns.lat) < 0.00025 && Math.abs(s.lng - ns.lng) < 0.00025)
                );
                return (
                  <button
                    key={ns.id}
                    type="button"
                    disabled={isAdded}
                    onClick={() =>
                      addTransitStop({
                        id: `stop-${Date.now()}-${ns.id.slice(-4)}`,
                        name: ns.name,
                        address: ns.address,
                        placeId: ns.placeId,
                        lat: ns.lat,
                        lng: ns.lng,
                        selectedBuses: [],
                        availableBuses: ns.availableBuses,
                        switchAfterMinutes:
                          transitStops.length === 0 ? 0 : transitStops.length * 12,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                      isAdded
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-white text-slate-800 hover:bg-blue-50 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <Plus className="h-3 w-3 shrink-0" />
                    <span className="font-medium">{ns.name}</span>
                    {ns.availableBuses && ns.availableBuses.length > 0 && (
                      <span className="rounded bg-blue-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {ns.availableBuses.slice(0, 3).join(', ')}
                        {ns.availableBuses.length > 3 ? '…' : ''}
                      </span>
                    )}
                    <span className="font-mono text-[10px] opacity-70">
                      {formatDistanceLabel(ns.distanceMeters)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Stops & Buses Configurator */}
      {transitStops.length > 0 && (
        <div className="space-y-3" data-testid="configured-stops-list">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            3. Выбранные остановки и автобусы (сначала показывается Ост. 1, затем по ходу поездки)
          </div>
          {transitStops.map((stop, idx) => {
            const snapshot = stopArrivalsById[stop.id];
            const discoveredBuses = Array.from(
              new Set([
                ...(snapshot?.availableBuses ?? []),
                ...(stop.availableBuses ?? []),
                ...stop.selectedBuses,
              ])
            );
            const liveSelectedArrivals = snapshot
              ? selectArrivalsForStop(stop, snapshot.arrivals)
              : [];
            const yandexUrl = buildYandexStopUrl(stop.lat, stop.lng, stop.name);
            const twoGisUrl = buildTwoGisStopUrl(stop.lat, stop.lng);

            return (
              <div
                key={stop.id}
                data-testid={`configured-stop-card-${idx}`}
                className="space-y-3 rounded-xl bg-white p-3.5 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-amber-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                        Ост. {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {stop.name}
                      </span>
                      {snapshot?.estimatedRideMinutes && (
                        <span className="rounded-md bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-950 dark:text-slate-300">
                          ~{snapshot.estimatedRideMinutes} мин до корпуса
                        </span>
                      )}
                    </div>
                    {stop.address && (
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {stop.address}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <a
                      href={yandexUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Открыть онлайн-табло остановки в Яндекс Картах"
                    >
                      <span>Я.Карты</span>
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                    <a
                      href={twoGisUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Открыть остановку в 2ГИС"
                    >
                      <span>2ГИС</span>
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                    {transitStops.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveStop(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Поднять остановку выше"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStop(idx, 1)}
                          disabled={idx === transitStops.length - 1}
                          aria-label="Опустить остановку ниже"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => removeStop(stop.id)}
                      aria-label={`Удалить остановку ${stop.name}`}
                      data-testid={`remove-stop-btn-${idx}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 bg-slate-100/80 dark:bg-slate-800/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bus selection grid + manual bus number input */}
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Автобусы на этой остановке (выберите нужные, например 3 маршрута):
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {discoveredBuses.map((bus) => {
                      const active = stop.selectedBuses.includes(bus);
                      return (
                        <button
                          key={bus}
                          type="button"
                          onClick={() => toggleBusForStop(stop.id, bus)}
                          data-testid={`stop-${idx}-bus-chip-${bus}`}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 font-mono text-xs font-bold transition-colors ${
                            active
                              ? 'bg-blue-700 text-white dark:bg-blue-600'
                              : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-300'
                          }`}
                        >
                          <span>№ {bus}</span>
                        </button>
                      );
                    })}

                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        value={manualBusDrafts[stop.id] ?? ''}
                        onChange={(e) =>
                          setManualBusDrafts((prev) => ({
                            ...prev,
                            [stop.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addManualBus(stop.id);
                          }
                        }}
                        placeholder="№ авт. (11, 54)"
                        data-testid={`stop-${idx}-add-bus-input`}
                        className="h-8 w-32 rounded-lg bg-white px-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => addManualBus(stop.id)}
                        data-testid={`stop-${idx}-add-bus-btn`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Добавить</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Auto-switch threshold for Stop 2+ */}
                {idx > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>Переключаться на эту остановку через</span>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={stop.switchAfterMinutes}
                      onChange={(e) =>
                        updateStopSwitchMinutes(stop.id, Number(e.target.value))
                      }
                      data-testid={`stop-${idx}-switch-mins-input`}
                      className="h-7 w-16 rounded-md bg-slate-100 px-1.5 text-center font-mono text-xs font-semibold text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
                    />
                    <span>мин в пути (или автоматически по GPS)</span>
                  </div>
                )}

                {/* OSM routes & live preview */}
                {liveSelectedArrivals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Выбранные маршруты:
                    </span>
                    {liveSelectedArrivals.map((arr) => (
                      <span
                        key={`${arr.routeNumber}-${arr.departureTimeText}`}
                        title={arr.routeName || arr.headsign}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          arr.source === 'no_upcoming'
                            ? 'bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300'
                            : arr.source === 'osm_route'
                              ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200'
                              : arr.minutesUntil <= 4
                                ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                                : 'bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200'
                        }`}
                      >
                        <span>Авт. {arr.routeNumber}</span>
                        <span>·</span>
                        <span className="font-sans font-normal">
                          {arr.source === 'osm_route'
                            ? arr.interval
                              ? `каждые ${arr.interval}`
                              : arr.headsign.split(':')[1]?.trim() || 'на линии'
                            : arr.source === 'no_upcoming'
                              ? 'добавлен'
                              : `${formatMinutesUntilBus(arr.minutesUntil)} (${arr.departureTimeText})`}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
