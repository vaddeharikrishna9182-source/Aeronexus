import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, Layers, LocateFixed, Plane, RefreshCw, Search } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api.ts';
import type { AirportItem, FlightItem, TelemetryItem } from '../types.ts';
import { StatusText } from '../components/StatusText.tsx';

interface FlightMapPageProps {
  airports: AirportItem[];
  selectedAirportId: string;
  onSelectAirport: (id: string) => void;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const INDIA_CENTER = { lat: 21.1458, lng: 79.0882 };

type MapStyleType = 'roadmap' | 'satellite' | 'hybrid';

const PRIMARY_HUB_CODES = new Set(['HYD', 'BOM', 'VTZ', 'DEL', 'BLR', 'MAA', 'CCU', 'COK', 'AMD']);

interface FlightCorridorLayerProps {
  airportsByCode: Record<string, AirportItem>;
  flights: FlightItem[];
  telemetry: TelemetryItem | null;
  showRoutes: boolean;
  showAirspace: boolean;
  activeAirportId: string | undefined;
  activeLat: number | undefined;
  activeLng: number | undefined;
  fitMode: 'india' | 'all' | 'airport' | null;
  fitSignal: number;
  mapType: MapStyleType;
  allAirports: AirportItem[];
}

/**
 * Manages imperative Google Maps overlays (geodesic flight corridor polylines,
 * OpenSky bounding box rectangle, map type, and camera fitting) using refs.
 */
const MapOverlayController: React.FC<FlightCorridorLayerProps> = ({
  airportsByCode,
  flights,
  telemetry,
  showRoutes,
  showAirspace,
  activeAirportId,
  activeLat,
  activeLng,
  fitMode,
  fitSignal,
  mapType,
  allAirports,
}) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const rectRef = useRef<google.maps.Rectangle | null>(null);

