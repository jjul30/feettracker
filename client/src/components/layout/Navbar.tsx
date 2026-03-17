import { Link, useLocation } from "wouter";
import { useUser, useLogout } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Navigation2, LogOut, Map, LayoutDashboard, User as UserIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Navbar() {
  const { data: user, isLoading } = useUser();
  const logout = useLogout();
  const [location] = useLocation();

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass-panel border-b-0 border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
            <div className="bg-primary/10 p-2 rounded-xl">
              <Navigation2 className="w-6 h-6 text-primary" />
            </div>
            <span className="font-display font-bold text-xl tracking-tight text-white">
              V-Track<span className="text-primary">.io</span>
            </span>
          </Link>

          <div className="flex items-center gap-4">
            {isLoading ? (
              <div className="flex gap-4">
                <Skeleton className="h-10 w-24 rounded-lg bg-white/5" />
                <Skeleton className="h-10 w-10 rounded-lg bg-white/5" />
              </div>
            ) : user ? (
              <>
                {user.role === 'admin' && (
                  <Link href="/admin">
                    <Button variant={location === '/admin' ? 'secondary' : 'ghost'} className="gap-2 rounded-xl font-medium">
                      <LayoutDashboard className="w-4 h-4" />
                      Dashboard
                    </Button>
                  </Link>
                )}
                {(user.role === 'truck_driver' || user.role === 'motor_driver') && (
                  <Link href="/driver">
                    <Button variant={location === '/driver' ? 'secondary' : 'ghost'} className="gap-2 rounded-xl font-medium">
                      <Map className="w-4 h-4" />
                      Tracking
                    </Button>
                  </Link>
                )}
                
                <div className="h-6 w-px bg-white/10 mx-2 hidden sm:block" />
                
                <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground bg-white/5 py-2 px-4 rounded-full">
                  <UserIcon className="w-4 h-4" />
                  <span>{user.username}</span>
                  <span className="text-xs uppercase tracking-wider text-primary ml-2 font-bold">{user.role.replace('_', ' ')}</span>
                </div>

                <Button 
                  variant="ghost" 
                  size="icon"
                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors"
                  onClick={() => logout.mutate()}
                  disabled={logout.isPending}
                  title="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </Button>
              </>
            ) : (
              <Link href="/login">
                <Button className="rounded-xl px-6 font-semibold bg-white text-black hover:bg-white/90 shadow-[0_0_20px_rgba(255,255,255,0.2)] transition-all hover:scale-105 active:scale-95">
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
