import { useEffect, useRef, useState, type ReactNode } from "react";
import { EviavMap as EviavMapGL, type EviavStyle, type EviavCoord } from "@eviav/maps";
import { EviavMapContext } from "./context.js";

export interface EviavMapProps {
  /** API key de Eviav (scope tiles mínimo). */
  apiKey: string;
  /** Centro inicial [lon, lat]. */
  center?: EviavCoord;
  /** Zoom inicial. */
  zoom?: number;
  /** Estilo predefinido o URL custom. Default: streets. */
  style?: EviavStyle | string;
  /** Base URL del API (self-hosted/staging). */
  baseUrl?: string;
  /** Alto del contenedor. Default 400px. */
  height?: number | string;
  /** Clase CSS extra para el contenedor. */
  className?: string;
  /** Callback cuando el mapa terminó de cargar. */
  onLoad?: (map: EviavMapGL) => void;
  /** Hijos (markers, capas) — reciben el map via context. */
  children?: ReactNode;
}

/**
 * Componente React que monta un EviavMap (MapLibre). SSR-safe: solo monta en el
 * cliente. Expone la instancia via context para componentes anidados.
 */
export function EviavMap({
  apiKey,
  center = [-78.48, -0.18],
  zoom = 12,
  style = "streets",
  baseUrl,
  height = 400,
  className,
  onLoad,
  children,
}: EviavMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<EviavMapGL | null>(null);
  const [map, setMap] = useState<EviavMapGL | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const instance = new EviavMapGL({
      container: containerRef.current,
      apiKey,
      style,
      baseUrl,
      center,
      zoom,
    });
    mapRef.current = instance;
    instance.on("load", () => {
      setMap(instance);
      onLoad?.(instance);
    });
    return () => {
      instance.remove();
      mapRef.current = null;
      setMap(null);
    };
    // Solo montar una vez — cambios de center/zoom se manejan con métodos del map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={containerRef} className={className} style={{ width: "100%", height }}>
      {map && (
        <EviavMapContext.Provider value={{ map, apiKey, baseUrl: baseUrl ?? "https://api.eviav.com" }}>
          {children}
        </EviavMapContext.Provider>
      )}
    </div>
  );
}
