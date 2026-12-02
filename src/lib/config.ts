/** Ruta base de la web (vacía en local, "/Finances" en GitHub Pages). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** Repositorio de GitHub (owner/nombre), para enlazar a la lista de tickers. */
export const GITHUB_REPO = process.env.NEXT_PUBLIC_GITHUB_REPO || "joangm02/Finances";

/** Enlace para editar la lista de tickers en GitHub (web o app móvil). */
export const TICKERS_EDIT_URL = `https://github.com/${GITHUB_REPO}/edit/main/data/tickers.json`;

/** Abre un issue ya rellenado; el workflow add-ticker.yml activa los precios al crearlo. */
export function activatePricesUrl(symbols: string[]): string {
  const title = `Activar precios: ${symbols.join(", ")}`;
  const body =
    "Pulsa **Create** (o *Submit new issue*) y no cambies el título.\n\n" +
    "Un workflow añadirá estos símbolos a `data/tickers.json`, volverá a publicar la web y cerrará este issue. " +
    "En unos minutos tendrás los precios en la app.";
  return `https://github.com/${GITHUB_REPO}/issues/new?${new URLSearchParams({ title, body })}`;
}

/** Enlace para buscar el símbolo correcto en Yahoo Finance. */
export const yahooLookupUrl = (q: string) => `https://finance.yahoo.com/lookup/?s=${encodeURIComponent(q)}`;
