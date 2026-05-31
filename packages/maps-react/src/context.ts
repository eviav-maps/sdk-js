import { createContext, useContext } from "react";
import type { EviavMap } from "@eviav/maps";

// Context que expone la instancia EviavMap a los hijos del <EviavMap>.
// Permite que componentes anidados (<EviavMarker>, capas custom) accedan al map.
export interface EviavMapContextValue {
  map: EviavMap | null;
  apiKey: string;
  baseUrl: string;
}

export const EviavMapContext = createContext<EviavMapContextValue | null>(null);

/**
 * Acceso a la instancia del mapa desde cualquier componente dentro de <EviavMap>.
 * Devuelve null hasta que el mapa terminó de montar (load).
 */
export function useEviavMap(): EviavMapContextValue {
  const ctx = useContext(EviavMapContext);
  if (!ctx) {
    throw new Error("useEviavMap debe usarse dentro de <EviavMap>");
  }
  return ctx;
}
