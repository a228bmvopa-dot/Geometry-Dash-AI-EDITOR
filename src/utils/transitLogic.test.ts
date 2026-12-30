import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type BusArrivalEstimate,
  type TransitStopConfig,
  buildTwoGisStopUrl,
  buildYandexStopUrl,
  decodeEncodedPolyline,
  formatMinutesUntilBus,
  haversineDistanceMeters,
  normalizeBusNumber,
  resolveActiveStop,
  selectArrivalsForStop,
} from './transitLogic';
import {
  type SpbTransitIndexData,
  findNearbyStopsInIndex,
  formatSpbStopName,
  parseRouteNumberQuery,
  searchStopsInIndex,
} from '../data/spbTransitIndex';

const STOP_1: TransitStopConfig = {
  id: 'stop-1',
  name: 'Ул. Бухарестская',
  lat: 59.874,
  lng: 30.365,
  selectedBuses: ['11', '36', '57'],
  switchAfterMinutes: 0,
};

const STOP_2: TransitStopConfig = {
  id: 'stop-2',
  name: 'Метро Волковская',
  lat: 59.896,
  lng: 30.358,
  selectedBuses: ['54', '74'],
  switchAfterMinutes: 15,
};

test('resolveActiveStop switches automatically from Stop 1 to Stop 2 by elapsed trip time or GPS proximity', () => {
  // Before departure: defaults to Stop 1
  const beforeLeaving = resolveActiveStop({
    stops: [STOP_1, STOP_2],
    departureCountdownSeconds: 10 * 60,
  });
  assert.equal(beforeLeaving?.index, 0);
  assert.equal(beforeLeaving?.stop.id, 'stop-1');
  assert.equal(beforeLeaving?.reason, 'default');

  // 8 min after departure (< 15 min threshold): still Stop 1
  const earlyRide = resolveActiveStop({
    stops: [STOP_1, STOP_2],
    departureCountdownSeconds: -8 * 60,
  });
  assert.equal(earlyRide?.index, 0);
  assert.equal(earlyRide?.stop.id, 'stop-1');

  // 16 min after departure (>= 15 min threshold): switches to Stop 2
  const transferTime = resolveActiveStop({
    stops: [STOP_1, STOP_2],
    departureCountdownSeconds: -16 * 60,
  });
  assert.equal(transferTime?.index, 1);
  assert.equal(transferTime?.stop.id, 'stop-2');
  assert.equal(transferTime?.reason, 'elapsed');

  // Live GPS right next to Stop 2 switches immediately even before elapsed threshold
  const nearStop2 = resolveActiveStop({
    stops: [STOP_1, STOP_2],
    liveCoords: { lat: 59.8963, lng: 30.3582 },
    departureCountdownSeconds: 5 * 60,
  });
  assert.equal(nearStop2?.index, 1);
  assert.equal(nearStop2?.reason, 'gps');

  // Manual override wins over GPS & elapsed time
  const manual = resolveActiveStop({
    stops: [STOP_1, STOP_2],
    manualStopId: 'stop-1',
    liveCoords: { lat: 59.8963, lng: 30.3582 },
  });
  assert.equal(manual?.index, 0);
  assert.equal(manual?.reason, 'manual');
});

test('selectArrivalsForStop filters selected bus numbers and marks missing upcoming routes cleanly', () => {
  const sampleArrivals: BusArrivalEstimate[] = [
    {
      routeNumber: '36',
      headsign: 'Звёздная',
      stopName: STOP_1.name,
      departureTimeIso: '2026-12-03T12:08:00Z',
      departureTimeText: '12:08',
      minutesUntil: 4,
      source: 'google_routes',
    },
    {
      routeNumber: '11',
      headsign: 'Ломоносовская',
      stopName: STOP_1.name,
      departureTimeIso: '2026-12-03T12:14:00Z',
      departureTimeText: '12:14',
      minutesUntil: 10,
      source: 'google_routes',
    },
    {
      routeNumber: '999',
      headsign: 'Лишний',
      stopName: STOP_1.name,
      departureTimeIso: '2026-12-03T12:05:00Z',
      departureTimeText: '12:05',
      minutesUntil: 1,
      source: 'google_routes',
    },
  ];

  const selected = selectArrivalsForStop(STOP_1, sampleArrivals);
  assert.equal(selected.length, 3);
  assert.equal(selected[0].routeNumber, '11');
  assert.equal(selected[0].minutesUntil, 10);
  assert.equal(selected[1].routeNumber, '36');
  assert.equal(selected[1].minutesUntil, 4);
  assert.equal(selected[2].routeNumber, '57');
  assert.equal(selected[2].source, 'no_upcoming');
  assert.equal(formatMinutesUntilBus(1), 'подъезжает');
  assert.equal(formatMinutesUntilBus(6), 'через 6 мин');
});

