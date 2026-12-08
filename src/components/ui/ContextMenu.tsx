import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/components/ui/primitives";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

interface MenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

interface ContextMenuContextValue {
  openMenu: (e: React.MouseEvent, items: ContextMenuItem[]) => void;
  closeMenu: () => void;
}

const ContextMenuContext = createContext<ContextMenuContextValue>({
  openMenu: () => {},
  closeMenu: () => {},
});

export function useContextMenu() {
  return useContext(ContextMenuContext);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || target.isContentEditable) {
    return true;
  }
  return false;
}

export function ContextMenuProvider({
  globalItems,
  children,
}: {
  globalItems: ContextMenuItem[];
  children: React.ReactNode;
}) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setMenu(null), []);

  const openAt = useCallback((clientX: number, clientY: number, items: ContextMenuItem[]) => {
    if (items.length === 0) return;
    // Clamp roughly inside viewport (refined after render if needed)
    const estimatedW = 228;
    const estimatedH = items.length * 36 + 16;
    const x = Math.min(clientX, Math.max(8, window.innerWidth - estimatedW - 8));
    const y = Math.min(clientY, Math.max(8, window.innerHeight - estimatedH - 8));
    setMenu({ x, y, items });
  }, []);

  const openMenu = useCallback(
    (e: React.MouseEvent, items: ContextMenuItem[]) => {
      if (import.meta.env.DEV && e.shiftKey) return;
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      openAt(e.clientX, e.clientY, items);
    },
    [openAt],
  );

  // Global fallback contextmenu handler
  useEffect(() => {
    const onGlobalContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      if (import.meta.env.DEV && e.shiftKey) return;
      if (isEditableElement(e.target)) return;

      // Allow native copy if user has highlighted text
      const sel = window.getSelection()?.toString().trim();
      if (sel && sel.length > 0) return;

      e.preventDefault();
      openAt(e.clientX, e.clientY, globalItems);
    };

    const onClose = () => setMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };

    window.addEventListener("contextmenu", onGlobalContextMenu);
    window.addEventListener("click", onClose);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("contextmenu", onGlobalContextMenu);
      window.removeEventListener("click", onClose);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [globalItems, openAt]);

  return (
    <ContextMenuContext.Provider value={{ openMenu, closeMenu }}>
      {children}

      {menu && (
        <div
          ref={menuRef}
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="card-surface page-enter fixed z-[100] min-w-[216px] p-1.5 shadow-2xl backdrop-blur-md"
        >
          {menu.items.map((item) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && (
                <div className="my-1 border-t border-[var(--border-subtle)]" />
              )}
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  item.onClick();
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer",
                  item.danger
                    ? "text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]",
                )}
              >
                <span className="flex items-center gap-2">
                  {item.icon && (
                    <span className="opacity-80">{item.icon}</span>
                  )}
                  {item.label}
                </span>
                {item.shortcut && (
                  <kbd className="font-num text-[10px] text-[var(--text-muted)]">
                    {item.shortcut}
                  </kbd>
                )}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </ContextMenuContext.Provider>
  );
}
