/**
 * @eviav/api-client — cliente HTTP oficial de Eviav.
 *
 * Tipos generados a mano (sincronizados con services/gateway/src/schemas/).
 * Cuando el OpenAPI spec esté GA, regeneramos via openapi-typescript y
 * reemplazamos los tipos manuales por los del spec.
 *
 * Quickstart:
 * ```ts
 * import { EviavClient } from "@eviav/api-client";
 *
 * const eviav = new EviavClient({ apiKey: process.env.EVIAV_API_KEY! });
 *
 * const g = await eviav.geocode("Av. Amazonas, Quito");
 * console.log(g.results[0]); // { name, lat, lon, type }
 *
 * const r = await eviav.directions([[-78.51, -0.22], [-78.48, -0.18]]);
 * console.log(r.routes[0].distance, "m");
 * ```
 */

/* ----------------------------- Tipos públicos ----------------------------- */

export interface EviavClientConfig {
  /** API key con scopes para los servicios que vas a consumir. */
  apiKey: string;
  /** Base URL del API. Default: 'https://api.eviav.com'. */
  baseUrl?: string;
  /** Timeout por request en ms. Default: 20000. */
  timeoutMs?: number;
  /** Cuántos reintentos hacer en errores 5xx o 429. Default: 3. */
  retries?: number;
  /** Fetch custom (para Node viejos sin fetch, o instrumentación). Default: global fetch. */
  fetch?: typeof fetch;
}

/** Shape canónica del error que devuelve el gateway (matches services/gateway/src/errors.ts). */
export interface EviavApiError {
  error: string;
  code: string;
  request_id: string;
  [k: string]: unknown;
}

/** Error tipado que el cliente lanza cuando el gateway responde 4xx/5xx. */
export class EviavError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string;
  readonly retryAfterSec?: number;
  readonly extra: Record<string, unknown>;

  constructor(status: number, body: EviavApiError, retryAfterSec?: number) {
    super(body.error || `Eviav ${status}`);
    this.name = "EviavError";
    this.status = status;
    this.code = body.code || "unknown";
    this.requestId = body.request_id || "req_unknown";
    this.retryAfterSec = retryAfterSec;
    const { error: _e, code: _c, request_id: _r, ...rest } = body;
    void _e; void _c; void _r;
    this.extra = rest;
  }
}

/* ------------------------------ Tipos por SKU ----------------------------- */
// Sincronizados manualmente con services/gateway/src/schemas/.

export type LonLat = [lon: number, lat: number];
export type LatLon = [lat: number, lon: number];

export interface PlaceResult {
  name: string;
  lat: number;
  lon: number;
  type?: string;
  layer?: string;
  [k: string]: unknown;
}

export interface GeocodeOpts { limit?: number; focus?: { lat: number; lon: number } }
export interface GeocodeResponse { results: PlaceResult[] }

export interface ReverseResponse { result: PlaceResult | null }

export interface SearchOpts { focus?: { lat: number; lon: number }; size?: number }
export interface SearchResponse { results: PlaceResult[] }

export interface PlacesOpts { radius?: number; limit?: number }
export interface PlacesResponse { results: Array<{ name: string; lat: number; lon: number; category?: string;[k: string]: unknown }> }

export interface DirectionsOpts {
  /** Devolver rutas alternativas. */
  alternatives?: boolean;
  /** Devolver steps turn-by-turn. */
  steps?: boolean;
  /** Geometría completa o simplificada. Default: true (incluir). */
  overview?: boolean | "full" | "simplified";
}
export interface DirectionsRoute {
  distance: number;
  duration: number;
  geometry?: { type: "LineString"; coordinates: LonLat[] };
  legs?: Array<{ distance: number; duration: number; steps?: unknown[] }>;
}
export interface DirectionsResponse { code: string; routes: DirectionsRoute[]; waypoints?: unknown[] }

export interface MatrixResponse { code: string; durations: number[][]; distances?: number[][];[k: string]: unknown }

export interface OptimizationResponse { code: string; trips: unknown[]; waypoints?: unknown[];[k: string]: unknown }

