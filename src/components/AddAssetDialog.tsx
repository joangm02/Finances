"use client";

import { useState } from "react";
import { fetchQuotes } from "@/lib/client/api";
import { yahooLookupUrl } from "@/lib/config";
import { NOT_IN_FEED } from "@/lib/market";
import { price as fmtPrice } from "@/lib/format";
import type { SearchResult } from "@/lib/market/types";
import { createAsset } from "@/lib/repo";
import { assetInput, firstError, type TransactionInput } from "@/lib/schemas";
import { BASE_CURRENCY, type AssetType, type Provider } from "@/lib/types";
import { AssetSearch } from "./AssetSearch";
import { TickerListHelp } from "./TickerListHelp";
import { emptyDraft, parseDraft, TxFields, type TxDraft } from "./TransactionForm";
import { Modal, Notice, Segmented, Spinner } from "./ui";

type Mode = "position" | "purchases";

interface AssetDraft {
  provider: Provider;
  providerId: string;
  symbol: string;
  name: string;
  type: AssetType;
  currency: string;
  isin: string;
}

const blankAsset: AssetDraft = {
  provider: "yahoo",
  providerId: "",
  symbol: "",
  name: "",
  type: "stock",
  currency: BASE_CURRENCY,
  isin: "",
};

export function AddAssetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<"search" | "details">("search");
  const [asset, setAsset] = useState<AssetDraft>(blankAsset);
  const [manual, setManual] = useState(false);
  const [livePrice, setLivePrice] = useState<{
    loading: boolean;
    price?: number;
    error?: string;
    notInFeed?: boolean;
  }>({ loading: false });
  const [mode, setMode] = useState<Mode>("position");
  const [position, setPosition] = useState<TxDraft>(() => emptyDraft());
  const [purchases, setPurchases] = useState<TxDraft[]>(() => [emptyDraft()]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setStep("search");
    setAsset(blankAsset);
    setManual(false);
    setLivePrice({ loading: false });
    setMode("position");
    setPosition(emptyDraft());
    setPurchases([emptyDraft()]);
    setError(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  async function pick(r: SearchResult) {
    const draft: AssetDraft = {
      provider: r.provider,
      providerId: r.providerId,
      symbol: r.symbol,
      name: r.name,
      type: r.type,
      currency: r.currency ?? BASE_CURRENCY,
      isin: "",
    };
    setAsset(draft);
    setManual(false);
    setStep("details");
    await loadQuote(draft);
  }

  /** Consulta la cotización para conocer la divisa real y mostrar el precio actual. */
  async function loadQuote(draft: AssetDraft) {
    setLivePrice({ loading: true });
    const key = `${draft.provider}:${draft.providerId}`;
    try {
      const { quotes, errors } = await fetchQuotes([key]);
      const q = quotes[key];
      if (!q) {
        const error = errors[key] ?? "Sin cotización";
        return setLivePrice({ loading: false, error, notInFeed: error === NOT_IN_FEED });
      }
      setAsset((a) => ({ ...a, currency: q.currency, name: a.name || q.name || "" }));
      setLivePrice({ loading: false, price: q.price });
    } catch (e) {
      setLivePrice({ loading: false, error: e instanceof Error ? e.message : "Sin cotización" });
    }
  }

  async function save() {
    const parsedAsset = assetInput.safeParse(asset);
    if (!parsedAsset.success) return setError(firstError(parsedAsset.error));
    const drafts = mode === "position" ? [position] : purchases;
    const txs: TransactionInput[] = [];
    for (const [i, d] of drafts.entries()) {
      const r = parseDraft({ ...d, side: "buy" });
      if (!r.success) {
        return setError(mode === "purchases" ? `Compra ${i + 1}: ${firstError(r.error)}` : firstError(r.error));
      }
      txs.push(r.data);
    }
    setBusy(true);
    try {
      await createAsset(parsedAsset.data, txs);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido guardar");
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<AssetDraft>) => setAsset((a) => ({ ...a, ...patch }));

  return (
    <Modal open={open} onClose={close} title="Añadir activo" wide>
      {step === "search" ? (
        <div className="space-y-4">
          <AssetSearch onPick={pick} />
          <button
            type="button"
            className="text-sm text-accent hover:underline"
            onClick={() => {
              setManual(true);
              setStep("details");
            }}
          >
            ¿No aparece? Introducir el símbolo manualmente
          </button>
        </div>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <section className="space-y-3">
            {!manual && (
              <div className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{asset.name}</p>
                  <p className="text-xs text-muted">
                    {asset.providerId} · {asset.currency}
                  </p>
                </div>
                <div className="shrink-0 text-right text-sm">
                  {livePrice.loading && <Spinner />}
                  {livePrice.price != null && (
                    <span className="tabular">
                      <span className="block text-xs text-muted">Precio actual</span>
                      {fmtPrice(livePrice.price, asset.currency)}
                    </span>
                  )}
                  {livePrice.error && <span className="text-xs text-loss">{livePrice.error}</span>}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {manual && (
                <>
                  <div>
                    <label className="label" htmlFor="a-provider">
                      Fuente de precios
                    </label>
                    <select
                      id="a-provider"
                      className="input"
                      value={asset.provider}
                      onChange={(e) => {
                        const provider = e.target.value as Provider;
                        set(
                          provider === "coingecko"
                            ? { provider, type: "crypto", currency: BASE_CURRENCY }
                            : { provider, type: "stock" },
                        );
                      }}
                    >
                      <option value="yahoo">Yahoo Finance (acciones/ETFs)</option>
                      <option value="coingecko">CoinGecko (cripto)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="a-pid">
                      {asset.provider === "yahoo" ? "Símbolo de Yahoo" : "Id de CoinGecko"}
                    </label>
                    <input
                      id="a-pid"
                      className="input"
                      placeholder={asset.provider === "yahoo" ? "p. ej. SAN.MC, VWCE.DE" : "p. ej. bitcoin"}
                      value={asset.providerId}
                      onChange={(e) => set({ providerId: e.target.value.trim() })}
                      onBlur={() => {
                        if (!asset.providerId) return;
                        if (!asset.symbol) set({ symbol: asset.providerId.split(".")[0]!.toUpperCase() });
                        void loadQuote(asset);
                      }}
                    />
                    {livePrice.loading && <p className="mt-1 text-xs text-muted">Comprobando…</p>}
                    {livePrice.price != null && (
                      <p className="mt-1 text-xs text-gain">Precio actual: {fmtPrice(livePrice.price, asset.currency)}</p>
                    )}
                    {livePrice.error && !livePrice.notInFeed && (
                      <p className="mt-1 text-xs text-loss">{livePrice.error}</p>
                    )}
                    {asset.provider === "yahoo" && (
                      <a
                        href={yahooLookupUrl(asset.providerId || asset.name || "")}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block text-xs text-accent hover:underline"
                      >
                        Buscar el símbolo en Yahoo Finance ↗
                      </a>
                    )}
                  </div>
                  {asset.provider === "yahoo" && (
                    <div>
                      <label className="label" htmlFor="a-currency">
                        Divisa de cotización
                      </label>
                      <select
                        id="a-currency"
                        className="input"
                        value={asset.currency}
                        onChange={(e) => set({ currency: e.target.value })}
                      >
                        {["EUR", "USD", "GBP", "CHF", "DKK", "SEK", "NOK", "JPY", "CAD"].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
              <div>
                <label className="label" htmlFor="a-name">
                  Nombre
                </label>
                <input id="a-name" className="input" value={asset.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="a-symbol">
                  Ticker
                </label>
                <input
                  id="a-symbol"
                  className="input"
                  value={asset.symbol}
                  onChange={(e) => set({ symbol: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="a-type">
                  Tipo
                </label>
                <select
                  id="a-type"
                  className="input"
                  value={asset.type}
                  onChange={(e) => set({ type: e.target.value as AssetType })}
                >
                  <option value="stock">Acción</option>
                  <option value="etf">ETF</option>
                  <option value="crypto">Cripto</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="a-isin">
                  ISIN (opcional)
                </label>
                <input
                  id="a-isin"
                  className="input uppercase"
                  value={asset.isin}
                  onChange={(e) => set({ isin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            {livePrice.notInFeed && asset.providerId && (
              <Notice tone="warn">
                <TickerListHelp symbols={[asset.providerId]} />
                <p className="mt-2 text-xs text-muted">
                  Puedes guardar el activo ya; se valorará a precio de compra hasta que haya precios.
                </p>
              </Notice>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">¿Cómo quieres registrarlo?</h3>
              <Segmented
                label="Modo de registro"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "position", label: "Cantidad + precio medio" },
                  { value: "purchases", label: "Compra a compra" },
                ]}
              />
            </div>
            {mode === "position" ? (
              <>
                <TxFields
                  draft={position}
                  currency={asset.currency}
                  priceLabel="Precio medio"
                  onChange={(p) => setPosition((d) => ({ ...d, ...p }))}
                />
                <p className="text-xs text-muted">
                  La fecha es la de tu primera compra (o una aproximada): se usa para dibujar la evolución. Podrás añadir
                  más compras o ventas después.
                </p>
              </>
            ) : (
              <div className="space-y-3">
                {purchases.map((d, i) => (
                  <div key={i} className="rounded-lg border border-border p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-medium text-muted">Compra {i + 1}</span>
                      {purchases.length > 1 && (
                        <button
                          type="button"
                          className="text-xs text-loss hover:underline"
                          onClick={() => setPurchases((ps) => ps.filter((_, j) => j !== i))}
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <TxFields
                      compact
                      draft={d}
                      currency={asset.currency}
                      onChange={(p) => setPurchases((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)))}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-ghost w-full"
                  onClick={() => setPurchases((ps) => [...ps, emptyDraft()])}
                >
                  + Añadir otra compra
                </button>
              </div>
            )}
          </section>

          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-between gap-2">
            <button type="button" className="btn-ghost" onClick={reset}>
              ← Volver a buscar
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              Guardar activo
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
