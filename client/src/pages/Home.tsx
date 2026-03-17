import Navbar from "@/components/layout/Navbar";
import TrackingMap from "@/components/map/TrackingMap";
import { useLatestLocations } from "@/hooks/use-locations";
import { useAllActiveTrips } from "@/hooks/use-trips";
import { Activity, Users, Radio, Navigation, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function Home() {
  const { data: locations = [], isLoading } = useLatestLocations(5000);
  const { data: activeTrips = [] } = useAllActiveTrips(5000);

  const activeDrivers = locations.length;
  const avgSpeed = activeDrivers > 0 
    ? locations.reduce((acc, loc) => acc + (loc.speed || 0), 0) / activeDrivers * 3.6 
    : 0;

  // Enrich locations with user ids for map route matching
  const enrichedLocations = locations.map(loc => ({
    ...loc,
    user: loc.user ? { ...loc.user, id: loc.userId } : undefined,
  }));

  return (
    <div className="min-h-screen bg-background flex flex-col pt-20">
      <Navbar />
      
      <main className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto gap-6 relative">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-secondary/10 rounded-full blur-[120px] pointer-events-none" />

        <div className="flex flex-col md:flex-row justify-between items-end gap-6 relative z-10">
          <div>
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-2">
              Live Vehicle Tracking
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl">
              See all active drivers, their current location, and where they're headed — updated in real time.
            </p>
          </div>
          
          <div className="flex gap-4 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
            <Card className="glass-panel border-white/5 p-4 flex-shrink-0 min-w-[150px] flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-xl">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Active Drivers</p>
                <p className="text-2xl font-bold">{isLoading ? '-' : activeDrivers}</p>
              </div>
            </Card>
            <Card className="glass-panel border-white/5 p-4 flex-shrink-0 min-w-[150px] flex items-center gap-3">
              <div className="p-2 bg-red-500/10 rounded-xl">
                <Navigation className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Active Routes</p>
                <p className="text-2xl font-bold">{activeTrips.length}</p>
              </div>
            </Card>
            <Card className="glass-panel border-white/5 p-4 flex-shrink-0 min-w-[150px] flex items-center gap-3">
              <div className="p-2 bg-green-500/10 rounded-xl">
                <Radio className="w-5 h-5 text-green-500 animate-pulse" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">System</p>
                <p className="text-lg font-bold text-green-500">Live</p>
              </div>
            </Card>
          </div>
        </div>

        {/* Active routes info panel */}
        {activeTrips.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 relative z-10">
            {activeTrips.map(trip => (
              <Card key={trip.id} className="glass-panel border-white/5 p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-red-500/15 flex items-center justify-center shrink-0">
                  {trip.user?.role === 'truck_driver' ? '🚛' : '🏍️'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-semibold text-white text-sm">{trip.user?.username ?? `Driver ${trip.userId}`}</p>
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  </div>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-0.5">
                    <MapPin className="w-3 h-3 text-red-400" />
                    <span className="text-red-300 font-medium truncate">{trip.destinationName.split(',')[0]}</span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{trip.destinationName.split(',').slice(1, 3).join(',')}</p>
                </div>
              </Card>
            ))}
          </div>
        )}

        <div className="flex-1 min-h-[500px] w-full rounded-2xl p-1 glass-panel relative z-10">
          <TrackingMap 
            locations={enrichedLocations}
            activeTrips={activeTrips}
            center={locations.length > 0 ? [locations[0].latitude, locations[0].longitude] : [8.23, 122.98]} 
            zoom={locations.length > 0 ? 11 : 12}
          />
        </div>
      </main>
    </div>
  );
}
