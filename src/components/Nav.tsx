"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAddAsset } from "./AddAssetContext";
import { IconHome, IconPlus, IconWallet } from "./icons";

const links = [
  { href: "/", label: "Resumen", Icon: IconHome },
  { href: "/cartera", label: "Cartera", Icon: IconWallet },
];

function isActive(pathname: string, href: string) {
  const p = pathname.replace(/\/$/, "") || "/";
  return href === "/" ? p === "/" : p.startsWith(href);
}

export function Nav() {
  const pathname = usePathname();
  const add = useAddAsset();
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border/60 bg-bg/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-base font-bold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-white shadow-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m4 17 6-6 4 4 6-8" />
              </svg>
            </span>
            Finances
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                  isActive(pathname, href) ? "bg-accent-soft text-accent" : "text-muted hover:text-text"
                }`}
              >
                {label}
              </Link>
            ))}
            <button type="button" onClick={add} className="btn-primary ml-2 rounded-full">
              <IconPlus width={16} height={16} /> Añadir
            </button>
          </nav>
        </div>
      </header>

      {/* Barra inferior en el móvil */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-surface/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden">
        <div className="mx-auto grid max-w-md grid-cols-3 items-center px-6 py-1.5">
          {links.slice(0, 1).map(({ href, label, Icon }) => (
            <TabLink key={href} href={href} label={label} active={isActive(pathname, href)} Icon={Icon} />
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={add}
              aria-label="Añadir activo"
              className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30 ring-4 ring-bg transition active:scale-95"
            >
              <IconPlus width={26} height={26} />
            </button>
          </div>
          {links.slice(1).map(({ href, label, Icon }) => (
            <TabLink key={href} href={href} label={label} active={isActive(pathname, href)} Icon={Icon} />
          ))}
        </div>
      </nav>
    </>
  );
}

function TabLink({
  href,
  label,
  active,
  Icon,
}: {
  href: string;
  label: string;
  active: boolean;
  Icon: typeof IconHome;
}) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}
    >
      <Icon width={22} height={22} />
      {label}
    </Link>
  );
}
