"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  FileSpreadsheet,
  Home,
  Loader2,
  LogOut,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "./AuthProvider";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Home;
  audience: "all" | "master" | "store";
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Home",
    shortLabel: "Home",
    icon: Home,
    audience: "all",
  },
  {
    href: "/receber",
    label: "Receber",
    shortLabel: "Receber",
    icon: PackageCheck,
    audience: "store",
  },
  {
    href: "/painel",
    label: "Painel",
    shortLabel: "Painel",
    icon: BarChart3,
    audience: "master",
  },
  {
    href: "/nova-transferencia",
    label: "Nova Transferência",
    shortLabel: "Nova",
    icon: PlusCircle,
    audience: "master",
  },
  {
    href: "/catalogo",
    label: "Catálogo CSV",
    shortLabel: "CSV",
    icon: FileSpreadsheet,
    audience: "master",
  },
  {
    href: "/lojas",
    label: "Lojas & ERs",
    shortLabel: "Lojas",
    icon: Building2,
    audience: "master",
  },
  {
    href: "/usuarios",
    label: "Usuários",
    shortLabel: "Usuários",
    icon: Users,
    audience: "master",
  },
];

const SIDEBAR_STORAGE_KEY = "cp_korinthos_sidebar_hidden";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { profile, loading, error, isMaster, signOut } = useAuth();
  const [incomingCount, setIncomingCount] = useState(0);
  const [sidebarHidden, setSidebarHidden] = useState(false);

  const isPrintRoute =
    pathname.includes("/imprimir") || pathname.startsWith("/imprimir-lote");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setSidebarHidden(true);
    } catch {
      // ignora se localStorage não estiver disponível
    }
  }, []);

  function toggleSidebar() {
    setSidebarHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // noop
      }
      return next;
    });
  }

  useEffect(() => {
    if (isMaster || !profile?.store_id) return;

    let cancelled = false;
    const storeId = profile.store_id;

    async function fetchIncoming() {
      const supabase = createClient();
      const { count } = await supabase
        .from("transfers")
        .select("*", { count: "exact", head: true })
        .eq("destination_store_id", storeId)
        .eq("status", "enviado");

      if (!cancelled && typeof count === "number") {
        setIncomingCount(count);
      }
    }

    void fetchIncoming();

    const supabase = createClient();
    const channel = supabase
      .channel(`incoming-badge-${storeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transfers" },
        () => {
          void fetchIncoming();
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [isMaster, profile?.store_id]);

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

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.audience === "all") return true;
    if (item.audience === "master") return isMaster;
    return !isMaster;
  });

  const mobileNav = isMaster
    ? visibleNav.filter((item) =>
        ["/", "/painel", "/nova-transferencia", "/catalogo", "/lojas"].includes(
          item.href
        )
      )
    : visibleNav;

  const badgeText = isMaster
    ? "MASTER"
    : `${profile.store?.sigla ?? "LOJA"}${
        profile.store?.bpcs ? ` • BPCS ${profile.store.bpcs}` : ""
      }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Sidebar Desktop (recolhível com 1 clique) */}
      {!sidebarHidden && (
        <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-slate-900 lg:text-white">
          <div className="flex h-16 items-center justify-between gap-2 border-b border-slate-800 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <ArrowLeftRight className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold leading-tight tracking-tight text-white">
                  Sistema de Transferência
                </p>
                <p className="text-[11px] font-semibold text-emerald-300">
                  CP Korinthos
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleSidebar}
              title="Esconder menu"
              aria-label="Esconder menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="border-b border-slate-800 px-4 py-3">
            <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-300">
              {badgeText}
            </span>
            <p className="mt-1 truncate text-xs text-slate-300">
              {profile.nome || profile.email}
            </p>
          </div>

          <nav className="flex-1 space-y-1 px-3 py-3">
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
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.href === "/receber" && incomingCount > 0 && (
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
                      {incomingCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="space-y-1 border-t border-slate-800 p-3">
            <button
              type="button"
              onClick={toggleSidebar}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
              Esconder menu
            </button>
            <button
              onClick={() => void signOut()}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              Sair
            </button>
          </div>
        </aside>
      )}

      {/* Barra compacta Desktop quando o menu está escondido */}
      {sidebarHidden && !isPrintRoute && (
        <header className="no-print sticky top-0 z-30 hidden h-14 w-full items-center justify-between border-b border-slate-200 bg-white/95 px-6 shadow-2xs backdrop-blur lg:flex">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSidebar}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <PanelLeftOpen className="h-4 w-4" />
              Mostrar menu
            </button>

            <div className="h-5 w-px bg-slate-200" />

            <span className="text-sm font-extrabold text-slate-900">
              Sistema de Transferência - CP Korinthos
            </span>

            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              {badgeText}
            </span>

            {/* Atalhos rápidos discretos mesmo com menu recolhido */}
            <nav className="ml-2 flex items-center gap-1">
              {visibleNav.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/transferencias")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.shortLabel}
                    {item.href === "/receber" && incomingCount > 0 && (
                      <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-extrabold text-white">
                        {incomingCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <button
            onClick={() => void signOut()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </header>
      )}

      {/* Topbar Mobile */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-slate-900 px-4 text-white lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold leading-tight">
              Transferência • CP Korinthos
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
        className={`w-full flex-1 transition-all ${
          sidebarHidden ? "lg:pl-0" : "lg:pl-64"
        } ${isPrintRoute ? "" : "pb-24 lg:pb-8"}`}
      >
        <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
      </main>

      {/* Bottom Navigation Mobile */}
      {!isPrintRoute && (
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
          <div
            className="grid h-16"
            style={{
              gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))`,
            }}
          >
            {mobileNav.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/transferencias")
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                    active ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <div className="relative">
                    <Icon
                      className={`h-5 w-5 ${
                        active ? "stroke-[2.4]" : "stroke-[1.8]"
                      }`}
                    />
                    {item.href === "/receber" && incomingCount > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[9px] font-extrabold text-white">
                        {incomingCount}
                      </span>
                    )}
                  </div>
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
