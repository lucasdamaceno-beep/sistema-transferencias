"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  PlusCircle,
  Users,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import type { ReactNode } from "react";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof ClipboardList;
  masterOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Transferências",
    shortLabel: "Painel",
    icon: ClipboardList,
  },
  {
    href: "/nova-transferencia",
    label: "Nova Transferência",
    shortLabel: "Nova",
    icon: PlusCircle,
    masterOnly: true,
  },
  {
    href: "/catalogo",
    label: "Catálogo CSV",
    shortLabel: "CSV",
    icon: FileSpreadsheet,
    masterOnly: true,
  },
  {
    href: "/lojas",
    label: "Lojas & ERs",
    shortLabel: "Lojas",
    icon: Building2,
    masterOnly: true,
  },
  {
    href: "/usuarios",
    label: "Usuários",
    shortLabel: "Usuários",
    icon: Users,
    masterOnly: true,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { profile, loading, error, isMaster, signOut } = useAuth();

  // Páginas de impressão pura não devem exibir chrome quando impressas
  const isPrintRoute =
    pathname.includes("/imprimir") || pathname.startsWith("/imprimir-lote");

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-slate-900" />
        <p className="text-sm font-medium">Carregando sistema...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                Atenção na configuração do acesso
              </h2>
              <p className="text-sm text-slate-600">{error}</p>
              <button
                onClick={() => void signOut()}
                className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" />
                Voltar para Login
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.masterOnly || isMaster);

  const badgeText = isMaster
    ? "MASTER"
    : `${profile.store?.sigla ?? "LOJA"}${
        profile.store?.bpcs ? ` • BPCS ${profile.store.bpcs}` : ""
      }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-slate-900 lg:text-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
            <ArrowLeftRight className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight">
              Transferências
            </p>
            <p className="truncate text-[11px] text-slate-400">Lojas &amp; ERs</p>
          </div>
        </div>

        <div className="border-b border-slate-800 px-5 py-3.5">
          <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-300">
            {badgeText}
          </span>
          <p className="mt-1.5 truncate text-xs text-slate-300">
            {profile.nome || profile.email}
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/transferencias")
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <button
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sair
          </button>
        </div>
      </aside>

      {/* Topbar Mobile */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-slate-900 px-4 text-white lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">
              Transferências
            </p>
            <p className="truncate text-[11px] font-medium text-emerald-300">
              {badgeText}
            </p>
          </div>
        </div>
        <button
          onClick={() => void signOut()}
          aria-label="Sair"
          className="flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white active:bg-white/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
      </header>

      {/* Conteúdo Principal */}
      <main
        className={`flex-1 lg:pl-64 ${
          isPrintRoute ? "" : "pb-24 lg:pb-8"
        }`}
      >
        <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </div>
      </main>

      {/* Bottom Navigation Mobile */}
      {!isPrintRoute && (
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <div
            className="grid h-16"
            style={{
              gridTemplateColumns: `repeat(${visibleNav.length}, minmax(0, 1fr))`,
            }}
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/transferencias")
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                    active ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${
                      active ? "stroke-[2.4]" : "stroke-[1.8]"
                    }`}
                  />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
