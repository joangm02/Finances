# Finances

Aplicación web para seguir tu patrimonio y tu cartera de inversiones (acciones, ETFs y criptomonedas):
registra tus posiciones, obtén cotizaciones actualizadas y visualiza la evolución de tu patrimonio y tus
plusvalías, en total y por activo.

🌐 **Abrir la app: https://joangm02.github.io/Finances/**

**Tus datos se guardan solo en el navegador del dispositivo que usas** (IndexedDB). No hay cuentas ni base
de datos: cualquiera con el enlace puede usar la app, pero cada persona y cada dispositivo ve solo su propia
cartera.

## Funcionalidades

- **Invierto cada mes** (la forma más rápida si tienes un plan en Revolut): al añadir o editar un activo
  pones **desde qué fecha y cuántos € al mes**; si cambiaste el importe o lo pausaste, añades otro tramo
  («+ Cambié el importe»). La app compra cada aportación al **precio real de ese día** (fin de semana o
  festivo → siguiente día hábil) y calcula acciones, invertido y precio medio exactos. Si sigues
  invirtiendo, **cada mes se añade sola** la nueva aportación. Las compras y ventas sueltas que añadas a
  mano se conservan aparte del plan.
- **Añadir en dos pasos**: escribe el código, el nombre o el **ISIN** (`VUAA`, `Apple`, `Inditex`,
  `IE00BFMXXD54`, `bitcoin`…), elige el resultado y pon solo **cantidad y precio medio**. Ves al momento lo invertido, el valor de hoy y la
  rentabilidad. Si no sabes cuántas acciones tienes, en **Indica tu posición con** elige *Valor actual*
  (valor de la posición ÷ precio actual, que se rellena con la cotización y puedes cambiar) o *Invertido*
  (total aportado ÷ precio medio) y la app calcula las acciones. En **Fechas de compra** eliges *Una fecha*, *Varias* o *No la sé*. Con *Varias* (p. ej.
  si inviertes cada mes) pones la primera compra y **Cada mes** rellena una fecha al mes hasta hoy; puedes
  quitar o añadir fechas. La cantidad se reparte a partes iguales entre ellas, todas al precio medio.
  Si alguna compra fue a otro precio, **+ Añadir compra a otro precio**.
  - **Pensado para Revolut (España)**: muestra un resultado por producto, en la cotización que
    ofrece Revolut: ETFs UCITS en euros (primero Xetra), acciones de EE. UU. en Nasdaq/NYSE en USD
    y acciones europeas en su bolsa de origen (Madrid, Xetra, París…). Oculta réplicas, ADR, ETFs de
    Londres en libras, memecoins y acciones "tokenizadas".
  - Para acciones en dólares, el precio medio se puede escribir **en USD o en €** (botón $/€ dentro
    del campo). En euros, tu coste queda exactamente como lo escribes y la plusvalía en euros incluye
    el efecto del tipo de cambio.
  - Si quieres más detalle, en la ficha del activo puedes registrar **compra a compra** (fecha, cantidad,
    precio y comisión) y ventas.
    Las compras sin fecha muestran **«Sin fecha · añadir fecha»** para completarla, y «Editar posición»
    también permite cambiar las fechas (una, varias o ninguna).
- **Borrar todo**: al final de la pestaña Cartera, elimina toda la cartera de este dispositivo
  (pide escribir «BORRAR» para confirmar).
- **Cotizaciones**: acciones, ETFs y tipos de cambio de Yahoo Finance, publicados cada ~30 min por una
  GitHub Action; cripto de CoinGecko en tiempo real.
  - **ETFs al precio de Revolut**: Revolut (España/EEE) ejecuta los ETF vía Upvest en **Tradegate** y muestra
    el último precio negociado. Para los ETF con ISIN en [`data/isins.json`](data/isins.json), el precio
    actual se toma de Tradegate (la ficha lo indica: «Precio de Tradegate, como Revolut»); el histórico
    sigue siendo el de Yahoo. Si Tradegate falla o su precio se aleja más de un 3 % del de Yahoo, se usa
    Yahoo. Con caché, reintentos y estados de carga y error.
- **Divisas**: todo se muestra en **EUR**. Si un activo cotiza en otra divisa (p. ej. USD), el valor actual
  usa el tipo de cambio de hoy y el coste usa el del día de cada compra.
