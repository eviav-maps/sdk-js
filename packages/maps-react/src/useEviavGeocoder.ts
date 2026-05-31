import { useEffect, useRef, useState } from "react";
import type { GeocodeResult } from "./types.js";

interface UseGeocoderOptions {
  apiKey: string;
  baseUrl?: string;
  /** Debounce en ms antes de disparar la búsqueda. Default 300. */
  debounceMs?: number;
  /** Sesgo geográfico opcional. */
  lat?: number;
  lon?: number;
  /** Mínimo de caracteres antes de buscar. Default 3. */
  minLength?: number;
}

interface UseGeocoderState {
  results: GeocodeResult[];
  loading: boolean;
  error: string | null;
}

/**
 * Hook de geocoding con debounce — ideal para un input de autocompletado.
 * Devuelve resultados a medida que `query` cambia.
 *
 *   const { results, loading } = useEviavGeocoder(query, { apiKey });
 */
export function useEviavGeocoder(query: string, opts: UseGeocoderOptions): UseGeocoderState {
  const { apiKey, baseUrl = "https://api.eviav.com", debounceMs = 300, lat, lon, minLength = 3 } = opts;
  const [state, setState] = useState<UseGeocoderState>({ results: [], loading: false, error: null });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (query.trim().length < minLength) {
      setState({ results: [], loading: false, error: null });
      return;
    }
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const params = new URLSearchParams({ q: query });
        if (lat !== undefined) params.set("lat", String(lat));
        if (lon !== undefined) params.set("lon", String(lon));
        const r = await fetch(`${baseUrl}/v1/geocode?${params.toString()}`, {
          headers: { "x-api-key": apiKey },
          signal: ctrl.signal,
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = (await r.json()) as { results?: GeocodeResult[] };
        setState({ results: data.results ?? [], loading: false, error: null });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({ results: [], loading: false, error: err instanceof Error ? err.message : "error" });
      }
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [query, apiKey, baseUrl, debounceMs, lat, lon, minLength]);

  return state;
}
