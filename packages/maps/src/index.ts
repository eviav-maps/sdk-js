/**
 * @eviav/maps — cliente JavaScript oficial de Eviav Maps.
 *
 * Wrapper sobre MapLibre GL JS que auto-configura los tiles autenticados
 * de Eviav y agrega helpers para los casos de uso comunes (rutas, markers,
 * fit bounds, attribution). MapLibre se re-exporta tal cual — todo el API
 * que ya conocés (capas, sources, popups, controls, eventos) funciona igual.
 *
 * Quickstart:
 * ```ts
 * import { EviavMap } from "@eviav/maps";
 *
 * const map = new EviavMap({
 *   container: "map",
 *   apiKey: import.meta.env.VITE_EVIAV_API_KEY,
 *   style: "streets",
 *   center: [-78.48, -0.18],
 *   zoom: 12,
 * });
 *
 * // helpers Eviav:
 * map.addEviavMarkers([{ lon: -78.48, lat: -0.18, label: "Quito" }]);
 * await map.addEviavRoute([[-78.51, -0.22], [-78.48, -0.12]]);
 * ```
 *
 * Reglas de seguridad:
 *   · Una API key con scope `tiles` (solo) puede ir en el browser. Restringí
 *     dominios en el dashboard de Eviav para que no se pueda abusar.
 *   · Para llamadas a otros SKUs (geocoding, routing, etc.) usá @eviav/api-client
 *     desde tu backend con una key con scopes completos.
 */

import maplibregl, {
  Map as MapLibreMap,
  type MapOptions as MapLibreOptions,
  Marker,
  Popup,
  LngLatBounds,
  type LngLatLike,
  type GeoJSONSource,
} from "maplibre-gl";

/** Re-export TODO MapLibre para que el usuario no necesite instalarlo aparte. */
export * from "maplibre-gl";
export { maplibregl };

/** Estilos de mapa pre-construidos servidos por Eviav. */
export type EviavStyle = "streets" | "satellite" | "terrain" | "hybrid";

/** Configuración de un EviavMap. Extiende las opciones de MapLibre. */
export interface EviavMapOptions extends Omit<MapLibreOptions, "style" | "container"> {
  /** Selector CSS, ID o HTMLElement donde renderizar. */
  container: HTMLElement | string;
  /** API key de Eviav (scope `tiles` mínimo). Si no se pasa, se asume modo demo (capped). */
  apiKey: string;
  /** Estilo predefinido O URL absoluta a un style.json custom. Default: 'streets'. */
  style?: EviavStyle | string;
  /** Base URL del API. Default: 'https://api.eviav.com'. Sobreescribir solo para self-hosted/staging. */
  baseUrl?: string;
}

/** Coordenada para helpers Eviav — siempre [lon, lat] (formato GeoJSON). */
export type EviavCoord = [lon: number, lat: number];

/** Spec de marker para `addEviavMarkers()`. */
export interface EviavMarkerSpec {
  lon: number;
  lat: number;
  label?: string;
  color?: string;
}

const DEFAULT_BASE_URL = "https://api.eviav.com";
const ROUTE_LAYER_ID = "eviav-route-line";
const ROUTE_SOURCE_ID = "eviav-route";

function buildStyleUrl(baseUrl: string, style: string, apiKey: string): string {
  if (style.startsWith("http://") || style.startsWith("https://")) {
    return style;
  }
  const sep = baseUrl.endsWith("/") ? "" : "/";
  return `${baseUrl}${sep}v1/tiles/${style}/style.json?apikey=${encodeURIComponent(apiKey)}`;
}

/**
 * EviavMap — extensión de MapLibre.Map con autenticación y helpers Eviav.
 *
 * Todos los métodos de MapLibre siguen disponibles via la instancia
 * (map.addLayer, map.on, etc.). Los helpers Eviav son métodos extra
 * convenientes para los casos típicos.
 */
export class EviavMap extends MapLibreMap {
  /** API key con la que se construyó este mapa (para usar en otras requests). */
  public readonly apiKey: string;
  /** Base URL del API que sirve los tiles. */
  public readonly baseUrl: string;

