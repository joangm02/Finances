import { z } from "zod";

const positive = (msg: string) =>
  z.coerce.number({ error: msg }).refine((n) => Number.isFinite(n) && n > 0, { message: msg });

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida")
  .refine((d) => !Number.isNaN(Date.parse(d)), "Fecha no válida");

export const transactionInput = z.object({
  side: z.enum(["buy", "sell"]),
  date: isoDate,
  quantity: positive("La cantidad debe ser mayor que 0"),
  price: positive("El precio debe ser mayor que 0"),
  fee: z.coerce.number().min(0, "La comisión no puede ser negativa").default(0),
  note: z.string().trim().max(200).optional(),
});
export type TransactionInput = z.infer<typeof transactionInput>;

export const assetInput = z.object({
  provider: z.enum(["yahoo", "coingecko"]),
  providerId: z.string().trim().min(1, "Falta el símbolo"),
  symbol: z.string().trim().min(1, "Falta el ticker").max(24),
  name: z.string().trim().min(1, "Falta el nombre").max(120),
  type: z.enum(["stock", "etf", "crypto"]),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "Divisa de 3 letras (p. ej. EUR)")
    .transform((s) => s.toUpperCase()),
  isin: z
    .string()
    .trim()
    .regex(/^([A-Z]{2}[A-Z0-9]{9}\d)?$/, "ISIN no válido")
    .optional()
    .transform((s) => s || undefined),
});
export type AssetInput = z.infer<typeof assetInput>;

/** Primer mensaje de error legible de un resultado de `safeParse`. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos no válidos";
}