export interface FleetResponse { code: number; summary: unknown; routes: unknown[]; unassigned?: unknown[];[k: string]: unknown }

export interface MatchResponse { code: string; matchings: unknown[]; tracepoints?: unknown[] }

export interface NearestResponse { code: string; waypoints: unknown[] }

export interface IsochroneOpts {
  /** Minutos separados por coma. Default: "15". */
  contours?: string;
  /** auto | pedestrian | bicycle. Default: auto. */
  costing?: "auto" | "pedestrian" | "bicycle";
  polygons?: boolean;
}
export type IsochroneResponse = unknown; // GeoJSON FeatureCollection passthrough.

export interface TimezoneResponse { tz: string; offset?: number;[k: string]: unknown }

export interface ElevationResponse { lat: number; lon: number; elevation_m: number }

export interface TilequeryOpts { radius?: number; limit?: number }
export interface TilequeryResponse { features: Array<Record<string, unknown>> }

export interface StaticMapOpts {
  center?: LatLon;
  zoom?: number;
  bbox?: [minLon: number, minLat: number, maxLon: number, maxLat: number];
  width?: number;
  height?: number;
  retina?: boolean;
  markers?: string;
  path?: string;
}

export interface GroundingOpts { lat?: number; lon?: number }
export interface GroundingResponse { answer: string }

export interface DatasetItem { id: string; name?: string; layer?: string; bounds?: number[]; minzoom?: number; maxzoom?: number;[k: string]: unknown }
export interface DatasetsResponse { datasets: DatasetItem[] }

/* ---------------------------- Implementación HTTP ------------------------- */

const DEFAULT_BASE_URL = "https://api.eviav.com";
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_RETRIES = 3;

export class EviavClient {
  readonly baseUrl: string;
  readonly #apiKey: string;
  readonly #timeoutMs: number;
  readonly #retries: number;
  readonly #fetch: typeof fetch;

