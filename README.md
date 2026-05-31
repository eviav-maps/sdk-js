# Eviav JavaScript/TypeScript SDKs

SDKs oficiales de [Eviav](https://eviav.com) — plataforma de mapas e
infraestructura geoespacial para LATAM. Monorepo con los paquetes publicados en
npm bajo el scope `@eviav`.

## Paquetes

| Paquete | npm | Descripción |
|---|---|---|
| [`@eviav/maps`](./packages/maps) | [`@eviav/maps`](https://www.npmjs.com/package/@eviav/maps) | Wrapper de MapLibre GL JS con auth, estilo Eviav, tráfico (`showTraffic`), 3D y helpers. |
| [`@eviav/api-client`](./packages/api-client) | [`@eviav/api-client`](https://www.npmjs.com/package/@eviav/api-client) | Cliente HTTP tipado del API REST (geocoding, routing, places, isócronas, IA, etc.). |
| [`@eviav/maps-react`](./packages/maps-react) | [`@eviav/maps-react`](https://www.npmjs.com/package/@eviav/maps-react) | Componentes y hooks de React sobre `@eviav/maps`. |

## Instalación

```bash
npm install @eviav/maps          # mapas interactivos
npm install @eviav/api-client    # cliente del API
npm install @eviav/maps-react    # React
```

## Documentación

- API y guías: <https://eviav.com/docs>
- OpenAPI spec: <https://api.eviav.com/openapi.json>

## Licencia

MIT — ver [LICENSE](./LICENSE).