- **Resumen**: patrimonio, capital invertido, plusvalía latente (€ y %), variación de hoy y plusvalía
  realizada; evolución del patrimonio vs. capital invertido (1M, 3M, 6M, año, 1A, todo); reparto por activo
  o tipo; filtro por tipo de activo; tabla con peso, rentabilidad y precio actual vs. precio medio.
- **Plusvalías para la renta (IRPF)**: las ventas se calculan por **FIFO** (lo primero que compraste es
  lo primero que vendes, art. 37.2 de la Ley del IRPF), en euros con el cambio de cada fecha. El resumen
  muestra ganancias, pérdidas y neto por ejercicio con el detalle de cada venta (transmisión,
  adquisición y resultado). Es orientativo: no aplica la regla de los dos meses ni incluye dividendos.
  Tras una venta parcial, el precio medio es el de los lotes que te quedan, por lo que puede diferir
  del que muestra Revolut (que usa coste medio).

## Arquitectura

La web es **100% estática** y se publica en **GitHub Pages**. Como Yahoo Finance no permite peticiones
desde el navegador (CORS), sus precios los descarga una **GitHub Action** y se publican como JSON junto a
la web. CoinGecko sí lo permite, así que las cripto se piden en directo.

```
GitHub Actions (cada ~30 min y en cada push)            GitHub Pages
┌──────────────────────────────────────────┐           ┌─────────────────────────────┐
│ scripts/fetch-prices.mjs                 │  build +  │ HTML/JS estático (Next.js)  │
│  data/tickers.json ──► Yahoo Finance     │ ────────► │ /prices/index.json          │
│  precios + histórico 10 años + divisas   │  deploy   │ /prices/history/<sym>.json  │
└──────────────────────────────────────────┘           └──────────────┬──────────────┘
                                                                      │
                     Navegador ◄──────────────────────────────────────┘
                     ├─ IndexedDB (Dexie): activos y movimientos (solo en este dispositivo)
                     ├─ CoinGecko en directo (cripto, CORS)
                     ├─ React Query + localStorage (caché)
                     └─ cálculos (lib/portfolio, lib/history) + gráficas (Recharts)
```

