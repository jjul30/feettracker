import { useEffect, useState, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { TripResponse } from "@shared/routes";
import { fetchRoute, haversineDistance } from "@/hooks/use-trips";

// Sindangan, Zamboanga del Norte bounding box
const SINDANGAN_CENTER: [number, number] = [8.235, 122.998];
const SINDANGAN_BOUNDS: [[number, number], [number, number]] = [
  [7.95, 122.55],  // SW corner
  [8.55, 123.45],  // NE corner
];
const MIN_ZOOM = 10;
const MAX_ZOOM = 18;

interface MapLocation {
  id: number | string;
  userId?: number;
  latitude: number;
  longitude: number;
  speed?: number | null;
  timestamp?: string;
  user?: {
    id?: number;
    username: string;
    role: string;
  };
}

interface TrackingMapProps {
  locations: MapLocation[];
  history?: MapLocation[];
  activeTrips?: TripResponse[];
  center?: [number, number];
  zoom?: number;
  focusLatest?: boolean;
  /** Full route polyline from Driver navigation (for remaining/traveled split) */
  routeCoords?: [number, number][];
  /** Index of the closest point on route to driver (for remaining/traveled split) */
  routeProgress?: number;
}

// Clamp center to Sindangan bounds
function clampCenter(c: [number, number]): [number, number] {
  const lat = Math.max(SINDANGAN_BOUNDS[0][0], Math.min(SINDANGAN_BOUNDS[1][0], c[0]));
  const lng = Math.max(SINDANGAN_BOUNDS[0][1], Math.min(SINDANGAN_BOUNDS[1][1], c[1]));
  return [lat, lng];
}

function MapController({ center, zoom, locations, focusLatest }: {
  center: [number, number]; zoom: number; locations: MapLocation[]; focusLatest?: boolean;
}) {
  const map = useMap();
  const prevLocRef = useRef<string>('');

  useEffect(() => {
    if (focusLatest && locations.length > 0) {
      const loc = locations[0];
      const key = `${loc.latitude.toFixed(5)},${loc.longitude.toFixed(5)}`;
      if (key !== prevLocRef.current) {
        prevLocRef.current = key;
        const clamped = clampCenter([loc.latitude, loc.longitude]);
        const currentZoom = map.getZoom();
        map.flyTo(clamped, Math.max(currentZoom, 15), { animate: true, duration: 0.8 });
      }
    } else if (center) {
      const clamped = clampCenter(center);
      map.flyTo(clamped, zoom, { animate: true, duration: 1.5 });
    }
  }, [center, zoom, locations, focusLatest, map]);
  return null;
}

const createDriverIcon = (role: string, isNavigating = false) => {
  const color = role === 'truck_driver' ? '#22d3ee' : '#f59e0b';
  const emoji = role === 'truck_driver' ? '🚛' : '🏍️';
  const size = isNavigating ? 52 : 44;
  return L.divIcon({
    className: '',
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;">
        <div style="position:absolute;inset:0;border-radius:50%;background:${color}44;animation:ping 1.5s cubic-bezier(0,0,.2,1) infinite;"></div>
        <div style="position:absolute;inset:4px;border-radius:50%;background:${isNavigating ? color + '30' : color + '15'};border:${isNavigating ? '3px' : '2px'} solid ${color};display:flex;align-items:center;justify-content:center;font-size:${isNavigating ? 22 : 18}px;box-shadow:0 0 ${isNavigating ? 20 : 10}px ${color}88;">
          ${emoji}
        </div>
        ${isNavigating ? `<div style="position:absolute;bottom:-4px;left:50%;transform:translateX(-50%);background:${color};color:#000;font-size:9px;font-weight:800;padding:2px 5px;border-radius:4px;white-space:nowrap;">LIVE</div>` : ''}
      </div>
    `,
    iconSize: [size, size + (isNavigating ? 12 : 0)],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
};

const createDestinationIcon = () => L.divIcon({
  className: '',
  html: `
    <div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 12px rgba(239,68,68,0.7));">
      <div style="width:38px;height:38px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:linear-gradient(135deg,#ef4444,#b91c1c);border:3px solid white;box-shadow:0 4px 16px rgba(239,68,68,0.5);">
        <div style="transform:rotate(45deg);width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:16px;">🏁</div>
      </div>
      <div style="width:3px;height:16px;background:linear-gradient(#ef4444,transparent);border-radius:2px;margin-top:-2px;"></div>
    </div>
  `,
  iconSize: [38, 56],
  iconAnchor: [19, 56],
  popupAnchor: [0, -56],
});

// Find closest index on route polyline to a given position
function findClosestIndex(coords: [number, number][], pos: [number, number]): number {
  let min = Infinity;
  let idx = 0;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineDistance(coords[i], pos);
    if (d < min) { min = d; idx = i; }
  }
  return idx;
}

function TripRoute({ trip, currentLocation, isDriver = false, routeCoords: externalCoords, routeProgress }: {
  trip: TripResponse;
  currentLocation?: MapLocation;
  isDriver?: boolean;
  routeCoords?: [number, number][];
  routeProgress?: number;
}) {
  const [fetchedCoords, setFetchedCoords] = useState<[number, number][]>([]);
  const originLat = currentLocation?.latitude ?? trip.originLat;
  const originLng = currentLocation?.longitude ?? trip.originLng;

  useEffect(() => {
    if (externalCoords && externalCoords.length > 0) return; // use external if provided
    let cancelled = false;
    fetchRoute(originLat, originLng, trip.destinationLat, trip.destinationLng).then(coords => {
      if (cancelled) return;
      setFetchedCoords(coords.length > 0 ? coords : [[originLat, originLng], [trip.destinationLat, trip.destinationLng]]);
    });
    return () => { cancelled = true; };
  }, [originLat, originLng, trip.destinationLat, trip.destinationLng, externalCoords]);

  const allCoords = externalCoords && externalCoords.length > 0 ? externalCoords : fetchedCoords;

  // Split route into traveled + remaining
  const splitIdx = (() => {
    if (routeProgress !== undefined) return routeProgress;
    if (currentLocation && allCoords.length > 0) {
      return findClosestIndex(allCoords, [currentLocation.latitude, currentLocation.longitude]);
    }
    return 0;
  })();

  const traveledCoords = allCoords.slice(0, splitIdx + 1);
  const remainingCoords = allCoords.slice(splitIdx);

  const destIcon = createDestinationIcon();

  return (
    <>
      {/* Traveled portion — dim gray */}
      {traveledCoords.length > 1 && (
        <Polyline
          positions={traveledCoords}
          color="rgba(148,163,184,0.35)"
          weight={5}
          lineCap="round"
          lineJoin="round"
        />
      )}

      {/* Remaining route — bright outline + fill */}
      {remainingCoords.length > 1 && (
        <>
          {/* Outer glow */}
          <Polyline
            positions={remainingCoords}
            color={isDriver ? 'rgba(59,130,246,0.3)' : 'rgba(239,68,68,0.2)'}
            weight={12}
            lineCap="round"
            lineJoin="round"
          />
          {/* Main route line */}
          <Polyline
            positions={remainingCoords}
            color={isDriver ? '#3b82f6' : '#ef4444'}
            weight={5}
            opacity={0.95}
            lineCap="round"
            lineJoin="round"
          />
          {/* Inner highlight */}
          <Polyline
            positions={remainingCoords}
            color={isDriver ? '#93c5fd' : '#fca5a5'}
            weight={2}
            opacity={0.7}
            lineCap="round"
            lineJoin="round"
          />
        </>
      )}

      {/* Destination pin */}
      <Marker position={[trip.destinationLat, trip.destinationLng]} icon={destIcon}>
        <Popup>
          <div style={{ minWidth: 165, fontFamily: 'sans-serif', color: '#fff' }}>
            <div style={{ fontSize: 12, color: '#f87171', fontWeight: 700, marginBottom: 4, letterSpacing: 1 }}>🏁 DESTINASYON</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 3 }}>{trip.destinationName.split(',')[0]}</div>
            {trip.destinationName.split(',').length > 1 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>{trip.destinationName.split(',').slice(1, 3).join(',').trim()}</div>
            )}
            {trip.user && (
              <div style={{ fontSize: 12, color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 6, marginTop: 4 }}>
                Driver: <span style={{ color: '#60a5fa', fontWeight: 700 }}>{trip.user.username}</span>
              </div>
            )}
          </div>
        </Popup>
      </Marker>
    </>
  );
}

export default function TrackingMap({
  locations, history = [], activeTrips = [],
  center = [0, 0], zoom = 12,
  focusLatest = false,
  routeCoords, routeProgress
}: TrackingMapProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return <div className="w-full h-full bg-muted rounded-2xl animate-pulse" />;

  const defaultCenter: [number, number] = (center[0] === 0 && center[1] === 0)
    ? SINDANGAN_CENTER
    : clampCenter(center);

  const historyPositions: [number, number][] = history.map(h => [h.latitude, h.longitude]);

  return (
    <div className="w-full h-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 relative z-0">
      <style>{`
        @keyframes ping {
          75%, 100% { transform: scale(2.4); opacity: 0; }
        }
        .leaflet-popup-content-wrapper {
          background: #0f172a !important;
          color: white !important;
          border: 1px solid rgba(255,255,255,0.12) !important;
          border-radius: 16px !important;
          box-shadow: 0 8px 40px rgba(0,0,0,0.7) !important;
          padding: 0 !important;
        }
        .leaflet-popup-content { margin: 14px 16px !important; }
        .leaflet-popup-tip { background: #0f172a !important; }
        .leaflet-popup-close-button { color: rgba(255,255,255,0.4) !important; top: 8px !important; right: 10px !important; }
        .leaflet-control-zoom { display: none; }
      `}</style>

      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        maxBounds={SINDANGAN_BOUNDS}
        maxBoundsViscosity={0.85}
        className="w-full h-full z-0"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <MapController
          center={defaultCenter}
          zoom={zoom}
          locations={locations}
          focusLatest={focusLatest}
        />

        {/* History trail */}
        {historyPositions.length > 1 && (
          <Polyline positions={historyPositions} color="rgba(100,200,255,0.3)" weight={2} dashArray="5, 8" />
        )}

        {/* Active trip routes + destination pins */}
        {activeTrips.map(trip => {
          const driverLoc = locations.find(l =>
            l.user?.id === trip.userId || l.userId === trip.userId
          );
          const isDriverTrip = locations.some(l => l.userId === trip.userId);
          return (
            <TripRoute
              key={trip.id}
              trip={trip}
              currentLocation={driverLoc}
              isDriver={isDriverTrip}
              routeCoords={isDriverTrip ? routeCoords : undefined}
              routeProgress={isDriverTrip ? routeProgress : undefined}
            />
          );
        })}

        {/* Driver markers */}
        {locations.map(loc => {
          const role = loc.user?.role ?? 'truck_driver';
          const hasActiveTrip = activeTrips.some(t => t.userId === (loc.user?.id ?? loc.userId));
          const icon = createDriverIcon(role, hasActiveTrip);
          const activeTrip = activeTrips.find(t => t.userId === (loc.user?.id ?? loc.userId));
          const spd = loc.speed != null ? (loc.speed * 3.6).toFixed(0) : '0';

          return (
            <Marker key={loc.id} position={[loc.latitude, loc.longitude]} icon={icon}>
              <Popup>
                <div style={{ minWidth: 180, fontFamily: 'sans-serif', color: '#fff' }}>
                  {loc.user && (
                    <div style={{ marginBottom: 8, paddingBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ fontSize: 17, fontWeight: 800 }}>
                        {role === 'truck_driver' ? '🚛' : '🏍️'} {loc.user.username}
                      </div>
                      <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: 1.5, marginTop: 2 }}>
                        {role.replace('_', ' ')}
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <span style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: 1 }}>Speed</span>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#22d3ee', fontFamily: 'monospace' }}>{spd} km/h</span>
                  </div>
                  {activeTrip ? (
                    <div style={{ padding: '8px 10px', background: 'rgba(59,130,246,0.12)', borderRadius: 10, border: '1px solid rgba(59,130,246,0.25)' }}>
                      <div style={{ fontSize: 9, color: '#60a5fa', fontWeight: 800, letterSpacing: 1.5, marginBottom: 4 }}>📍 PAPUNTA SA</div>
                      <div style={{ fontSize: 13, color: '#fff', fontWeight: 700 }}>{activeTrip.destinationName.split(',')[0]}</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 11, color: '#475569' }}>Walay aktibong ruta</div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      <div className="absolute inset-0 pointer-events-none border border-white/5 rounded-2xl z-10 shadow-[inset_0_0_60px_rgba(0,0,0,0.3)]" />
    </div>
  );
}
