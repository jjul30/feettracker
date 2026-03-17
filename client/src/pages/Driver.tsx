import { useEffect, useState, useRef, useCallback } from "react";
import Navbar from "@/components/layout/Navbar";
import { useUser } from "@/hooks/use-auth";
import { useUpdateLocation } from "@/hooks/use-locations";
import {
  useMyActiveTrip, useStartTrip, useEndTrip, searchPlaces,
  fetchRouteWithSteps, haversineDistance, formatDistance, formatDuration,
  type RouteData,
} from "@/hooks/use-trips";
import { useLocation } from "wouter";
import TrackingMap from "@/components/map/TrackingMap";
import { Card } from "@/components/ui/card";
import {
  MapPin, Zap, Power, AlertTriangle, Navigation, Search, X, Flag, Radio,
  ArrowUp, ArrowUpRight, ArrowUpLeft, RotateCcw, ChevronDown, ChevronUp,
  Clock, List
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface PlaceResult { name: string; lat: number; lng: number; }

// Map maneuver type+modifier → icon
function ManeuverIcon({ type, modifier, size = 40 }: { type: string; modifier: string; size?: number }) {
  const cls = `text-white`;
  const iconSize = size;

  const getArrow = () => {
    if (type === 'arrive') return <Flag style={{ width: iconSize, height: iconSize }} className={cls} />;
    if (type === 'depart') return <Navigation style={{ width: iconSize, height: iconSize }} className={cls} />;
    if (type === 'roundabout' || type === 'rotary' || type === 'exit roundabout') {
      return <RotateCcw style={{ width: iconSize, height: iconSize }} className={cls} />;
    }
    if (modifier === 'uturn') return <RotateCcw style={{ width: iconSize, height: iconSize }} className="text-red-400" />;
    if (modifier === 'right' || modifier === 'sharp right') {
      return (
        <svg style={{ width: iconSize, height: iconSize }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /><line x1="12" y1="5" x2="19" y2="5" /><line x1="19" y1="5" x2="19" y2="14" />
        </svg>
      );
    }
    if (modifier === 'left' || modifier === 'sharp left') {
      return (
        <svg style={{ width: iconSize, height: iconSize }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /><line x1="12" y1="5" x2="5" y2="5" /><line x1="5" y1="5" x2="5" y2="14" />
        </svg>
      );
    }
    if (modifier === 'slight right') return <ArrowUpRight style={{ width: iconSize, height: iconSize }} className={cls} />;
    if (modifier === 'slight left') return <ArrowUpLeft style={{ width: iconSize, height: iconSize }} className={cls} />;
    return <ArrowUp style={{ width: iconSize, height: iconSize }} className={cls} />;
  };

  return <>{getArrow()}</>;
}

// Waze-like navigation HUD overlay
function NavigationHUD({
  routeData, currentStep, currentLoc, totalRemaining, timeRemaining, onEnd,
  destinationName
}: {
  routeData: RouteData;
  currentStep: number;
  currentLoc: { lat: number; lng: number } | null;
  totalRemaining: number;
  timeRemaining: number;
  onEnd: () => void;
  destinationName: string;
}) {
  const [showSteps, setShowSteps] = useState(false);
  const step = routeData.steps[currentStep];
  const nextStep = routeData.steps[currentStep + 1];

  if (!step) return null;

  const distToNext = currentLoc && step.location
    ? haversineDistance([currentLoc.lat, currentLoc.lng], step.location)
    : step.distance;

  return (
    <>
      {/* Top instruction card */}
      <div className="absolute top-4 left-4 right-4 z-20 pointer-events-auto">
        <div style={{
          background: 'linear-gradient(135deg, rgba(15,23,42,0.97), rgba(30,41,59,0.97))',
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          padding: '16px 20px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {/* Arrow */}
            <div style={{
              width: 64, height: 64, borderRadius: 16,
              background: step.maneuverType === 'arrive' ? 'rgba(34,197,94,0.2)' : 'rgba(59,130,246,0.25)',
              border: `2px solid ${step.maneuverType === 'arrive' ? 'rgba(34,197,94,0.5)' : 'rgba(59,130,246,0.4)'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <ManeuverIcon type={step.maneuverType} modifier={step.maneuverModifier} size={32} />
            </div>

            {/* Instruction */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'white', lineHeight: 1.2, marginBottom: 4 }}>
                {step.instruction}
              </div>
              {step.streetName && step.streetName !== '' && step.maneuverType !== 'arrive' && (
                <div style={{ fontSize: 13, color: 'rgba(148,163,184,1)', fontWeight: 500 }}>
                  {step.streetName}
                </div>
              )}
            </div>

            {/* Distance to next turn */}
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#60a5fa', lineHeight: 1 }}>
                {formatDistance(distToNext)}
              </div>
              <div style={{ fontSize: 11, color: 'rgba(148,163,184,1)', marginTop: 2 }}>
                {step.maneuverType === 'arrive' ? 'to destination' : 'to next turn'}
              </div>
            </div>
          </div>

          {/* Next instruction preview */}
          {nextStep && step.maneuverType !== 'arrive' && (
            <div style={{
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.07)',
              display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'rgba(255,255,255,0.05)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <ManeuverIcon type={nextStep.maneuverType} modifier={nextStep.maneuverModifier} size={16} />
              </div>
              <div style={{ fontSize: 12, color: 'rgba(148,163,184,1)' }}>
                Sunod: <span style={{ color: 'rgba(226,232,240,1)', fontWeight: 600 }}>{nextStep.instruction}</span>
                {nextStep.distance > 0 && <span> — {formatDistance(nextStep.distance)}</span>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom HUD */}
      <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-auto">
        <div style={{
          background: 'linear-gradient(135deg, rgba(15,23,42,0.97), rgba(30,41,59,0.97))',
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 -4px 32px rgba(0,0,0,0.4)',
          padding: '14px 18px',
        }}>
          {/* Destination */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Flag style={{ width: 16, height: 16, color: '#f87171' }} />
            <span style={{ fontSize: 13, fontWeight: 700, color: 'white', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {destinationName.split(',')[0]}
            </span>
            <span style={{ fontSize: 11, color: 'rgba(148,163,184,1)', background: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: '3px 8px' }}>
              LIVE
            </span>
          </div>

          {/* Stats row */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: '10px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#60a5fa' }}>{formatDistance(totalRemaining)}</div>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,1)', marginTop: 2 }}>Nahibilin</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: '10px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#34d399' }}>{formatDuration(timeRemaining)}</div>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,1)', marginTop: 2 }}>ETA</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: '10px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#a78bfa' }}>
                {currentStep + 1}/{routeData.steps.length}
              </div>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,1)', marginTop: 2 }}>Steps</div>
            </div>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setShowSteps(!showSteps)}
              style={{
                flex: 1, height: 44, borderRadius: 12,
                background: 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: 'white', fontWeight: 600, fontSize: 13,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                cursor: 'pointer',
              }}
            >
              <List style={{ width: 16, height: 16 }} />
              {showSteps ? 'Itago' : 'Mga Liko'}
              {showSteps ? <ChevronDown style={{ width: 14, height: 14 }} /> : <ChevronUp style={{ width: 14, height: 14 }} />}
            </button>
            <button
              onClick={onEnd}
              style={{
                flex: 1, height: 44, borderRadius: 12,
                background: 'rgba(239,68,68,0.15)',
                border: '1px solid rgba(239,68,68,0.3)',
                color: '#f87171', fontWeight: 700, fontSize: 13,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                cursor: 'pointer',
              }}
            >
              <X style={{ width: 16, height: 16 }} />
              Tapuson
            </button>
          </div>
        </div>

        {/* Steps list */}
        {showSteps && (
          <div style={{
            marginTop: 8,
            background: 'rgba(15,23,42,0.97)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 16,
            padding: '8px 0',
            maxHeight: 240,
            overflowY: 'auto',
          }}>
            {routeData.steps.map((s, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '10px 16px',
                background: i === currentStep ? 'rgba(59,130,246,0.1)' : 'transparent',
                borderLeft: i === currentStep ? '3px solid #3b82f6' : '3px solid transparent',
              }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: i === currentStep ? 'rgba(59,130,246,0.2)' : 'rgba(255,255,255,0.05)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>
                  <ManeuverIcon type={s.maneuverType} modifier={s.maneuverModifier} size={16} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: i === currentStep ? 700 : 500, color: i === currentStep ? 'white' : 'rgba(226,232,240,0.7)' }}>
                    {s.instruction}
                  </div>
                  {s.streetName && <div style={{ fontSize: 11, color: 'rgba(100,116,139,1)', marginTop: 1 }}>{s.streetName}</div>}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(100,116,139,1)', flexShrink: 0 }}>
                  {formatDistance(s.distance)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export default function Driver() {
  const { data: user, isLoading: userLoading } = useUser();
  const [, setLocation] = useLocation();
  const { data: activeTrip } = useMyActiveTrip();
  const updateLocation = useUpdateLocation();
  const startTrip = useStartTrip();
  const endTrip = useEndTrip();
  const { toast } = useToast();

  const [isTracking, setIsTracking] = useState(false);
  const [currentLoc, setCurrentLoc] = useState<{ lat: number; lng: number; speed: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Search state
  const [destSearch, setDestSearch] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Navigation state
  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [loadingRoute, setLoadingRoute] = useState(false);

  if (userLoading) return null;
  if (!user || (user.role !== 'truck_driver' && user.role !== 'motor_driver')) {
    setLocation('/');
    return null;
  }

  // Load route when trip becomes active
  useEffect(() => {
    if (!activeTrip) { setRouteData(null); setCurrentStep(0); return; }
    const startLat = currentLoc?.lat ?? activeTrip.originLat;
    const startLng = currentLoc?.lng ?? activeTrip.originLng;
    setLoadingRoute(true);
    fetchRouteWithSteps(startLat, startLng, activeTrip.destinationLat, activeTrip.destinationLng)
      .then(data => { setRouteData(data); setCurrentStep(0); })
      .finally(() => setLoadingRoute(false));
  }, [activeTrip?.id]);

  // Update current step based on location
  useEffect(() => {
    if (!routeData || !currentLoc || routeData.steps.length === 0) return;
    let closest = currentStep;
    let minDist = Infinity;
    for (let i = currentStep; i < Math.min(routeData.steps.length, currentStep + 5); i++) {
      const d = haversineDistance([currentLoc.lat, currentLoc.lng], routeData.steps[i].location);
      if (d < minDist) { minDist = d; closest = i; }
    }
    // Advance step if within 30m of the next step's maneuver point
    if (closest > currentStep && minDist < 30) setCurrentStep(closest);
    // Also check if we passed current step's waypoint
    if (currentStep < routeData.steps.length - 1) {
      const distCurrent = haversineDistance([currentLoc.lat, currentLoc.lng], routeData.steps[currentStep].location);
      if (distCurrent < 20) setCurrentStep(s => Math.min(s + 1, routeData.steps.length - 1));
    }
  }, [currentLoc, routeData]);

  const toggleTracking = () => {
    if (isTracking) {
      if (watchIdRef.current !== null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; }
      setIsTracking(false);
      toast({ title: "Tracking Stopped" });
    } else {
      if (!("geolocation" in navigator)) { setError("GPS not supported by your browser."); return; }
      setError(null);
      setIsTracking(true);
      toast({ title: "Tracking Started", description: "Your location is now being shared live." });
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, speed: pos.coords.speed };
          setCurrentLoc({ lat: loc.latitude, lng: loc.longitude, speed: loc.speed });
          updateLocation.mutate(loc);
        },
        (err) => { setError(`GPS Error: ${err.message}`); setIsTracking(false); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
    }
  };

  useEffect(() => () => { if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current); }, []);

  const handleSearchChange = (val: string) => {
    setDestSearch(val);
    setShowResults(true);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!val.trim()) { setSearchResults([]); return; }
    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      const results = await searchPlaces(val);
      setSearchResults(results);
      setIsSearching(false);
    }, 500);
  };

  const handleSelectDestination = (place: PlaceResult) => {
    if (!currentLoc) {
      toast({ title: "I-enable ang tracking una", variant: "destructive" });
      return;
    }
    setDestSearch(place.name.split(',')[0]);
    setShowResults(false);
    setSearchResults([]);
    startTrip.mutate({
      destinationName: place.name,
      destinationLat: place.lat,
      destinationLng: place.lng,
      originLat: currentLoc.lat,
      originLng: currentLoc.lng,
      originName: "My Location",
    }, {
      onSuccess: () => toast({ title: "Navigation Started!", description: `Papunta sa ${place.name.split(',')[0]}` }),
      onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
    });
  };

  const handleEndTrip = () => {
    endTrip.mutate(undefined, {
      onSuccess: () => {
        setDestSearch("");
        setRouteData(null);
        setCurrentStep(0);
        toast({ title: "Navigation Ended" });
      }
    });
  };

  const displaySpeed = currentLoc?.speed != null ? (currentLoc.speed * 3.6).toFixed(0) : "0";
  const mapLocations = currentLoc ? [{
    id: 'current', latitude: currentLoc.lat, longitude: currentLoc.lng,
    speed: currentLoc.speed, userId: user.id,
    user: { id: user.id, username: user.username, role: user.role }
  }] : [];
  const tripForMap = activeTrip ? [{ ...activeTrip, user: { id: user.id, username: user.username, role: user.role } }] : [];

  // Compute total remaining distance & time
  const totalRemaining = routeData ? routeData.steps.slice(currentStep).reduce((acc, s) => acc + s.distance, 0) : 0;
  const timeRemaining = routeData ? routeData.steps.slice(currentStep).reduce((acc, s) => acc + s.duration, 0) : 0;

  const isNavigating = !!activeTrip && !!routeData;

  // Find closest route coord to driver position (for traveled/remaining split on map)
  const routeProgress = (() => {
    if (!routeData || !currentLoc || routeData.coords.length === 0) return 0;
    let minDist = Infinity;
    let idx = 0;
    for (let i = 0; i < routeData.coords.length; i++) {
      const d = haversineDistance(routeData.coords[i], [currentLoc.lat, currentLoc.lng]);
      if (d < minDist) { minDist = d; idx = i; }
    }
    return idx;
  })();

  return (
    <div className="min-h-screen bg-background flex flex-col pt-16">
      <Navbar />

      {/* If navigating: full-screen map with overlay HUD */}
      {isNavigating ? (
        <div className="flex-1 relative" style={{ minHeight: 'calc(100vh - 64px)' }}>
          {/* Speed badge top-left corner (not covered by HUD) */}
          <div style={{
            position: 'absolute', top: 168, left: 16, zIndex: 25,
            background: 'rgba(15,23,42,0.95)', border: '2px solid rgba(59,130,246,0.4)',
            borderRadius: 14, padding: '8px 14px', textAlign: 'center',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          }}>
            <div style={{ fontSize: 28, fontWeight: 900, color: '#60a5fa', lineHeight: 1 }}>{displaySpeed}</div>
            <div style={{ fontSize: 10, color: 'rgba(148,163,184,1)', marginTop: 2 }}>km/h</div>
          </div>

          {/* Tracking indicator */}
          <div style={{
            position: 'absolute', top: 168, right: 16, zIndex: 25,
            background: 'rgba(15,23,42,0.95)', border: `1px solid ${isTracking ? 'rgba(34,197,94,0.4)' : 'rgba(255,255,255,0.1)'}`,
            borderRadius: 12, padding: '6px 12px',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: isTracking ? '#22c55e' : '#64748b', animation: isTracking ? 'pulse 1s infinite' : 'none' }} />
            <span style={{ fontSize: 11, color: isTracking ? '#86efac' : '#94a3b8', fontWeight: 600 }}>
              {isTracking ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>

          <TrackingMap
            locations={mapLocations}
            activeTrips={tripForMap}
            center={currentLoc ? [currentLoc.lat, currentLoc.lng] : [8.235, 122.998]}
            zoom={currentLoc ? 16 : 13}
            focusLatest={true}
            routeCoords={routeData?.coords}
            routeProgress={routeProgress}
          />

          <NavigationHUD
            routeData={routeData}
            currentStep={currentStep}
            currentLoc={currentLoc}
            totalRemaining={totalRemaining}
            timeRemaining={timeRemaining}
            onEnd={handleEndTrip}
            destinationName={activeTrip.destinationName}
          />
        </div>
      ) : (
        /* Not navigating: regular control panel */
        <main className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row gap-4 justify-between sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                {user.role === 'truck_driver' ? '🚛' : '🏍️'} Driver Console
              </h1>
              <p className="text-muted-foreground text-sm">{user.username} — {user.role.replace('_', ' ')}</p>
            </div>
            <Button
              onClick={toggleTracking}
              data-testid="button-toggle-tracking"
              className={`rounded-xl font-bold px-6 ${isTracking ? 'bg-destructive/10 text-destructive border border-destructive' : 'bg-primary text-black border border-primary'}`}
            >
              <Power className="w-4 h-4 mr-2" />
              {isTracking ? 'Stop Tracking' : 'Start Tracking'}
            </Button>
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive p-4 rounded-xl flex items-center gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            <Card className="glass-panel border-white/5 p-4 text-center">
              <div className="text-2xl font-bold text-primary">{displaySpeed}</div>
              <div className="text-xs text-muted-foreground mt-1">km/h</div>
            </Card>
            <Card className="glass-panel border-white/5 p-4 text-center">
              <div className={`text-xl font-bold ${isTracking ? 'text-green-400' : 'text-muted-foreground'}`}>
                {isTracking ? '🟢 Live' : '⚫ Off'}
              </div>
              <div className="text-xs text-muted-foreground mt-1">GPS Status</div>
            </Card>
            <Card className="glass-panel border-white/5 p-4 text-center">
              <div className="text-xl font-bold text-muted-foreground">—</div>
              <div className="text-xs text-muted-foreground mt-1">No Route</div>
            </Card>
          </div>

          {/* Destination search */}
          <Card className="glass-panel border-white/5 p-5">
            <div className="flex items-center gap-2 mb-4">
              <Navigation className="w-5 h-5 text-primary" />
              <h2 className="font-bold text-white text-lg">Asa ka moadto?</h2>
            </div>
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  data-testid="input-destination"
                  placeholder={!isTracking ? "I-enable ang GPS tracking una..." : "I-search ang destinasyon (e.g. Sindangan, Liloy...)"}
                  value={destSearch}
                  onChange={e => handleSearchChange(e.target.value)}
                  onFocus={() => setShowResults(true)}
                  disabled={!isTracking}
                  className="pl-10 bg-white/5 border-white/10 rounded-xl h-12 text-white"
                />
                {isSearching && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <div className="w-4 h-4 border-2 border-primary/50 border-t-primary rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {showResults && searchResults.length > 0 && (
                <div className="bg-card border border-white/10 rounded-xl overflow-hidden shadow-2xl">
                  {searchResults.map((place, i) => (
                    <button key={i} data-testid={`button-place-${i}`}
                      onClick={() => handleSelectDestination(place)}
                      className="w-full text-left px-4 py-3 hover:bg-white/5 border-b border-white/5 last:border-0 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <MapPin className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-white font-semibold text-sm">{place.name.split(',')[0]}</p>
                          <p className="text-muted-foreground text-xs truncate">{place.name}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {!isTracking && (
                <p className="text-xs text-muted-foreground text-center">
                  I-click ang "Start Tracking" para ma-enable ang navigation.
                </p>
              )}

              {loadingRoute && (
                <div className="flex items-center justify-center gap-3 py-3 text-muted-foreground text-sm">
                  <div className="w-4 h-4 border-2 border-primary/50 border-t-primary rounded-full animate-spin" />
                  Gi-compute ang ruta...
                </div>
              )}
            </div>
          </Card>

          {/* Map preview */}
          <div className="flex-1 min-h-[350px] rounded-2xl p-1 glass-panel">
            <TrackingMap
              locations={mapLocations}
              activeTrips={tripForMap}
              center={currentLoc ? [currentLoc.lat, currentLoc.lng] : [8.23, 122.98]}
              zoom={currentLoc ? 15 : 12}
              focusLatest={true}
            />
          </div>
        </main>
      )}
    </div>
  );
}
