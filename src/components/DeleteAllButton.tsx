"use client";

import { useState } from "react";
import { deleteAll } from "@/lib/repo";
import { Modal, Notice } from "./ui";

const WORD = "BORRAR";

/** Borra toda la cartera de este dispositivo tras escribir «BORRAR» para confirmar. */
export function DeleteAllButton({ count }: { count: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setOpen(false);
    setText("");
    setError(null);
  };
  return (
    <>
      <div className="flex justify-center pt-2">
        <button type="button" className="btn-danger" onClick={() => setOpen(true)}>
          Borrar todo
        </button>
      </div>
      <Modal open={open} onClose={close} title="Borrar toda la cartera">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim().toUpperCase() !== WORD) return;
            setBusy(true);
            try {
              await deleteAll();
              close();
            } catch (err) {
              setError(err instanceof Error ? err.message : "No se ha podido borrar");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Notice tone="error">
            Se eliminará{count === 1 ? " tu activo" : `n tus ${count} activos`} con todas sus compras y ventas de este dispositivo. No se puede deshacer.
          </Notice>
          <div>
            <label className="label" htmlFor="del-all">
              Escribe <b>{WORD}</b> para confirmar
            </label>
            <input
              id="del-all"
              data-autofocus
              className="input uppercase"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={close}>
              Cancelar
            </button>
            <button type="submit" className="btn-danger" disabled={busy || text.trim().toUpperCase() !== WORD}>
              Borrar todo
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
