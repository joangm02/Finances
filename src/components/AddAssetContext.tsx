"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { AddAssetDialog } from "./AddAssetDialog";

const Ctx = createContext<() => void>(() => {});

/** Permite abrir el diálogo "Añadir activo" desde cualquier sitio (barra, páginas vacías…). */
export function AddAssetProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Ctx.Provider value={() => setOpen(true)}>
      {children}
      <AddAssetDialog open={open} onClose={() => setOpen(false)} />
    </Ctx.Provider>
  );
}

export const useAddAsset = () => useContext(Ctx);
