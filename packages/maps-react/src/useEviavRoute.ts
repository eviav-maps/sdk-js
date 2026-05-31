import { useEffect, useState } from "react";
import type { EviavCoord } from "@eviav/maps";
import type { RouteResult } from "./types.js";

interface UseRouteOptions {
  apiKey: string;
  baseUrl?: string;
  /** Perfil de ruteo. Default driving. */
  profile?: "driving" | "walking" | "cycling";
}

interface UseRouteState {
  route: RouteResult | null;
  loading: boolean;
  error: string | null;
}

/**
 * Hook que calcula la ruta entre 2+ puntos. Re-fetcha cuando cambian las
 * coordenadas. Útil para mostrar distancia/duración/geometría reactiva.
 *
 *   const { route } = useEviavRoute([[lon1,lat1],[lon2,lat2]], { apiKey });
 */
export function useEviavRoute(coordinates: EviavCoord[] | null, opts: UseRouteOptions): UseRouteState {
  const { apiKey, baseUrl = "https://api.eviav.com", profile = "driving" } = opts;
  const [state, setState] = useState<UseRouteState>({ route: null, loading: false, error: null });

  // Serializamos coords para usar como dep estable.
  const coordKey = coordinates ? coordinates.map((c) => `${c[0]},${c[1]}`).join(";") : "";

  useEffect(() => {
    if (!coordinates || coordinates.length < 2) {
      setState({ route: null, loading: false, error: null });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    (async () => {
      try {
        const params = new URLSearchParams({ coordinates: coordKey, profile, geometries: "geojson" });
        const r = await fetch(`${baseUrl}/v1/directions?${params.toString()}`, {
          headers: { "x-api-key": apiKey },
          signal: ctrl.signal,
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = (await r.json()) as { routes?: Array<{ distance: number; duration: number; geometry?: GeoJSON.Geometry }> };
        const first = data.routes?.[0];
        setState({
          route: first ? { distance_m: first.distance, duration_s: first.duration, geometry: first.geometry } : null,
          loading: false,
          error: null,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({ route: null, loading: false, error: err instanceof Error ? err.message : "error" });
      }
    })();
    return () => ctrl.abort();
  }, [coordKey, apiKey, baseUrl, profile, coordinates]);

  return state;
}