  // Sync map type
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapType);
  }, [map, mapType]);

  // Draw flight corridor polylines imperatively (stored in ref, never state)
  useEffect(() => {
    for (const line of polylinesRef.current) {
      line.setMap(null);
    }
    polylinesRef.current = [];

    if (!map || !showRoutes) return;

    const seenCorridors = new Set<string>();

    for (const fl of flights) {
      const origin = airportsByCode[fl.originCode];
      const dest = airportsByCode[fl.destinationCode];
      if (!origin || !dest) continue;

      const pairKey = `${fl.originCode}-${fl.destinationCode}-${fl.status}`;
      if (seenCorridors.has(pairKey)) continue;
      seenCorridors.add(pairKey);

      let strokeColor = '#3B82F6';
      let strokeOpacity = 0.42;
      let strokeWeight = 1.6;
      let dashed = true;

      if (fl.status === 'IN_FLIGHT') {
        strokeColor = '#06B6D4';
        strokeOpacity = 0.85;
        strokeWeight = 2.2;
        dashed = false;
      } else if (fl.status === 'DELAYED') {
        strokeColor = '#F59E0B';
        strokeOpacity = 0.78;
        strokeWeight = 2.0;
        dashed = true;
      } else if (fl.status === 'CANCELLED' || fl.status === 'DIVERTED') {
        strokeColor = '#EF4444';
        strokeOpacity = 0.75;
        strokeWeight = 2.0;
        dashed = true;
      } else if (fl.status === 'BOARDING') {
        strokeColor = '#38BDF8';
        strokeOpacity = 0.65;
        strokeWeight = 1.8;
        dashed = true;
      }

      const line = new google.maps.Polyline({
        path: [
          { lat: origin.latitude, lng: origin.longitude },
          { lat: dest.latitude, lng: dest.longitude },
        ],
        geodesic: true,
        strokeColor,
        strokeOpacity: dashed ? 0 : strokeOpacity,
        strokeWeight,
        icons: dashed
          ? [
              {
                icon: {
                  path: 'M 0,-1 0,1',
                  strokeOpacity,
                  scale: 2.5,
                  strokeColor,
                },
                offset: '0',
                repeat: '12px',
              },
            ]
          : undefined,
        map,
      });

      polylinesRef.current.push(line);
    }

    return () => {
      for (const line of polylinesRef.current) {
        line.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, [map, airportsByCode, flights, showRoutes]);

  // Draw OpenSky telemetry bounding box
  useEffect(() => {
    if (rectRef.current) {
      rectRef.current.setMap(null);
      rectRef.current = null;
    }

    if (!map || !showAirspace || !telemetry) return;
    const { lamin, lomin, lamax, lomax } = telemetry.boundingBox;
    if (lamin === 0 && lamax === 0 && lomin === 0 && lomax === 0) return;

    const rect = new google.maps.Rectangle({
      bounds: { south: lamin, west: lomin, north: lamax, east: lomax },
      strokeColor: '#06B6D4',
      strokeOpacity: 0.65,
      strokeWeight: 1.2,
      fillColor: '#06B6D4',
      fillOpacity: 0.05,
      clickable: false,
      map,
    });
    rectRef.current = rect;

    return () => {
      rect.setMap(null);
      rectRef.current = null;
    };
  }, [map, showAirspace, telemetry]);

  // Pan to focused airport or fit viewport on explicit user action
  useEffect(() => {
    if (!map || !coreLib || fitSignal === 0) return;

    if (fitMode === 'airport' && activeLat !== undefined && activeLng !== undefined) {
      map.panTo({ lat: activeLat, lng: activeLng });
      map.setZoom(7);
      return;
    }

    const targets =
      fitMode === 'india'
        ? allAirports.filter((a) => a.country === 'India')
        : allAirports;

    if (targets.length === 0) return;

    const bounds = new coreLib.LatLngBounds();
    for (const a of targets) {
      bounds.extend({ lat: a.latitude, lng: a.longitude });
    }
    map.fitBounds(bounds, 48);
  }, [map, coreLib, fitMode, fitSignal, activeAirportId, activeLat, activeLng, allAirports]);

  return null;
};

export const FlightMapPage: React.FC<FlightMapPageProps> = ({
  airports,
  selectedAirportId,
  onSelectAirport,
}) => {
  const activeAirport =
    airports.find((a) => a.id === selectedAirportId) || airports[0];

  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryItem | null>(null);
  const [selectedAircraft, setSelectedAircraft] = useState<TelemetryItem['aircraft'][number] | null>(null);
  const [infoAirportId, setInfoAirportId] = useState<string | null>(null);
  const [infoAircraftId, setInfoAircraftId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Layer & camera controls
  const [searchQuery, setSearchQuery] = useState('');
  const [showRoutes, setShowRoutes] = useState(true);
  const [showAirspace, setShowAirspace] = useState(true);
  const [showAircraft, setShowAircraft] = useState(true);
  const [mapType, setMapType] = useState<MapStyleType>('roadmap');
  const [fitMode, setFitMode] = useState<'india' | 'all' | 'airport' | null>(null);
  const [fitSignal, setFitSignal] = useState(0);

  const airportsByCode = useMemo(() => {
    const lookup: Record<string, AirportItem> = {};
    for (const a of airports) {
      lookup[a.code] = a;
    }
    return lookup;
  }, [airports]);

  const airportIdsWithFlights = useMemo(() => {
    const set = new Set<string>();
    for (const f of flights) {
      if (airportsByCode[f.originCode]) set.add(airportsByCode[f.originCode].id);
      if (airportsByCode[f.destinationCode]) set.add(airportsByCode[f.destinationCode].id);
    }
    return set;
  }, [flights, airportsByCode]);

  const indiaAirportsCount = useMemo(
    () => airports.filter((a) => a.country === 'India').length,
    [airports],
  );

  const filteredAirports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return airports;
    return airports.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.icao.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.state.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q),
    );
  }, [airports, searchQuery]);

  const activeInfoAirport = infoAirportId
    ? airports.find((a) => a.id === infoAirportId) ?? null
    : null;

  const activeInfoAircraft = infoAircraftId && telemetry
    ? telemetry.aircraft.find((ac) => ac.icao24 === infoAircraftId) ?? null
    : null;

  // Load synthetic flight schedules for corridor polylines
  useEffect(() => {
    let active = true;
    apiRequest<{ flights: FlightItem[] }>('/api/flights')
      .then((res) => {
        if (active) setFlights(res.flights);
      })
      .catch(() => {
        // Keep map usable even if flight schedule fails to load
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchTelemetry = useCallback(async (aptId: string, aptCode: string) => {
    setLoading(true);
    setInfoAircraftId(null);
    try {
      const res = await apiRequest<{ telemetry: TelemetryItem }>(
        `/api/telemetry/${encodeURIComponent(aptId)}`,
      );
      setTelemetry(res.telemetry);
      setSelectedAircraft(res.telemetry.aircraft[0] ?? null);
    } catch (err) {
      setTelemetry({
        airportId: aptId,
        airportCode: aptCode,
        status: 'UNAVAILABLE',
        source: 'OpenSky Network API',
        fetchedAt: new Date().toISOString(),
        lastSuccessfulSync: null,
        isStale: false,
        aircraftCount: 0,
        aircraft: [],
        boundingBox: { lamin: 0, lomin: 0, lamax: 0, lomax: 0 },
        notice: 'Unable to fetch telemetry right now. AeroNexus never invents aircraft positions.',
        errorMessage: err instanceof Error ? err.message : 'Telemetry request failed.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const activeAirportId = activeAirport?.id;
  const activeAirportCode = activeAirport?.code ?? 'N/A';

  useEffect(() => {
    if (!activeAirportId) return;
    fetchTelemetry(activeAirportId, activeAirportCode);
  }, [activeAirportId, activeAirportCode, fetchTelemetry]);

  const handleFocusAirport = (apt: AirportItem) => {
    onSelectAirport(apt.id);
    setInfoAirportId(apt.id);
    setFitMode('airport');
    setFitSignal((s) => s + 1);
  };

  const handleFitView = (mode: 'india' | 'all') => {
    setInfoAirportId(null);
    setFitMode(mode);
    setFitSignal((s) => s + 1);
  };

  const activeCorridorCount = useMemo(() => {
    const seen = new Set<string>();
    for (const f of flights) {
      if (airportsByCode[f.originCode] && airportsByCode[f.destinationCode]) {
        seen.add(`${f.originCode}-${f.destinationCode}`);
      }
    }
    return seen.size;
  }, [flights, airportsByCode]);

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#F8FAFC]">Flight tracking map</h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Google Maps tracking across {airports.length} airports ({indiaAirportsCount} India +{' '}
            {Math.max(0, airports.length - indiaAirportsCount)} intl hubs), {activeCorridorCount}{' '}
            corridors &amp; live OpenSky ADS-B vectors
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleFitView('india')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/70 rounded-lg transition-colors"
          >
            <Compass className="w-3.5 h-3.5 text-[#06B6D4]" />
            Fit India
          </button>
          <button
            type="button"
            onClick={() => handleFitView('all')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] bg-[#151F30] hover:bg-[#1E2B42] border border-slate-700/70 rounded-lg transition-colors"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#06B6D4]" />
            Fit all
          </button>
          <button
            type="button"
            onClick={() => activeAirport && fetchTelemetry(activeAirport.id, activeAirport.code)}
            disabled={loading || !activeAirport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync OpenSky telemetry
          </button>
        </div>
      </div>

      {/* Layer Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#101827] border border-slate-800/80 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[#64748B] font-medium">
            <Layers className="w-3.5 h-3.5" /> Layers
          </span>
          <label className="inline-flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
              className="accent-[#06B6D4]"
            />
            Corridors ({activeCorridorCount})
          </label>
          <label className="inline-flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAirspace}
              onChange={(e) => setShowAirspace(e.target.checked)}
              className="accent-[#06B6D4]"
            />
            OpenSky sector
          </label>
          <label className="inline-flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAircraft}
              onChange={(e) => setShowAircraft(e.target.checked)}
              className="accent-[#06B6D4]"
            />
            Live ADS-B ({telemetry?.aircraftCount ?? 0})
          </label>
        </div>

        <div className="flex items-center gap-1 bg-[#151F30] p-1 rounded-lg border border-slate-800">
          {(['roadmap', 'satellite', 'hybrid'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setMapType(type)}
              className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                mapType === type
                  ? 'bg-[#2563EB] text-white font-medium'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Google Map Canvas */}
        <div className="lg:col-span-8 xl:col-span-9 rounded-xl overflow-hidden border border-slate-800/80 bg-[#101827] min-h-[540px] relative flex flex-col">
          {MAPS_API_KEY ? (
            <div className="w-full h-[560px]">
              <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  defaultCenter={INDIA_CENTER}
                  defaultZoom={5}
                  colorScheme="DARK"
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  fullscreenControl={true}
                  streetViewControl={false}
                  mapTypeControl={false}
                  className="w-full h-full"
                >
                  <MapOverlayController
                    airportsByCode={airportsByCode}
                    flights={flights}
                    telemetry={telemetry}
                    showRoutes={showRoutes}
                    showAirspace={showAirspace}
                    activeAirportId={activeAirport?.id}
                    activeLat={activeAirport?.latitude}
                    activeLng={activeAirport?.longitude}
                    fitMode={fitMode}
                    fitSignal={fitSignal}
                    mapType={mapType}
                    allAirports={airports}
                  />

                  {/* Airport AdvancedMarkers */}
                  {airports.map((a) => {
                    const isFocused = activeAirport?.id === a.id;
                    const isPrimaryHub = PRIMARY_HUB_CODES.has(a.code) || airportIdsWithFlights.has(a.id);
                    const isIntl = a.country !== 'India';

                    return (
                      <AdvancedMarker
                        key={a.id}
                        position={{ lat: a.latitude, lng: a.longitude }}
                        title={`${a.code} (${a.icao}) — ${a.name}`}
                        zIndex={isFocused ? 50 : isPrimaryHub ? 20 : 10}
                        onClick={() => handleFocusAirport(a)}
                      >
                        <button
                          type="button"
                          className={`group flex items-center gap-1 rounded-full border transition-transform hover:scale-110 focus:outline-none ${
                            isFocused
                              ? 'px-2 py-0.5 bg-[#06B6D4] border-white text-[#080D18] shadow-lg shadow-cyan-500/30'
                              : isPrimaryHub
                                ? 'px-1.5 py-0.5 bg-[#0F172A]/90 border-[#38BDF8] text-[#F8FAFC] shadow-md'
                                : isIntl
                                  ? 'px-1.5 py-0.5 bg-[#1E1B4B]/90 border-[#818CF8] text-[#E0E7FF]'
                                  : 'px-1.5 py-0.5 bg-[#0F172A]/85 border-slate-500/80 text-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className={`inline-block rounded-full shrink-0 ${
                              isFocused
                                ? 'w-2 h-2 bg-[#080D18]'
                                : isPrimaryHub
                                  ? 'w-1.5 h-1.5 bg-[#06B6D4]'
                                  : isIntl
                                    ? 'w-1.5 h-1.5 bg-[#818CF8]'
                                    : 'w-1.5 h-1.5 bg-slate-400'
                            }`}
                          />
                          <span className="font-mono text-[10px] font-semibold tracking-tight leading-none">
                            {a.code}
                          </span>
                        </button>
                      </AdvancedMarker>
                    );
                  })}

                  {/* Live OpenSky ADS-B Aircraft AdvancedMarkers */}
                  {showAircraft &&
                    telemetry?.aircraft.map((ac) => {
                      const isSelected = selectedAircraft?.icao24 === ac.icao24;
                      return (
                        <AdvancedMarker
                          key={ac.icao24}
                          position={{ lat: ac.latitude, lng: ac.longitude }}
                          title={`${ac.callsign || ac.icao24} · ${ac.altitudeMeters ?? 'N/A'} m`}
                          zIndex={isSelected ? 60 : 30}
                          onClick={() => {
                            setSelectedAircraft(ac);
                            setInfoAirportId(null);
                            setInfoAircraftId(ac.icao24);
                          }}
                        >
                          <div
                            className="flex items-center justify-center w-6 h-6 cursor-pointer"
                            style={{ transform: `rotate(${ac.headingDeg ?? 0}deg)` }}
                          >
                            <Plane
                              className={`w-4 h-4 drop-shadow ${
                                ac.onGround ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                              } ${isSelected ? 'scale-125' : ''}`}
                            />
                          </div>
                        </AdvancedMarker>
                      );
                    })}

                  {/* Airport InfoWindow */}
                  {activeInfoAirport && (
                    <InfoWindow
                      position={{
                        lat: activeInfoAirport.latitude,
                        lng: activeInfoAirport.longitude,
                      }}
                      pixelOffset={[0, -18]}
                      onCloseClick={() => setInfoAirportId(null)}
                    >
                      <div className="text-[#0F172A] text-xs min-w-[190px] space-y-1 p-0.5">
                        <div className="font-semibold text-sm flex items-center justify-between gap-2">
                          <span className="font-mono">
                            {activeInfoAirport.code} · {activeInfoAirport.icao}
                          </span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {activeInfoAirport.operationalStatus}
                          </span>
                        </div>
                        <div className="font-medium text-slate-800">{activeInfoAirport.name}</div>
                        <div className="text-slate-600">
                          {activeInfoAirport.city}, {activeInfoAirport.state},{' '}
                          {activeInfoAirport.country}
                        </div>
                        <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 flex justify-between gap-2 font-mono">
                          <span>Elev {activeInfoAirport.elevationFt} ft</span>
                          <span>{activeInfoAirport.runwayCount} RWY</span>
                          <span>{activeInfoAirport.terminals.length} Term</span>
                        </div>
                      </div>
                    </InfoWindow>
                  )}

                  {/* Aircraft InfoWindow */}
                  {activeInfoAircraft && (
                    <InfoWindow
                      position={{
                        lat: activeInfoAircraft.latitude,
                        lng: activeInfoAircraft.longitude,
                      }}
                      pixelOffset={[0, -16]}
                      onCloseClick={() => setInfoAircraftId(null)}
                    >
                      <div className="text-[#0F172A] text-xs min-w-[170px] space-y-1 p-0.5">
                        <div className="font-mono font-semibold text-sm">
                          {activeInfoAircraft.callsign || activeInfoAircraft.icao24}
                        </div>
                        <div className="text-slate-600">{activeInfoAircraft.originCountry}</div>
                        <div className="text-[11px] text-slate-700 pt-1 border-t border-slate-200 space-y-0.5 font-mono">
                          <div>Alt: {activeInfoAircraft.altitudeMeters ?? 'N/A'} m</div>
                          <div>Speed: {activeInfoAircraft.velocityMs ?? 'N/A'} m/s</div>
                          <div>Heading: {activeInfoAircraft.headingDeg ?? 'N/A'}°</div>
                          <div>State: {activeInfoAircraft.onGround ? 'On ground' : 'Airborne'}</div>
                        </div>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Plane className="w-8 h-8 text-[#64748B] mb-3" />
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                Google Maps API key not configured
              </h3>
              <p className="mt-2 max-w-md text-xs text-[#94A3B8] leading-relaxed">
                Set <code className="font-mono text-[#06B6D4]">VITE_GOOGLE_MAPS_API_KEY</code> in
                your environment to enable the interactive Google Maps flight tracker. All{' '}
                {airports.length} airports and live OpenSky telemetry remain accessible in the side
                panel.
              </p>
            </div>
          )}

          {/* Legend Strip */}
          <div className="px-4 py-2 bg-[#0B1120] border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#94A3B8]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#06B6D4]" /> In flight
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#F59E0B]" /> Delayed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#3B82F6]" /> Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" /> Airborne ADS-B
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Ground ADS-B
              </span>
            </div>
            <span className="text-[#64748B]">
              Demo visualization only — not for real aviation navigation or air traffic control
            </span>
          </div>
        </div>

        {/* Right Panel: Telemetry & Searchable Airport Directory */}
        <div className="lg:col-span-4 xl:col-span-3 rounded-xl bg-[#151F30] border border-slate-800/80 p-4 flex flex-col gap-4 max-h-[600px]">
          {/* Telemetry Block */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                Telemetry · {activeAirport?.code ?? '—'}
              </h3>
              {telemetry && (
                <StatusText
                  status={
                    telemetry.status === 'AVAILABLE'
                      ? 'AVAILABLE'
                      : telemetry.status === 'EMPTY_AIRSPACE'
                        ? 'WARNING'
                        : 'UNAVAILABLE'
                  }
                  label={
                    telemetry.status === 'AVAILABLE'
                      ? 'Live'
                      : telemetry.status === 'EMPTY_AIRSPACE'
                        ? 'Empty'
                        : 'Unavailable'
                  }
                  className="text-xs"
                />
              )}
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#101827] border border-slate-800/80">
                <dt className="text-[11px] text-[#64748B]">Aircraft vectors</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F8FAFC]">
                  {telemetry?.aircraftCount ?? 0}
                </dd>
              </div>
              <div className="p-2.5 rounded-lg bg-[#101827] border border-slate-800/80">
                <dt className="text-[11px] text-[#64748B]">Last sync</dt>
                <dd className="mt-1 font-mono text-[11px] tabular-nums text-[#CBD5E1] truncate">
                  {telemetry ? formatDateTime(telemetry.fetchedAt) : '—'}
                </dd>
              </div>
            </dl>

            <p className="mt-2.5 p-2.5 rounded-lg bg-[#101827] border border-slate-800 text-[11px] text-[#94A3B8] leading-relaxed">
              {telemetry?.notice || 'Requesting OpenSky state vectors for this airspace…'}
              {telemetry?.errorMessage && (
                <span className="block mt-1 text-[#FCA5A5]">{telemetry.errorMessage}</span>
              )}
            </p>

            {selectedAircraft && (
              <div className="mt-3 pt-3 border-t border-slate-800/80 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#F8FAFC]">Selected aircraft</span>
                  <span className="font-mono text-[#06B6D4]">
                    {selectedAircraft.callsign || selectedAircraft.icao24}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#94A3B8]">
                  <span>Origin: <strong className="text-[#F8FAFC] font-normal">{selectedAircraft.originCountry}</strong></span>
                  <span>State: <strong className="text-[#F8FAFC] font-normal">{selectedAircraft.onGround ? 'Ground' : 'Airborne'}</strong></span>
                  <span>Alt: <strong className="font-mono text-[#F8FAFC] font-normal">{selectedAircraft.altitudeMeters ?? 'N/A'} m</strong></span>
                  <span>Spd: <strong className="font-mono text-[#F8FAFC] font-normal">{selectedAircraft.velocityMs ?? 'N/A'} m/s</strong></span>
                </div>
              </div>
            )}
          </div>

          {/* Searchable Airport Selector */}
          <div className="pt-3 border-t border-slate-800/80 flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-[#F8FAFC]">
                Airports ({filteredAirports.length})
              </h4>
              <span className="text-[11px] text-[#64748B]">Click to focus</span>
            </div>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search IATA, ICAO, city, state…"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#101827] border border-slate-700/80 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#06B6D4]"
              />
            </div>
            <ul className="flex-1 overflow-y-auto space-y-1 pr-1">
              {filteredAirports.map((a) => {
                const isSelected = activeAirport?.id === a.id;
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => handleFocusAirport(a)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#06B6D4]/12 border-[#06B6D4]/60 text-[#F8FAFC]'
                          : 'bg-[#101827]/70 border-transparent hover:border-slate-700 text-[#CBD5E1]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#F8FAFC]">
                            {a.code}
                          </span>
                          <span className="font-mono text-[10px] text-[#64748B]">{a.icao}</span>
                          {a.country !== 'India' && (
                            <span className="text-[10px] text-[#818CF8]">INTL</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {a.city}, {a.country === 'India' ? a.state : a.country}
                        </div>
                      </div>
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          a.operationalStatus === 'CONSTRAINED'
                            ? 'bg-[#F59E0B]'
                            : a.operationalStatus === 'WEATHER_WATCH'
                              ? 'bg-[#EF4444]'
                              : 'bg-[#22C55E]'
                        }`}
                        title={a.operationalStatus}
                      />
                    </button>
                  </li>
                );
              })}
              {filteredAirports.length === 0 && (
                <li className="py-6 text-center text-xs text-[#64748B]">
                  No matching airports found.
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
