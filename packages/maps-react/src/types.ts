// Tipos compartidos por los hooks. Espejo (subset) de las respuestas del gateway.
export interface GeocodeResult {
  place_id: string;
  label: string;
  lat: number;
  lon: number;
  confidence?: number;
}

export interface RouteResult {
  distance_m: number;
  duration_s: number;
  geometry?: GeoJSON.Geometry;
}