test('haversineDistanceMeters, normalizeBusNumber, and decodeEncodedPolyline work accurately', () => {
  assert.equal(normalizeBusNumber(' № 74а '), '74А');
  const dist = haversineDistanceMeters(STOP_1, STOP_2);
  assert.ok(dist > 2000 && dist < 3000);

  const decoded = decodeEncodedPolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(decoded.length, 3);
  assert.ok(Math.abs(decoded[0].lat - 38.5) < 0.01);
  assert.ok(Math.abs(decoded[0].lng - -120.2) < 0.01);

  const osmEntries: BusArrivalEstimate[] = [
    {
      routeNumber: '95',
      headsign: 'Рощинская ул. → ул. Седова',
      stopName: STOP_1.name,
      departureTimeIso: '',
      departureTimeText: '—',
      minutesUntil: -1,
      interval: '12 мин',
      source: 'osm_route',
    },
  ];
  const osmPick = selectArrivalsForStop({ ...STOP_1, selectedBuses: ['95'] }, osmEntries);
  assert.equal(osmPick[0].source, 'osm_route');
  assert.equal(osmPick[0].interval, '12 мин');

  const yUrl = buildYandexStopUrl(59.869, 30.379, 'Международная');
  assert.ok(yUrl.startsWith('https://yandex.ru/maps/?ll=30.379000,59.869000'));
  const gUrl = buildTwoGisStopUrl(59.869, 30.379);
  assert.ok(gUrl.startsWith('https://2gis.ru/spb/geo/30.379000,59.869000'));
});

test('SPb transit index supports bus route number queries (115/115А), nearby clustering, and name formatting', () => {
  assert.equal(parseRouteNumberQuery('115'), '115');
  assert.equal(parseRouteNumberQuery('№ 115а'), '115А');
  assert.equal(parseRouteNumberQuery('Пролетарская'), null);

  assert.equal(formatSpbStopName('МАЛАЯ КАШТАНОВАЯ АЛЛЕЯ'), 'Малая Каштановая аллея');

  const sampleIndex: SpbTransitIndexData = {
    routes: {
      r54: { r: '54', n: 'МАЛАЯ КАШТАНОВАЯ АЛЛЕЯ - ПОТЕМКИНСКАЯ УЛ.', t: 'bus', i: 14 },
      r39: { r: '39', n: 'БУХАРЕСТСКАЯ УЛ. - ЭЛЕКТРОСИЛА', t: 'trolley', i: 10 },
      r115: { r: '115', n: 'МЕТРО РЫБАЦКОЕ - МЕТАЛЛОСТРОЙ', t: 'bus', i: 18 },
      r115a: { r: '115А', n: 'ПР. АЛЕКСАНДРОВСКОЙ ФЕРМЫ - МЕТАЛЛОСТРОЙ', t: 'bus', i: 11 },
    },
    stops: [
      { i: 's1', n: 'МАЛАЯ КАШТАНОВАЯ АЛЛЕЯ', a: 59.845, o: 30.391, t: 'bus', r: ['r54'] },
      { i: 's2', n: 'Малая Каштановая аллея', a: 59.84505, o: 30.3911, t: 'trolley', r: ['r39'] },
      { i: 's3', n: 'ПРОГОННАЯ УЛ., ПО ТРЕБОВАНИЮ', a: 59.852, o: 30.471, t: 'bus', r: ['r115a'] },
      { i: 's4', n: 'СТАНЦИЯ МЕТРО "РЫБАЦКОЕ"', a: 59.831, o: 30.501, t: 'bus', r: ['r115', 'r115a'] },
    ],
  };

  // Same-name stops within 40m merge bus + trolley routes
  const nearbyHome = findNearbyStopsInIndex(sampleIndex, 59.8456, 30.3934, 10, 1000);
  assert.equal(nearbyHome.length, 1);
  assert.deepEqual([...(nearbyHome[0].availableBuses ?? [])].sort(), ['39', '54']);

  // Searching "115" returns both 115 and 115A stops cleanly even from far away
  const route115Stops = searchStopsInIndex(sampleIndex, '115', 59.8456, 30.3934, {
    campusPoint: { lat: 59.8508, lng: 30.475 },
  });
  assert.equal(route115Stops.length, 2);
  assert.ok(route115Stops.some((s) => s.availableBuses?.includes('115')));
  assert.ok(route115Stops.some((s) => s.availableBuses?.includes('115А')));
});
