"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { fetchQuotes, fetchSearch } from "@/lib/client/api";
import { activatePricesUrl, yahooLookupUrl } from "@/lib/config";
import { today } from "@/lib/dates";
import { money, pct, price as fmtPrice } from "@/lib/format";
import type { SearchResult } from "@/lib/market/types";
import { createAsset, planTransactions } from "@/lib/repo";
import { MonthlyPlanForm } from "./MonthlyPlanForm";
import { assetInput, firstError, type TransactionInput } from "@/lib/schemas";
import { ASSET_TYPE_LABEL, BASE_CURRENCY, type AssetType } from "@/lib/types";
import { AssetAvatar } from "./AssetAvatar";
import { IconArrowLeft, IconBolt, IconSearch } from "./icons";
import { ChangePill, Modal, Notice, Segmented, Spinner, focusFirst } from "./ui";
import { AvgPriceField, fxHint, toAssetPrice } from "./AvgPriceField";
import { QuantityField } from "./QuantityField";
import { DateField, datesError, purchaseDates } from "./DateField";
import { datesOf, lastSynced, splitQuantity, type PurchaseDates } from "@/lib/purchases";
import { useFxRate } from "@/lib/client/hooks";

type Step = "search" | "manual" | "details" | "activate";

/** Acepta coma decimal ("12,5"). */
const toNum = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

export function AddAssetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<Step>("search");
  const [picked, setPicked] = useState<SearchResult | null>(null);
  const [livePrice, setLivePrice] = useState<number | undefined>();
  const reset = () => {
    setStep("search");
    setPicked(null);
    setLivePrice(undefined);
  };
  const close = () => {
    reset();
    onClose();
  };

  async function pick(r: SearchResult) {
    setPicked(r);
    setLivePrice(r.price);
    setStep("details");
    if (r.price == null && (r.provider === "coingecko" || r.inFeed)) {
      const key = `${r.provider}:${r.providerId}`;
      const { quotes } = await fetchQuotes([key]).catch(() => ({ quotes: {} as Record<string, never> }));
      const q = quotes[key];
      if (q) setLivePrice(q.price);
    }
  }

  // Al cambiar de paso, el foco va al primer campo marcado (cantidad, búsqueda…).
  useEffect(() => {
    const d = document.querySelector("dialog[open]");
    if (open && d) focusFirst(d);
  }, [step, open]);

  const title =
    step === "search" ? "Añadir activo" : step === "manual" ? "Símbolo manual" : step === "activate" ? "¡Guardado!" : "Tu posición";

  return (
    <Modal open={open} onClose={close} title={title}>
      {step === "search" && <SearchStep onPick={pick} onManual={() => setStep("manual")} />}
      {step === "manual" && <ManualStep onBack={reset} onNext={pick} />}
      {step === "details" && picked && (
        <DetailsStep
          asset={picked}
          livePrice={livePrice}
          onBack={reset}
          onSaved={() => (picked.provider === "yahoo" && !picked.inFeed ? setStep("activate") : close())}
        />
      )}
      {step === "activate" && picked && <ActivateStep symbol={picked.providerId} onDone={close} />}
    </Modal>
  );
}

