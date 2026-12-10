import {
  ArrowLeftRight,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  Repeat,
  Settings,
  Target,
  TrendingUp,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { cn } from "@/components/ui/primitives";
import type { PageId } from "@/types/finance";

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const BUDGET_ITEMS: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Resumo Mensal", icon: LayoutDashboard },
  { id: "transactions", label: "Lançamentos", icon: ArrowLeftRight },
  { id: "recurring", label: "Fixos & Recorrentes", icon: Repeat },
  { id: "installments", label: "Parcelamentos", icon: CreditCard },
  { id: "projection", label: "Projeção Mensal", icon: CalendarClock },
  { id: "goals", label: "Metas & Caixinhas", icon: Target },
];

export function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "flex h-screen shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-200",
        collapsed ? "w-[68px]" : "w-[236px]",
      )}
    >
      {/* Brand header (draggable frameless region) */}
      <div
        data-tauri-drag-region
        className="flex h-14 select-none items-center justify-between border-b border-[var(--border-subtle)] px-3"
      >
        <div data-tauri-drag-region className="flex items-center gap-2.5 overflow-hidden">
          <BrandLogo size="md" />
          {!collapsed && (
            <div className="truncate">
              <div className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                InvestLocker
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Cofre Financeiro
              </div>
            </div>
          )}
        </div>
        <button
          onClick={onToggleCollapse}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          title={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
        <div>
          {!collapsed && (
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Orçamento
            </div>
          )}
          <ul className="space-y-1">
            {BUDGET_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <li key={item.id}>
                  <button
                    onClick={() => onSelectPage(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
                      isActive
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          {!collapsed && (
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Investimentos
            </div>
          )}
          <ul className="space-y-1">
            <li>
              <button
                onClick={() => onSelectPage("investments")}
                title={collapsed ? "Investimentos" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
                  activePage === "investments"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
                  collapsed && "justify-center px-0",
                )}
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Carteira &amp; Metas</span>}
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* Clean Guide + Settings links in footer */}
      <div className="space-y-1 border-t border-[var(--border-subtle)] p-2.5">
        <button
          onClick={() => onSelectPage("guide")}
          title={collapsed ? "Como Usar & Tour" : undefined}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
            activePage === "guide"
              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
            collapsed && "justify-center px-0",
          )}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="truncate">Como Usar</span>}
        </button>

        <button
          onClick={() => onSelectPage("settings")}
          title={collapsed ? "Configurações" : undefined}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
            activePage === "settings"
              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
            collapsed && "justify-center px-0",
          )}
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="truncate">Configurações</span>}
        </button>
      </div>
    </aside>
  );
}
