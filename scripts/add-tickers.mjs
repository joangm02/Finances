#!/usr/bin/env node
/**
 * Añade a data/tickers.json los símbolos de un texto como
 * "Activar precios: VUAA.DE, ASML.AS". Lo usa el workflow add-ticker.yml
 * cuando abres un issue desde el botón «Activar precios» de la app.
 * Escribe en GITHUB_OUTPUT `added` (lista separada por espacios).
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const SYMBOL_RE = /^[A-Z0-9.^=\-]{1,24}$/;
const text = process.argv[2] ?? "";
const list = (text.split(":")[1] ?? "")
  .split(/[\s,;]+/)
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);
const valid = list.filter((s) => SYMBOL_RE.test(s));

const file = "data/tickers.json";
const data = JSON.parse(readFileSync(file, "utf8"));
const tickers = Array.isArray(data) ? data : data.tickers;
const added = valid.filter((s) => !tickers.includes(s));
tickers.push(...added);
writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

console.log(added.length ? `Añadidos: ${added.join(", ")}` : "Nada que añadir");
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `added=${added.join(" ")}\nrequested=${valid.join(" ")}\n`);
}
