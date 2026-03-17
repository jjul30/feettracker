import { useQuery, useMutation } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { z } from "zod";

export function useLatestLocations(pollingInterval = 5000) {
  return useQuery({
    queryKey: [api.locations.latest.path],
    queryFn: async () => {
      const res = await fetch(api.locations.latest.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch latest locations");
      return api.locations.latest.responses[200].parse(await res.json());
    },
    refetchInterval: pollingInterval,
  });
}

export function useLocationHistory(userId: number | undefined) {
  return useQuery({
    queryKey: [api.locations.history.path, userId],
    queryFn: async () => {
      if (!userId) return [];
      const url = buildUrl(api.locations.history.path, { userId });
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch location history");
      return api.locations.history.responses[200].parse(await res.json());
    },
    enabled: !!userId,
  });
}

export function useUpdateLocation() {
  return useMutation({
    mutationFn: async (data: z.infer<typeof api.locations.update.input>) => {
      const res = await fetch(api.locations.update.path, {
        method: api.locations.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });

      if (!res.ok) throw new Error("Failed to update location");
      return api.locations.update.responses[201].parse(await res.json());
    },
  });
}
