# Finances

Aplicación web para seguir tu patrimonio y tu cartera de inversiones (acciones, ETFs y criptomonedas):
registra tus posiciones, obtén cotizaciones actualizadas y visualiza la evolución de tu patrimonio y tus
plusvalías, en total y por activo.

**Tus datos se guardan solo en el navegador del dispositivo que usas** (IndexedDB). No hay cuentas ni base
de datos en el servidor: cualquiera con el enlace puede usar la app, pero cada persona y cada dispositivo
ve solo su propia cartera.

## Funcionalidades

- **Cartera**: alta, edición y eliminación de activos (ticker, nombre, tipo, divisa, ISIN opcional).
  - Modo **cantidad + precio medio** (rápido) o **compra a compra** (fecha, cantidad, precio y comisión).
  - Compras y ventas posteriores, con coste medio ponderado y plusvalía realizada.
- **Cotizaciones**: Yahoo Finance (acciones, ETFs, tipos de cambio) y CoinGecko (cripto), con caché,
  límite de peticiones y estados de carga y error.
- **Divisas**: todo se muestra en **EUR**. Si un activo cotiza en otra divisa (p. ej. USD), el valor actual
  usa el tipo de cambio de hoy y el coste usa el del día de cada compra.
- **Resumen**: patrimonio, capital invertido, plusvalía latente (€ y %), variación de hoy y plusvalía
  realizada; evolución del patrimonio vs. capital invertido (1M, 3M, 6M, año, 1A, todo); reparto por activo
  o tipo; filtro por tipo de activo; tabla con peso, rentabilidad y precio actual vs. precio medio.

## Arquitectura

```
Navegador                                        Servidor (Vercel)
┌───────────────────────────────┐                ┌──────────────────────────────┐
│ Next.js (React, client)       │  /api/quotes   │ Route handlers               │
│  ├─ IndexedDB (Dexie)         │  /api/history  │  ├─ validación (zod)         │
│  │   activos + movimientos    │  /api/search   │  ├─ límite por IP            │──► Yahoo Finance
│  ├─ React Query (caché)       │ ─────────────► │  ├─ caché TTL + dedupe       │──► CoinGecko
│  └─ cálculos (lib/portfolio,  │  solo símbolos │  └─ Cache-Control (CDN)      │
│     lib/history) + Recharts   │                └──────────────────────────────┘
└───────────────────────────────┘
```

- **Next.js 16 (App Router) + TypeScript estricto + Tailwind CSS 4 + Recharts.**
- **Persistencia**: IndexedDB mediante [Dexie](https://dexie.org) (`src/lib/db.ts`). Al servidor solo se
  envían los símbolos a cotizar, nunca cantidades ni precios.
- **Modelo**: `Asset` + `Transaction`. El modo "cantidad + precio medio" se guarda como una única compra,
  así los dos modos comparten los mismos cálculos.
- **Cálculos puros y con tests** (`src/lib/portfolio.ts`, `src/lib/history.ts`): coste medio ponderado,
  plusvalías, pesos y la serie diaria de patrimonio (con forward-fill en fines de semana y festivos).
- **Datos de mercado** (`src/lib/market/`): un módulo por proveedor detrás de `index.ts`. Para cambiar de
  proveedor basta con añadir otro módulo con la misma forma.

### Caché y límites

| Capa | Qué hace |
| --- | --- |
| Navegador (React Query) | Cotizaciones frescas 60 s, refresco cada 5 min; históricos 6 h. Reintentos con backoff. |
| CDN de Vercel | `Cache-Control: s-maxage` + `stale-while-revalidate` en las rutas `/api`. |
| Servidor | Caché en memoria con TTL, deduplicación de peticiones simultáneas y *stale-if-error*. |
| Servidor | Límite de peticiones por IP (`RATE_LIMIT_PER_MINUTE`) y reintentos ante 429/5xx. |

Las criptos se piden en una sola llamada a CoinGecko, y los históricos se descargan una vez por activo
(desde su primer movimiento) y se reutilizan para cualquier rango.

## Estructura

```
src/
  app/
    page.tsx                 Resumen (métricas, gráficas, filtros)
    cartera/page.tsx         Lista de activos y alta
    cartera/[id]/page.tsx    Detalle de activo y movimientos
    api/{quotes,history,search}/route.ts
  components/                UI (tablas, gráficas, formularios, diálogos)
  lib/
    types.ts                 Modelo de dominio
    db.ts, repo.ts           IndexedDB y operaciones CRUD
    schemas.ts               Validación (zod)
    portfolio.ts, history.ts Cálculos (con tests *.test.ts)
    market/                  Proveedores, caché, límite de peticiones
    client/                  Llamadas a la API y hooks
```

## Desarrollo local

Requisitos: **Node.js 22 LTS** o superior (ver `.nvmrc`).

```bash
npm install
cp .env.example .env.local   # opcional: ninguna variable es obligatoria
npm run dev                  # http://localhost:3000
```

Scripts:

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build de producción y servidor |
| `npm test` | Tests unitarios (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |

### Variables de entorno

Todas son opcionales; están documentadas en [`.env.example`](.env.example).

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `COINGECKO_API_KEY` | — | Clave "Demo" gratuita de CoinGecko, para un límite de peticiones mayor. |
| `RATE_LIMIT_PER_MINUTE` | `60` | Peticiones por minuto e IP que aceptan las rutas `/api`. |
| `QUOTE_CACHE_SECONDS` | `60` | Caché de cotizaciones en el servidor y el CDN. |
| `HISTORY_CACHE_SECONDS` | `21600` | Caché de históricos diarios (6 h). |

`.env` y `.env.*` están en `.gitignore`: nunca se suben claves al repositorio.

## Despliegue en Vercel

1. Entra en [vercel.com](https://vercel.com) con tu cuenta de GitHub y pulsa **Add New → Project**.
2. Importa el repositorio `joangm02/Finances` (Vercel detecta Next.js automáticamente).
3. (Opcional) Añade las variables de entorno de la tabla anterior en **Settings → Environment Variables**.
4. Pulsa **Deploy**. Cada `git push` a `main` vuelve a desplegar la app.

No hace falta base de datos: los datos viven en el navegador de cada usuario.

## Limitaciones conocidas

- **Datos por dispositivo**: la cartera del móvil y la del ordenador son independientes, y se pierden si
  borras los datos del sitio en el navegador.
- **Yahoo Finance no es una API oficial**: puede limitar peticiones o cambiar sin aviso. La caché lo
  suaviza, y el proveedor se puede sustituir en `src/lib/market/`.
- **CoinGecko gratuito** solo da 365 días de histórico: antes de esa fecha, la gráfica valora las criptos al
  precio de compra.
- El límite por IP es por instancia del servidor (orientativo, no estricto).
- Las cotizaciones son informativas y pueden llevar retraso.

## Convención de commits

Se usan [Conventional Commits](https://www.conventionalcommits.org/es/): un commit por funcionalidad, con
`feat(área):`, `fix(área):`, `chore:`, `docs:`, `test:`… Por ejemplo:

```
feat(cartera): importar movimientos desde CSV
fix(market): reintentar cuando Yahoo devuelve 429
```

## Ideas para siguientes iteraciones

- Exportar/importar la cartera en JSON (copia de seguridad o pasarla a otro dispositivo).
- Dividendos y su rentabilidad.
- Importar movimientos desde el CSV de tu broker.
- Valor manual para activos sin cotización (fondos por ISIN, depósitos…).
- PWA instalable en el móvil.