  constructor(config: EviavClientConfig) {
    if (!config.apiKey) throw new Error("EviavClient: apiKey requerido");
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.#apiKey = config.apiKey;
    this.#timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.#retries = config.retries ?? DEFAULT_RETRIES;
    this.#fetch = config.fetch ?? (typeof fetch !== "undefined" ? fetch.bind(globalThis) : (() => {
      throw new Error("EviavClient: fetch no está disponible. Pasá `fetch` en el config para Node < 18 o entornos sin fetch.");
    }));
  }

  /** Cabeceras de autenticación. */
  authHeaders(): Record<string, string> {
    return { "x-api-key": this.#apiKey };
  }

  // ───────────────────── HTTP interno ─────────────────────

  async #request<T>(method: string, path: string, init: { query?: Record<string, unknown>; body?: unknown } = {}): Promise<T> {
    const url = new URL(this.baseUrl + path);
    if (init.query) {
      for (const [k, v] of Object.entries(init.query)) {
        if (v === undefined || v === null) continue;
        url.searchParams.append(k, String(v));
      }
    }

    let lastErr: unknown = null;
    for (let attempt = 0; attempt <= this.#retries; attempt++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), this.#timeoutMs);
      try {
        const r = await this.#fetch(url.toString(), {
          method,
          headers: {
            ...this.authHeaders(),
            ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
            "User-Agent": "@eviav/api-client",
          },
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
          signal: ctrl.signal,
        });
        clearTimeout(t);

        if (r.ok) {
          const ct = r.headers.get("content-type") ?? "";
          if (ct.includes("application/json")) return (await r.json()) as T;
          // Para tiles y static maps, devolvemos Uint8Array.
          const buf = new Uint8Array(await r.arrayBuffer());
          return buf as unknown as T;
        }

        const retryAfter = Number(r.headers.get("retry-after") ?? "0") || undefined;
        const body = (await r.json().catch(() => ({ error: r.statusText, code: "unknown", request_id: r.headers.get("x-request-id") ?? "req_unknown" }))) as EviavApiError;
        const err = new EviavError(r.status, body, retryAfter);

        // Retry: 429 (con Retry-After) y 5xx — backoff exponencial.
        const retriable = r.status === 429 || (r.status >= 500 && r.status < 600);
        if (retriable && attempt < this.#retries) {
          const waitMs = retryAfter ? retryAfter * 1000 : Math.min(30000, 2 ** attempt * 1000);
          await sleep(waitMs);
          lastErr = err;
          continue;
        }
        throw err;
      } catch (e) {
        clearTimeout(t);
        if (e instanceof EviavError) throw e;
        // AbortError o network — retry.
        if (attempt < this.#retries) {
          await sleep(Math.min(30000, 2 ** attempt * 1000));
          lastErr = e;
          continue;
        }
        throw e;
      }
    }
    throw lastErr ?? new Error("EviavClient: retries agotados sin error específico");
  }

  // ───────────────────── SEARCH ─────────────────────

  geocode(q: string, opts: GeocodeOpts = {}): Promise<GeocodeResponse> {
    return this.#request("GET", "/v1/geocode", {
      query: { q, limit: opts.limit, lat: opts.focus?.lat, lon: opts.focus?.lon },
    });
  }

  reverse(lat: number, lon: number): Promise<ReverseResponse> {
    return this.#request("GET", "/v1/reverse", { query: { lat, lon } });
  }

  search(text: string, opts: SearchOpts = {}): Promise<SearchResponse> {
    return this.#request("GET", "/v1/search", {
      query: { text, lat: opts.focus?.lat, lon: opts.focus?.lon, size: opts.size },
    });
  }

  autofill(text: string, opts: SearchOpts = {}): Promise<SearchResponse> {
    return this.#request("GET", "/v1/autofill", {
      query: { text, lat: opts.focus?.lat, lon: opts.focus?.lon, size: opts.size },
    });
  }

  places(lat: number, lon: number, category: string, opts: PlacesOpts = {}): Promise<PlacesResponse> {
    return this.#request("GET", "/v1/places", {
      query: { lat, lon, category, radius: opts.radius, limit: opts.limit },
    });
  }

  geocodeBatch(queries: string[], opts: { limit?: number } = {}): Promise<{ results: Array<{ query: string; results: PlaceResult[] }> }> {
    return this.#request("POST", "/v1/geocode/batch", { body: { queries, limit: opts.limit } });
  }

  // ───────────────────── ROUTING ─────────────────────

  /** Ruta entre 2+ puntos. Coords en formato [lon, lat] (GeoJSON). */
  directions(coordinates: LonLat[], opts: DirectionsOpts = {}): Promise<DirectionsResponse> {
    return this.#request("GET", "/v1/directions", {
      query: {
        coordinates: coordinates.map((c) => `${c[1]},${c[0]}`).join(";"),
        alternatives: opts.alternatives ? "true" : undefined,
        steps: opts.steps ? "true" : undefined,
        overview: opts.overview !== undefined ? String(opts.overview) : undefined,
      },
    });
  }

  matrix(sources: LonLat[], destinations?: LonLat[]): Promise<MatrixResponse> {
    const fmt = (cs: LonLat[]) => cs.map((c) => `${c[1]},${c[0]}`).join(";");
    if (destinations) {
      return this.#request("GET", "/v1/matrix", { query: { sources: fmt(sources), destinations: fmt(destinations) } });
    }
    return this.#request("GET", "/v1/matrix", { query: { coordinates: fmt(sources) } });
  }

  /** TSP single-vehicle. */
  optimize(coordinates: LonLat[], opts: { roundtrip?: boolean } = {}): Promise<OptimizationResponse> {
    // El endpoint espera [lat, lon] en body.coordinates.
    return this.#request("POST", "/v1/optimization", {
      body: { coordinates: coordinates.map((c) => [c[1], c[0]]), roundtrip: opts.roundtrip },
    });
  }

  /** VROOM fleet routing — passthrough del body original. */
  fleet(body: { vehicles: unknown[]; jobs?: unknown[]; shipments?: unknown[]; options?: unknown;[k: string]: unknown }): Promise<FleetResponse> {
    return this.#request("POST", "/v1/fleet", { body });
  }

  match(coordinates: LonLat[]): Promise<MatchResponse> {
    return this.#request("GET", "/v1/match", { query: { coordinates: coordinates.map((c) => `${c[1]},${c[0]}`).join(";") } });
  }

  nearest(point: LonLat, opts: { number?: number } = {}): Promise<NearestResponse> {
    return this.#request("GET", "/v1/nearest", { query: { point: `${point[1]},${point[0]}`, number: opts.number } });
  }

  // ───────────────────── DATA ─────────────────────

  isochrone(lat: number, lon: number, opts: IsochroneOpts = {}): Promise<IsochroneResponse> {
    return this.#request("GET", "/v1/isochrone", {
      query: { lat, lon, contours: opts.contours, costing: opts.costing, polygons: opts.polygons === false ? "false" : undefined },
    });
  }

  timezone(lat: number, lon: number): Promise<TimezoneResponse> {
    return this.#request("GET", "/v1/timezone", { query: { lat, lon } });
  }

  elevation(lat: number, lon: number): Promise<ElevationResponse> {
    return this.#request("GET", "/v1/elevation", { query: { lat, lon } });
  }

  tilequery(lat: number, lon: number, opts: TilequeryOpts = {}): Promise<TilequeryResponse> {
    return this.#request("GET", "/v1/tilequery", { query: { lat, lon, radius: opts.radius, limit: opts.limit } });
  }

  // ───────────────────── MAPS ─────────────────────

  /** Devuelve PNG como Uint8Array — guardalo en disco o pintalo en un <img src>. */
  staticMap(opts: StaticMapOpts): Promise<Uint8Array> {
    return this.#request<Uint8Array>("GET", "/v1/static", {
      query: {
        center: opts.center ? `${opts.center[0]},${opts.center[1]}` : undefined,
        zoom: opts.zoom,
        bbox: opts.bbox ? opts.bbox.join(",") : undefined,
        width: opts.width,
        height: opts.height,
        retina: opts.retina ? "true" : undefined,
        markers: opts.markers,
        path: opts.path,
      },
    });
  }

  /** Tile vector/raster como Uint8Array — para integraciones custom. */
  tile(tileset: string, z: number, x: number, y: number, ext: "pbf" | "png" = "pbf"): Promise<Uint8Array> {
    return this.#request<Uint8Array>("GET", `/v1/tiles/${encodeURIComponent(tileset)}/${z}/${x}/${y}.${ext}`);
  }

  // ───────────────────── DATASETS ─────────────────────

  listDatasets(opts: { layer?: string } = {}): Promise<DatasetsResponse> {
    return this.#request("GET", "/v1/datasets", { query: { layer: opts.layer } });
  }

  /** Tile de un tileset privado de tu org. */
  customTile(id: string, z: number, x: number, y: number, ext: "pbf" = "pbf"): Promise<Uint8Array> {
    return this.#request<Uint8Array>("GET", `/v1/tiles/custom/${encodeURIComponent(id)}/${z}/${x}/${y}.${ext}`);
  }

  // ───────────────────── AI ─────────────────────

  /** Maps Grounding — LLM con contexto del mapa. */
  grounding(query: string, opts: GroundingOpts = {}): Promise<GroundingResponse> {
    return this.#request("POST", "/v1/grounding", { body: { query, lat: opts.lat, lon: opts.lon } });
  }

  aiChat(message: string, opts: { lat?: number; lon?: number } = {}): Promise<{ reply: string;[k: string]: unknown }> {
    return this.#request("POST", "/v1/ai/chat", { body: { message, lat: opts.lat, lon: opts.lon } });
  }

  aiTrip(places: string[], opts: { roundtrip?: boolean } = {}): Promise<{ trips?: unknown[]; narrative?: string;[k: string]: unknown }> {
    return this.#request("POST", "/v1/ai/trip", { body: { places, roundtrip: opts.roundtrip } });
  }

  aiVision(image: string, opts: { hint?: string } = {}): Promise<{ description?: string; location?: { lat: number; lon: number };[k: string]: unknown }> {
    return this.#request("POST", "/v1/ai/vision", { body: { image, hint: opts.hint } });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