- **Next.js 16 (exportación estática) + TypeScript estricto + Tailwind CSS 4 + Recharts.**
- **Persistencia**: IndexedDB mediante [Dexie](https://dexie.org) (`src/lib/db.ts`). Tus cantidades y
  precios nunca salen del navegador.
- **Modelo**: `Asset` + `Transaction`. El modo "cantidad + precio medio" se guarda como una única compra,
  así los dos modos comparten los mismos cálculos.
- **Cálculos puros y con tests** (`src/lib/portfolio.ts`, `src/lib/history.ts`): lotes FIFO,
  plusvalías, pesos y la serie diaria de patrimonio (con forward-fill en fines de semana y festivos).
- **Datos de mercado** (`src/lib/market/`): `feed.ts` (precios publicados por la Action) y
  `coingecko.ts`, detrás de `index.ts`.

### Buscador y activación de precios

El buscador combina tres fuentes, todas accesibles desde el navegador:

- Los tickers que ya tienen precio publicado ([`data/tickers.json`](data/tickers.json), ~120 ETFs y
  acciones habituales en Revolut: ETFs UCITS en EUR, grandes de EE. UU., Europa y el IBEX).
- [Twelve Data](https://twelvedata.com) (`symbol_search`, sin clave; acepta ISIN) para cualquier otro ETF
  o acción; su bolsa (MIC) se traduce al sufijo de Yahoo: `XETR → .DE`, `XAMS → .AS`, `XMAD → .MC`…
  De cada producto se elige la cotización que ofrecería Revolut (`src/lib/market/symbols.ts`).
- CoinGecko para criptomonedas (solo el top 500 por capitalización, como el catálogo de Revolut).

Si eliges un ETF o una acción que aún no tiene precio, la app te ofrece **Activar precios**: abre GitHub
con un issue ya rellenado (`Activar precios: VWRA.L`). Al pulsar *Create*, el workflow
[`add-ticker.yml`](.github/workflows/add-ticker.yml) añade el símbolo a `data/tickers.json`, vuelve a
publicar la web y cierra el issue; en unos minutos tienes su precio e histórico. Solo se ejecuta para issues
abiertos por el dueño del repositorio. Mientras tanto, el activo se valora a tu precio medio.

La lista es pública (es un repositorio público), pero solo contiene tickers: nunca cantidades ni importes.
Las cripto no hace falta activarlas.

### Diseño

Tema oscuro con acentos índigo-violeta, pensado primero para el móvil: barra inferior con botón central
**+** para añadir, formularios como hoja inferior y tarjetas con avatar, peso y rentabilidad de cada
posición. En escritorio, la misma app con barra superior y dos columnas.

### Caché, frecuencia y límites

| Capa | Qué hace |
| --- | --- |
| GitHub Action | Cada 30 min de lunes a viernes de 7:00 a 21:30 UTC, una vez al día el fin de semana y en cada push. Si Yahoo falla con un ticker, reutiliza el último dato publicado. |
| Navegador | React Query: cripto fresca 60 s y refresco cada 5 min; feed revisado cada 5 min. |
| Navegador | Caché con TTL, deduplicación de peticiones y *stale-if-error*; el histórico de CoinGecko se guarda en localStorage 6 h. |
| Navegador | Reintentos con espera exponencial ante 429/5xx. |

## Estructura

```
data/tickers.json            Tickers de acciones/ETFs con precios publicados
data/isins.json              ISIN de los ETF para tomar el precio de Tradegate (Revolut)
scripts/fetch-prices.mjs     Descarga de precios (la ejecuta la GitHub Action)
scripts/add-tickers.mjs      Añade símbolos a la lista (issue "Activar precios: …")
.github/workflows/deploy.yml Build + precios + publicación en GitHub Pages
.github/workflows/add-ticker.yml  Activa precios desde un issue
src/
  app/
    page.tsx                 Resumen (métricas, gráficas, filtros)
    cartera/page.tsx         Lista de activos
    cartera/activo/page.tsx  Detalle de activo (?id=…) y movimientos
  components/                UI: AddAssetDialog (buscar → cantidad + precio medio), HeroCard,
                             PositionsTable, gráficas, ui.tsx (Modal, Segmented, pills…)
  lib/
    config.ts                Ruta base y enlaces a GitHub
    types.ts                 Modelo de dominio
    db.ts, repo.ts           IndexedDB y operaciones CRUD
    schemas.ts               Validación (zod)
    portfolio.ts, history.ts Cálculos (con tests *.test.ts)
    market/                  Feed de precios, CoinGecko, buscador (Twelve Data), caché
    client/                  Llamadas a la API y hooks
```

## Desarrollo local

Requisitos: **Node.js 22 LTS** o superior (ver `.nvmrc`).

```bash
npm install
npm run prices   # descarga los precios de data/tickers.json a public/prices/
npm run dev      # http://localhost:3000
```

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run prices` | Descarga precios e históricos de Yahoo a `public/prices/` |
| `npm run build` | Exportación estática en `out/` |
| `npm test` | Tests unitarios (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |

Las variables (todas opcionales y no secretas) están documentadas en [`.env.example`](.env.example).
`.env` y `.env.*` están en `.gitignore`.

## Publicación (GitHub Pages)

Ya está configurada: el workflow [`deploy.yml`](.github/workflows/deploy.yml) compila, descarga precios y
publica en cada push a `main` y de forma programada. Para forzar una actualización: pestaña **Actions →
Publicar en GitHub Pages → Run workflow**.

> GitHub desactiva los workflows programados si el repositorio pasa 60 días sin actividad; en ese caso
> aparece un botón para reactivarlos en la pestaña Actions.

## Limitaciones conocidas

- **Precios de acciones y ETFs cada ~30 min** (las ejecuciones programadas de GitHub pueden retrasarse),
  y solo para los tickers de `data/tickers.json` (se añaden con "Activar precios"). Las cripto van en
  tiempo real.
- Las posiciones **sin fecha** se dibujan en la gráfica de evolución como si las tuvieras desde el inicio
  del rango elegido. Para una evolución exacta, añade la fecha de compra.
- **Datos por dispositivo**: la cartera del móvil y la del ordenador son independientes, y se pierden si
  borras los datos del sitio en el navegador.
- **Yahoo Finance no es una API oficial**: puede limitar peticiones o cambiar sin aviso.
- **CoinGecko gratuito** solo da 365 días de histórico: antes de esa fecha, la gráfica valora las criptos al
  precio de compra.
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
