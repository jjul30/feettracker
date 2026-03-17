import { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import { useUser } from "@/hooks/use-auth";
import { useDrivers, useCreateDriver } from "@/hooks/use-drivers";
import { useLatestLocations } from "@/hooks/use-locations";
import { useAllActiveTrips } from "@/hooks/use-trips";
import { useLocation } from "wouter";
import TrackingMap from "@/components/map/TrackingMap";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { UserPlus, ShieldAlert, BadgeInfo, Navigation, MapPin } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@shared/routes";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const formSchema = api.drivers.create.input;

export default function Admin() {
  const { data: user, isLoading: userLoading } = useUser();
  const [, setLocation] = useLocation();
  const { data: drivers = [] } = useDrivers();
  const { data: locations = [] } = useLatestLocations(5000);
  const { data: activeTrips = [] } = useAllActiveTrips(5000);
  const createDriver = useCreateDriver();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { username: "", password: "", role: "truck_driver" }
  });

  if (userLoading) return null;
  if (!user || user.role !== 'admin') {
    setLocation('/');
    return null;
  }

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    createDriver.mutate(values, {
      onSuccess: () => { setIsDialogOpen(false); form.reset(); }
    });
  };

  // Enrich locations with user ids for map matching
  const enrichedLocations = locations.map(loc => ({
    ...loc,
    user: loc.user ? { ...loc.user, id: loc.userId } : undefined,
  }));

  return (
    <div className="min-h-screen bg-background flex flex-col pt-20">
      <Navbar />
      
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col lg:flex-row gap-6">
        
        {/* Left Sidebar */}
        <div className="w-full lg:w-96 flex flex-col gap-5 shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <ShieldAlert className="text-primary w-6 h-6" />
              Admin Dashboard
            </h2>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="icon" data-testid="button-open-register" className="rounded-xl bg-primary text-black">
                  <UserPlus className="w-5 h-5" />
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-panel border-white/10 sm:max-w-[425px] rounded-2xl">
                <DialogHeader>
                  <DialogTitle className="text-2xl text-white">Register Driver</DialogTitle>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
                    <FormField control={form.control} name="username" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white/80">Username</FormLabel>
                        <FormControl>
                          <Input data-testid="input-username" placeholder="driver_name" {...field} className="bg-white/5 border-white/10 rounded-xl h-11" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white/80">Password</FormLabel>
                        <FormControl>
                          <Input data-testid="input-password" type="password" placeholder="••••••••" {...field} className="bg-white/5 border-white/10 rounded-xl h-11" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="role" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white/80">Vehicle Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-role" className="bg-white/5 border-white/10 rounded-xl h-11">
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="bg-popover border-white/10 text-white rounded-xl">
                            <SelectItem value="truck_driver">🚛 Truck Driver</SelectItem>
                            <SelectItem value="motor_driver">🏍️ Motor Driver</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button data-testid="button-submit-driver" type="submit" disabled={createDriver.isPending} className="w-full mt-6 h-12 rounded-xl bg-white text-black font-bold">
                      {createDriver.isPending ? "Registering..." : "Register Driver"}
                    </Button>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Driver List */}
          <Card className="glass-panel border-white/5 p-0 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-white/5">
              <h3 className="font-semibold text-white/90 flex items-center gap-2">
                <BadgeInfo className="w-4 h-4 text-muted-foreground" />
                Registered Drivers
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2 max-h-64">
              {drivers.filter(d => d.role !== 'admin').map(driver => {
                const isActive = locations.some(loc => loc.userId === driver.id);
                const driverTrip = activeTrips.find(t => t.userId === driver.id);
                return (
                  <div key={driver.id} data-testid={`driver-card-${driver.id}`} className="p-3 rounded-xl border border-white/5 bg-white/[0.01] transition-colors">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-medium text-white">
                          {driver.role === 'truck_driver' ? '🚛' : '🏍️'} {driver.username}
                        </p>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider mt-0.5">
                          {driver.role.replace('_', ' ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${isActive ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground'}`} />
                        <span className="text-xs text-muted-foreground">{isActive ? 'Online' : 'Offline'}</span>
                      </div>
                    </div>
                    {driverTrip && (
                      <div className="mt-2 flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-2 py-1.5">
                        <Navigation className="w-3 h-3 text-red-400 shrink-0" />
                        <span className="text-xs text-red-300 truncate font-medium">
                          → {driverTrip.destinationName.split(',')[0]}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
              {drivers.filter(d => d.role !== 'admin').length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No drivers registered yet.
                </div>
              )}
            </div>
          </Card>

          {/* Active Trips */}
          {activeTrips.length > 0 && (
            <Card className="glass-panel border-white/5 p-0 overflow-hidden">
              <div className="p-4 border-b border-white/5">
                <h3 className="font-semibold text-white/90 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-red-400" />
                  Active Routes ({activeTrips.length})
                </h3>
              </div>
              <div className="p-2 space-y-2">
                {activeTrips.map(trip => (
                  <div key={trip.id} className="p-3 rounded-xl bg-red-500/5 border border-red-500/15">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          {trip.user?.username ?? `Driver ${trip.userId}`}
                        </p>
                        <p className="text-xs text-muted-foreground">Going to:</p>
                        <p className="text-sm text-red-300 font-medium truncate">
                          {trip.destinationName.split(',')[0]}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="text-sm text-muted-foreground text-center py-1">
            <span className="text-white font-medium">{locations.length}</span> driver(s) online &bull; <span className="text-white font-medium">{activeTrips.length}</span> route(s) active
          </div>
        </div>

        {/* Map */}
        <div className="flex-1 min-h-[600px] rounded-2xl p-1 glass-panel border-white/10 relative">
          <div className="absolute top-4 right-4 z-10 glass-panel px-4 py-2 rounded-xl border-white/10 text-sm font-mono text-white/80">
            {locations.length} online &bull; {activeTrips.length} routes
          </div>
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