  constructor(options: EviavMapOptions) {
    const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    const style = options.style ?? "streets";
    const styleUrl = buildStyleUrl(baseUrl, style, options.apiKey);

    super({
      ...options,
      container: options.container,
      style: styleUrl,
      // Atribución por defecto: Eviav + OSM + Maptiler (datos OSM).
      attributionControl: false,
    });

    this.apiKey = options.apiKey;
    this.baseUrl = baseUrl;

    // Attribution control con créditos Eviav.
    this.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution:
          '© <a href="https://eviav.com" target="_blank">Eviav</a>' +
          ' · © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
      }),
    );
  }

  /**
   * Agrega N markers al mapa de una. Cada marker puede tener label (Popup
   * al click) y color custom. Devuelve los Marker instances para poder
   * removerlos después con `.remove()`.
   */
  addEviavMarkers(markers: EviavMarkerSpec[]): Marker[] {
    return markers.map((m) => {
      const marker = new Marker({ color: m.color ?? "#FF6A1A" })
        .setLngLat([m.lon, m.lat])
        .addTo(this);
      if (m.label) {
        marker.setPopup(new Popup({ offset: 24 }).setHTML(`<strong>${escapeHtml(m.label)}</strong>`));
      }
      return marker;
    });
  }

  /**
   * Dibuja una ruta como LineString sobre el mapa. Acepta coordenadas
   * pre-calculadas O las pide al endpoint /v1/directions con la misma key.
   *
   * Si la ruta ya existe (mismo ROUTE_SOURCE_ID), se actualiza la geometría.
   * Para tener múltiples rutas simultáneas, usá las APIs nativas de MapLibre
   * (addSource + addLayer).
   */
  async addEviavRoute(coords: EviavCoord[]): Promise<void> {
    if (coords.length < 2) throw new Error("addEviavRoute necesita al menos 2 coordenadas [lon, lat].");

    // GET /v1/directions con las coords (formato lat,lon;lat,lon).
    const param = coords.map((c) => `${c[1]},${c[0]}`).join(";");
    const url = `${this.baseUrl}/v1/directions?coordinates=${encodeURIComponent(param)}&steps=false`;
    const r = await fetch(url, { headers: { "x-api-key": this.apiKey } });
    if (!r.ok) throw new Error(`Eviav ${r.status} en /v1/directions — ${await r.text()}`);
    const data = await r.json();
    const geometry = data?.routes?.[0]?.geometry as { type: "LineString"; coordinates: EviavCoord[] } | undefined;
    if (!geometry) throw new Error("Sin geometría en la respuesta de /v1/directions");

    const source = this.getSource(ROUTE_SOURCE_ID);
    if (source && "setData" in source) {
      (source as maplibregl.GeoJSONSource).setData({ type: "Feature", geometry, properties: {} });
    } else {
      this.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: { type: "Feature", geometry, properties: {} },
      });
      this.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        paint: {
          "line-color": "#FF6A1A",
          "line-width": 4,
          "line-opacity": 0.9,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });
    }

    this.fitBoundsToCoords(geometry.coordinates, { padding: 60 });
  }

  /**
   * Centra el viewport para que contenga TODAS las coordenadas dadas.
   * Útil después de cargar markers o rutas.
   */
  fitBoundsToCoords(coords: EviavCoord[] | LngLatLike[], opts: { padding?: number } = {}): void {
    if (coords.length === 0) return;
    const bounds = new LngLatBounds();
    for (const c of coords) bounds.extend(c as LngLatLike);
    this.fitBounds(bounds, { padding: opts.padding ?? 40, maxZoom: 16, duration: 600 });
  }

  // ── Capa de tráfico (probe-data) ────────────────────────────────────────
  private _trafficOn = false;
  private _trafficRefresh?: () => void;

  /**
   * Muestra la capa de tráfico estilo Google Maps: pinta las calles por nivel
   * de congestión (verde/amarillo/rojo/rojo-oscuro) usando GET /v1/traffic.
   * Se actualiza al moverse el mapa. Llamá `hideTraffic()` para quitarla.
   */
  async showTraffic(): Promise<void> {
    const SRC = "eviav-traffic";
    const LYR = "eviav-traffic-line";
    this._trafficOn = true;

    const refresh = (): void => {
      if (!this._trafficOn) return;
      const b = this.getBounds();
      const bbox = `${b.getWest()},${b.getSouth()},${b.getEast()},${b.getNorth()}`;
      void fetch(`${this.baseUrl}/v1/traffic?bbox=${bbox}`, {
        headers: { "x-api-key": this.apiKey },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((fc) => {
          if (!fc || !this._trafficOn) return;
          const existing = this.getSource(SRC) as GeoJSONSource | undefined;
          if (existing) {
            existing.setData(fc);
            return;
          }
          this.addSource(SRC, { type: "geojson", data: fc });
          this.addLayer({
            id: LYR,
            type: "line",
            source: SRC,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 14, 3, 17, 6],
              "line-color": [
                "match",
                ["get", "congestion"],
                "free", "#2E8F5E",      // verde
                "moderate", "#E2A52A",  // amarillo
                "heavy", "#E2562A",     // rojo
                "severe", "#9C2823",    // rojo oscuro
                "#9AA0A6",              // sin dato
              ],
            },
          });
        })
        .catch(() => {
          /* best-effort: el tráfico nunca rompe el mapa */
        });
    };

    this._trafficRefresh = refresh;
    this.on("moveend", refresh);
    refresh();
  }

  /** Quita la capa de tráfico. */
  hideTraffic(): void {
    this._trafficOn = false;
    if (this._trafficRefresh) this.off("moveend", this._trafficRefresh);
    if (this.getLayer("eviav-traffic-line")) this.removeLayer("eviav-traffic-line");
    if (this.getSource("eviav-traffic")) this.removeSource("eviav-traffic");
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
