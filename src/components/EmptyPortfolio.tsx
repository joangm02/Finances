"use client";

export function EmptyPortfolio({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="text-base font-medium">Todavía no tienes activos</p>
      <p className="max-w-md text-sm text-muted">
        Añade tus acciones, ETFs o criptomonedas indicando la cantidad y el precio medio, o cada compra por separado.
        Los datos se guardan solo en este navegador.
      </p>
      <button type="button" className="btn-primary" onClick={onAdd}>
        + Añadir mi primer activo
      </button>
    </div>
  );
}
