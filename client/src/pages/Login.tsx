import { useState } from "react";
import { useLogin, useUser } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Navigation2, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = useLogin();
  const { data: user, isLoading } = useUser();
  const [, setLocation] = useLocation();

  if (isLoading) return null;
  
  if (user) {
    if (user.role === 'admin') setLocation('/admin');
    else setLocation('/driver');
    return null;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate({ username, password });
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Aesthetic Background Elements */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-secondary/10 rounded-full blur-[120px] pointer-events-none"></div>
      
      {/* Decorative grid pattern */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdHRoIGQ9Ik0gNDAgMCBMIDAgMCAwIDQwIiBmaWxsPSJub25lIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC4wMykiIHN0cm9rZS13aWR0aD0iMSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0idXJsKCNncmlkKSIvPjwvc3ZnPg==')] opacity-50 pointer-events-none"></div>

      <Card className="w-full max-w-md p-8 glass-panel border-white/10 shadow-2xl relative z-10 rounded-2xl">
        <div className="flex flex-col items-center mb-8">
          <div className="bg-primary/10 p-4 rounded-2xl mb-4 border border-primary/20">
            <Navigation2 className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-3xl font-display font-bold text-white tracking-tight">System Access</h1>
          <p className="text-muted-foreground mt-2 text-center">Authenticate to access tracking systems.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {login.error && (
            <Alert variant="destructive" className="bg-destructive/10 border-destructive/20 text-destructive rounded-xl">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="ml-2 font-medium">
                {login.error.message}
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80 ml-1">Username</label>
            <Input 
              required
              type="text" 
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="bg-background/50 border-white/10 text-white placeholder:text-white/30 h-12 rounded-xl focus:ring-primary focus:border-primary transition-all"
              placeholder="operator_01"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-white/80 ml-1">Passkey</label>
            <Input 
              required
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-background/50 border-white/10 text-white placeholder:text-white/30 h-12 rounded-xl focus:ring-primary focus:border-primary transition-all"
              placeholder="••••••••"
            />
          </div>

          <Button 
            type="submit" 
            className="w-full h-12 rounded-xl text-black bg-white hover:bg-white/90 font-bold text-lg shadow-[0_0_20px_rgba(255,255,255,0.15)] transition-all hover:scale-[1.02] active:scale-[0.98]"
            disabled={login.isPending}
          >
            {login.isPending ? "Authenticating..." : "Initialize Session"}
          </Button>
        </form>

        <div className="mt-8 text-center border-t border-white/5 pt-6">
          <p className="text-xs text-muted-foreground">Authorized personnel only. All access attempts are logged.</p>
        </div>
      </Card>
    </div>
  );
}
