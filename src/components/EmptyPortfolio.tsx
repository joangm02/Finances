"use client";

import { useAddAsset } from "./AddAssetContext";
import { IconPlus } from "./icons";

export function EmptyPortfolio() {
  const add = useAddAsset();
  return (
    <div className="card relative overflow-hidden px-6 py-14 text-center">
      <div className="hero-gradient absolute inset-x-0 top-0 h-1" />
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m4 17 6-6 4 4 6-8" />
        </svg>
      </div>
      <h2 className="text-xl font-bold tracking-tight">Empieza tu cartera</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
        Busca tu ETF, acción o cripto e indica cuántas tienes y a qué precio medio. Tus datos se quedan en este
        dispositivo.
      </p>
      <button type="button" className="btn-primary mt-6 rounded-full px-5 py-2.5" onClick={add}>
        <IconPlus width={18} height={18} /> Añadir mi primer activo
      </button>
    </div>
  );
}