function SearchStep({ onPick, onManual }: { onPick: (r: SearchResult) => void; onManual: () => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const search = useQuery({
    queryKey: ["search", q.toLowerCase()],
    queryFn: () => fetchSearch(q),
    enabled: q.length >= 2,
    staleTime: 60 * 60_000,
  });
  const results = search.data ?? [];
  const groups: { title: string; items: SearchResult[] }[] = [
    { title: "Con precio al momento", items: results.filter((r) => r.provider === "yahoo" && r.inFeed) },
    { title: "Acciones y ETFs", items: results.filter((r) => r.provider === "yahoo" && !r.inFeed) },
    { title: "Cripto", items: results.filter((r) => r.provider === "coingecko") },
  ].filter((g) => g.items.length);

  return (
    <div className="space-y-4">
      <label className="relative block">
        <span className="sr-only">Buscar activo</span>
        <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          data-autofocus
          className="input h-12 pl-11 text-base"
          placeholder="VUAA, Apple, bitcoin o un ISIN…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        {search.isFetching && <Spinner className="absolute right-4 top-1/2 -translate-y-1/2 text-muted" />}
      </label>

      {search.error && <Notice tone="error">{search.error.message}</Notice>}
      {q.length >= 2 && search.data && results.length === 0 && (
        <Notice>No encuentro “{q}”. Prueba con el código (ticker) o introduce el símbolo manualmente.</Notice>
      )}
      {q.length < 2 && (
        <p className="px-1 text-sm text-muted">
          Escribe el código de tu ETF o acción (p. ej. <b>VUAA</b>, <b>IWDA</b>, <b>SAN</b>) o el nombre de una cripto.
        </p>
      )}

      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.title}</p>
          <ul className="overflow-hidden rounded-2xl border border-border">
            {g.items.map((r) => (
              <li key={`${r.provider}:${r.providerId}`} className="border-b border-border last:border-0">
                <button
                  type="button"
                  onClick={() => onPick(r)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface-2"
                >
                  <AssetAvatar symbol={r.symbol} logo={r.logo} type={r.type} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{r.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {r.providerId}
                      {r.exchange ? ` · ${r.exchange}` : ""}
                      {r.currency ? ` · ${r.currency}` : ""} · {ASSET_TYPE_LABEL[r.type]}
                    </span>
                  </span>
                  {r.price != null && r.currency ? (
                    <span className="tabular shrink-0 text-sm font-semibold">{fmtPrice(r.price, r.currency)}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <button type="button" className="px-1 text-sm font-medium text-accent hover:underline" onClick={onManual}>
        ¿No aparece? Introducir el símbolo de Yahoo Finance
      </button>
    </div>
  );
}

function ManualStep({ onBack, onNext }: { onBack: () => void; onNext: (r: SearchResult) => void }) {
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState(BASE_CURRENCY);
  const [type, setType] = useState<AssetType>("etf");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const s = symbol.trim().toUpperCase();
        if (!s) return;
        onNext({
          provider: "yahoo",
          providerId: s,
          symbol: s.split(".")[0] ?? s,
          name: name.trim() || s,
          type,
          currency,
        });
      }}
    >
      <div>
        <label className="label" htmlFor="m-symbol">
          Símbolo de Yahoo Finance
        </label>
        <input
          id="m-symbol"
          data-autofocus
          className="input uppercase"
          placeholder="p. ej. VUAA.DE, SAN.MC, AAPL"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
        />
        <a
          href={yahooLookupUrl(symbol || name)}
          target="_blank"
          rel="noreferrer"
          className="mt-1.5 inline-block text-xs font-medium text-accent hover:underline"
        >
          Buscar el símbolo en Yahoo Finance ↗
        </a>
      </div>
      <div>
        <label className="label" htmlFor="m-name">
          Nombre (opcional)
        </label>
        <input id="m-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="m-cur">
            Divisa
          </label>
          <select id="m-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {["EUR", "USD", "GBP", "CHF", "DKK", "SEK", "NOK", "JPY", "CAD"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="m-type">
            Tipo
          </label>
          <select id="m-type" className="input" value={type} onChange={(e) => setType(e.target.value as AssetType)}>
            <option value="etf">ETF</option>
            <option value="stock">Acción</option>
          </select>
        </div>
      </div>
      <div className="flex justify-between pt-2">
        <button type="button" className="btn-ghost" onClick={onBack}>
          <IconArrowLeft width={16} height={16} /> Buscar
        </button>
        <button type="submit" className="btn-primary" disabled={!symbol.trim()}>
          Continuar
        </button>
      </div>
    </form>
  );
}

/** Una compra del alta: cantidad, precio y fecha (opcional). */
interface Lot {
  key: number;
  quantity: string;
  price: string;
  dates: PurchaseDates;
}
let lotKey = 0;
const newLot = (over: Partial<Lot> = {}): Lot => ({ key: ++lotKey, quantity: "", price: "", dates: purchaseDates(), ...over });

type DetailsMode = "plan" | "avg";

function DetailsStep({
  asset,
  livePrice,
  onBack,
  onSaved,
}: {
  asset: SearchResult;
  livePrice?: number;
  onBack: () => void;
  onSaved: () => void;
}) {
  const currency = asset.currency ?? BASE_CURRENCY;
  // El plan mensual necesita el histórico de precios (cripto o tickers ya publicados).
  const hasHistory = asset.provider === "coingecko" || !!asset.inFeed;
  const [mode, setMode] = useState<DetailsMode>(hasHistory ? "plan" : "avg");
  const back = (
    <button type="button" className="btn-ghost" onClick={onBack}>
      <IconArrowLeft width={16} height={16} /> Buscar
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
        <AssetAvatar symbol={asset.symbol} logo={asset.logo} type={asset.type} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{asset.name}</p>
          <p className="truncate text-xs text-muted">
            {asset.providerId}
            {asset.exchange ? ` · ${asset.exchange}` : ""} · {currency}
          </p>
        </div>
        {livePrice != null && (
          <div className="tabular text-right">
            <p className="text-[11px] text-muted">Ahora</p>
            <p className="text-sm font-bold">{fmtPrice(livePrice, currency)}</p>
          </div>
        )}
      </div>

      <Segmented
        label="Cómo inviertes"
        size="md"
        value={mode}
        onChange={setMode}
        options={[
          { value: "plan", label: "Invierto cada mes" },
          { value: "avg", label: "Precio medio" },
        ]}
      />
      {mode === "plan" ? (
        hasHistory ? (
          <MonthlyPlanForm
            marketKey={`${asset.provider}:${asset.providerId}`}
            currency={currency}
            livePrice={livePrice}
            footerLeft={back}
            onSave={async (plan, buys) => {
              const meta = assetInput.safeParse({
                provider: asset.provider,
                providerId: asset.providerId,
                symbol: asset.symbol,
                name: asset.name,
                type: asset.type,
                currency,
              });
              if (!meta.success) throw new Error(firstError(meta.error));
              await createAsset(
                { ...meta.data, logo: asset.logo, plan: { ...plan, syncedUntil: lastSynced(buys) } },
                planTransactions(buys, currency),
              );
              onSaved();
            }}
          />
        ) : (
          <div className="space-y-3">
            <Notice>
              Para calcularlo con el precio de cada mes, primero hay que activar los precios de {asset.providerId}. Guárdalo
              ahora con tu <b>precio medio</b> y, cuando tenga precios, cámbialo a «Invierto cada mes» desde la ficha.
            </Notice>
            <button type="button" className="btn-primary w-full" onClick={() => setMode("avg")}>
              Usar precio medio
            </button>
          </div>
        )
      ) : (
        <AvgDetails asset={asset} currency={currency} livePrice={livePrice} back={back} onSaved={onSaved} />
      )}
    </div>
  );
}

function AvgDetails({
  asset,
  currency,
  livePrice,
  back,
  onSaved,
}: {
  asset: SearchResult;
  currency: string;
  livePrice?: number;
  back: ReactNode;
  onSaved: () => void;
}) {
  const [lots, setLots] = useState<Lot[]>(() => [newLot()]);
  const [inEur, setInEur] = useState(false);
  const fx = useFxRate(currency);
  const eur = inEur && currency !== BASE_CURRENCY && fx != null;
  const shownCurrency = eur ? BASE_CURRENCY : currency;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const multi = lots.length > 1;
  const setLot = (key: number, patch: Partial<Lot>) => setLots((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLot = (key: number) => setLots((ls) => ls.filter((l) => l.key !== key));
  const addLot = () => setLots((ls) => [...ls, newLot({ price: livePrice != null && !eur ? String(livePrice).replace(".", ",") : "" })]);

  const parsed = lots.map((l) => ({ ...l, q: toNum(l.quantity), p: toNum(l.price) }));
  const valid = parsed.every((l) => l.q > 0 && l.p > 0 && !datesError(l.dates));
  const qn = parsed.reduce((s, l) => s + (l.q > 0 ? l.q : 0), 0);
  const invested = valid ? parsed.reduce((s, l) => s + l.q * l.p, 0) : 0;
  const value = valid && livePrice != null ? qn * livePrice * (eur ? fx! : 1) : null;

  async function save() {
    const bad = parsed.findIndex((l) => !(l.q > 0 && l.p > 0));
    if (bad >= 0) {
      return setError(multi ? `Compra ${bad + 1}: indica una cantidad y un precio mayores que 0` : "Indica una cantidad y un precio medio mayores que 0");
    }
    const dateErr = parsed.map((l) => datesError(l.dates)).find(Boolean);
    if (dateErr) return setError(dateErr);
    const meta = assetInput.safeParse({
      provider: asset.provider,
      providerId: asset.providerId,
      symbol: asset.symbol,
      name: asset.name,
      type: asset.type,
      currency,
    });
    if (!meta.success) return setError(firstError(meta.error));
    setBusy(true);
    try {
      await createAsset(
        { ...meta.data, logo: asset.logo },
        parsed.flatMap((l): (TransactionInput & { undated: boolean; fxRate?: number })[] => {
          const price = toAssetPrice(l.p, eur, fx);
          const ds = datesOf(l.dates);
          if (ds.length === 0) return [{ side: "buy" as const, quantity: l.q, ...price, fee: 0, date: today(), undated: true }];
          // Varias fechas: la cantidad se reparte a partes iguales, todas al precio medio.
          const qs = splitQuantity(l.q, ds.length);
          return ds.map((date, i) => ({ side: "buy" as const, quantity: qs[i]!, ...price, fee: 0, date, undated: false }));
        }),
      );
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido guardar");
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {lots.map((l, i) => (
        <fieldset key={l.key} className={multi ? "space-y-3 rounded-2xl border border-border p-3" : "space-y-3"}>
          {multi && (
            <legend className="flex w-full items-center justify-between px-1 text-xs font-semibold text-muted">
              <span>Compra {i + 1}</span>
              <button type="button" className="font-medium text-loss hover:underline" onClick={() => removeLot(l.key)}>
                Quitar
              </button>
            </legend>
          )}
          <QuantityField
            id={`d-qty-${l.key}`}
            autoFocus={i === 0}
            quantity={l.quantity}
            onQuantity={(quantity) => setLot(l.key, { quantity })}
            avg={toNum(l.price)}
            livePrice={livePrice != null ? livePrice * (eur ? fx! : 1) : undefined}
            currency={shownCurrency}
            priceField={
              <AvgPriceField
                id={`d-avg-${l.key}`}
                label={multi ? "Precio" : "Precio medio"}
                currency={currency}
                value={l.price}
                onChange={(v) => setLot(l.key, { price: v })}
                inEur={eur}
                onInEurChange={setInEur}
                fx={fx}
              />
            }
          />
          <DateField
            id={`d-date-${l.key}`}
            label={multi ? "Fecha" : "Fechas de compra"}
            value={l.dates}
            quantity={toNum(l.quantity) > 0 ? toNum(l.quantity) : undefined}
            onChange={(dates) => setLot(l.key, { dates })}
          />
        </fieldset>
      ))}
      {eur && <p className="-mt-2 text-xs text-muted">{fxHint(currency, fx!)}</p>}

      <button type="button" className="text-sm font-medium text-accent hover:underline" onClick={addLot}>
        + Añadir compra a otro precio
      </button>

      {valid && (
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border p-3 text-center">
          <div>
            <p className="text-[11px] text-muted">Invertido</p>
            <p className="tabular text-sm font-bold">{money(invested, shownCurrency)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Valor hoy</p>
            <p className="tabular text-sm font-bold">{value != null ? money(value, shownCurrency) : "—"}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Rentabilidad</p>
            {value != null ? (
              <ChangePill x={(value - invested) / invested}>{pct((value - invested) / invested)}</ChangePill>
            ) : (
              <p className="text-sm">—</p>
            )}
          </div>
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-between gap-2">
        {back}
        <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={busy}>
          Guardar
        </button>
      </div>
    </form>
  );
}

function ActivateStep({ symbol, onDone }: { symbol: string; onDone: () => void }) {
  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent-soft text-accent">
        <IconBolt width={26} height={26} />
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold">Activa los precios de {symbol}</p>
        <p className="text-sm text-muted">
          Se abrirá GitHub con todo rellenado: solo pulsa <b>Create</b>. En unos minutos tendrás su precio aquí. Mientras
          tanto se valora a tu precio medio.
        </p>
      </div>
      <a href={activatePricesUrl([symbol])} target="_blank" rel="noreferrer" className="btn-primary w-full" onClick={onDone}>
        <IconBolt width={16} height={16} /> Activar precios
      </a>
      <button type="button" className="text-sm text-muted hover:text-text" onClick={onDone}>
        Ahora no
      </button>
    </div>
  );
}
