/* eslint-disable @next/next/no-img-element */
import type { AssetType } from "@/lib/types";

const GRADIENTS = [
  ["#6366f1", "#8b5cf6"],
  ["#0ea5e9", "#6366f1"],
  ["#10b981", "#0ea5e9"],
  ["#f59e0b", "#ef4444"],
  ["#ec4899", "#8b5cf6"],
  ["#14b8a6", "#22c55e"],
  ["#f97316", "#eab308"],
  ["#3b82f6", "#06b6d4"],
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function AssetAvatar({
  symbol,
  logo,
  type,
  size = 40,
}: {
  symbol: string;
  logo?: string;
  type?: AssetType;
  size?: number;
}) {
  const [a, b] = GRADIENTS[hash(symbol) % GRADIENTS.length]!;
  const letters = symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, type === "crypto" ? 3 : 4);
  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full bg-white object-contain ring-1 ring-border"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold tracking-tight text-white shadow-sm"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${a}, ${b})`,
        fontSize: size * (letters.length > 3 ? 0.26 : 0.32),
      }}
      aria-hidden
    >
      {letters}
    </span>
  );
}
