// @eviav/maps-react — componentes y hooks de React sobre @eviav/maps.
//
// Quickstart:
//   import { EviavMap, useEviavMap } from "@eviav/maps-react";
//   import "maplibre-gl/dist/maplibre-gl.css";
//
//   <EviavMap apiKey={KEY} center={[-78.48, -0.18]} zoom={12} />
//
// SSR-safe: el componente solo monta MapLibre en el cliente (useEffect).
export { EviavMap } from "./EviavMap.js";
export type { EviavMapProps } from "./EviavMap.js";
export { useEviavMap, EviavMapContext } from "./context.js";
export { useEviavGeocoder } from "./useEviavGeocoder.js";
export { useEviavRoute } from "./useEviavRoute.js";
export type { GeocodeResult, RouteResult } from "./types.js";
