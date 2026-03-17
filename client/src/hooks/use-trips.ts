import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { z } from "zod";

export function useMyActiveTrip() {
  return useQuery({
    queryKey: [api.trips.myActive.path],
    queryFn: async () => {
      const res = await fetch(api.trips.myActive.path, { credentials: "include" });
      if (res.status === 401) return null;
      if (!res.ok) throw new Error("Failed to fetch active trip");
      const data = await res.json();
      return data;
    },
    refetchInterval: 5000,
  });
}

export function useAllActiveTrips(pollingInterval = 5000) {
  return useQuery({
    queryKey: [api.trips.allActive.path],
    queryFn: async () => {
      const res = await fetch(api.trips.allActive.path);
      if (!res.ok) throw new Error("Failed to fetch active trips");
      return api.trips.allActive.responses[200].parse(await res.json());
    },
    refetchInterval: pollingInterval,
  });
}

export function useStartTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: z.infer<typeof api.trips.start.input>) => {
      const res = await fetch(api.trips.start.path, {
        method: api.trips.start.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Failed to start trip" }));
        throw new Error(err.message || "Failed to start trip");
      }
      return api.trips.start.responses[201].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.trips.myActive.path] });
      queryClient.invalidateQueries({ queryKey: [api.trips.allActive.path] });
    },
  });
}

export function useEndTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(api.trips.end.path, {
        method: api.trips.end.method,
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to end trip");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.trips.myActive.path] });
      queryClient.invalidateQueries({ queryKey: [api.trips.allActive.path] });
    },
  });
}

// Search places — restricted to Sindangan, Zamboanga del Norte area
// viewbox: west, north, east, south (lng_min, lat_max, lng_max, lat_min)
const SINDANGAN_VIEWBOX = '122.55,8.55,123.45,7.95';

export async function searchPlaces(query: string) {
  if (!query.trim()) return [];
  // First try bounded search within Sindangan area
  const bounded = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6&countrycodes=ph&viewbox=${SINDANGAN_VIEWBOX}&bounded=1`,
    { headers: { "Accept-Language": "en" } }
  );
  if (bounded.ok) {
    const data = await bounded.json();
    if (data.length > 0) {
      return data.map((item: any) => ({
        name: item.display_name,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
      }));
    }
  }
  // Fallback: unbounded search biased to Sindangan (shows nearby results first)
  const fallback = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query + ' Sindangan Zamboanga del Norte')}&limit=5&countrycodes=ph`,
    { headers: { "Accept-Language": "en" } }
  );
  if (!fallback.ok) return [];
  const fallbackData = await fallback.json();
  return fallbackData.map((item: any) => ({
    name: item.display_name,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
  }));
}

export interface RouteStep {
  instruction: string;
  distance: number; // meters
  duration: number; // seconds
  maneuverType: string;
  maneuverModifier: string;
  streetName: string;
  location: [number, number]; // [lat, lng]
}

export interface RouteData {
  coords: [number, number][];
  steps: RouteStep[];
  totalDistance: number; // meters
  totalDuration: number; // seconds
}

function buildInstruction(type: string, modifier: string, name: string): string {
  const street = name && name !== '' && name !== 'unknown' ? ` sa ${name}` : '';
  if (type === 'depart') return `Magsugod${street}`;
  if (type === 'arrive') return `Naabot na ang destinasyon`;
  if (type === 'roundabout' || type === 'rotary') return `I-roundabout${street}`;
  if (type === 'exit roundabout' || type === 'exit rotary') return `Gawas sa roundabout${street}`;

  const modMap: Record<string, string> = {
    'uturn': 'Mag-U-turn',
    'sharp right': 'Sharp right',
    'right': 'Liko sa tuo',
    'slight right': 'Medyo tuo',
    'straight': 'Diretso',
    'slight left': 'Medyo wala',
    'left': 'Liko sa wala',
    'sharp left': 'Sharp left',
  };
  const base = modMap[modifier] || 'Diretso';
  return `${base}${street}`;
}

// Fetch road route with turn-by-turn steps from OSRM
export async function fetchRouteWithSteps(
  startLat: number, startLng: number,
  endLat: number, endLng: number
): Promise<RouteData> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${endLng},${endLat}?overview=full&geometries=geojson&steps=true&annotations=false`;
    const res = await fetch(url);
    if (!res.ok) return { coords: [], steps: [], totalDistance: 0, totalDuration: 0 };
    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes?.[0]) return { coords: [], steps: [], totalDistance: 0, totalDuration: 0 };

    const route = data.routes[0];
    const coords: [number, number][] = route.geometry.coordinates.map(
      ([lng, lat]: [number, number]) => [lat, lng]
    );

    const steps: RouteStep[] = [];
    for (const leg of route.legs) {
      for (const step of leg.steps) {
        const type = step.maneuver?.type ?? '';
        const modifier = step.maneuver?.modifier ?? '';
        const name = step.name ?? '';
        const loc = step.maneuver?.location ?? [startLng, startLat];
        steps.push({
          instruction: buildInstruction(type, modifier, name),
          distance: step.distance,
          duration: step.duration,
          maneuverType: type,
          maneuverModifier: modifier,
          streetName: name,
          location: [loc[1], loc[0]], // convert to [lat, lng]
        });
      }
    }

    return {
      coords,
      steps,
      totalDistance: route.distance,
      totalDuration: route.duration,
    };
  } catch {
    return { coords: [], steps: [], totalDistance: 0, totalDuration: 0 };
  }
}

// Simple route coords only (for map display without steps)
export async function fetchRoute(
  startLat: number, startLng: number,
  endLat: number, endLng: number
): Promise<[number, number][]> {
  const data = await fetchRouteWithSteps(startLat, startLng, endLat, endLng);
  return data.coords;
}

// Haversine distance in meters between two [lat,lng] points
export function haversineDistance(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const dLat = (b[0] - a[0]) * Math.PI / 180;
  const dLng = (b[1] - a[1]) * Math.PI / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const aa = sinDLat * sinDLat + Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}
