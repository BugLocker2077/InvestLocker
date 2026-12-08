import React, { createContext, useCallback, useContext, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

interface ToastItem {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
}

interface ToastContextValue {
  showToast: (
    message: string,
    opts?: { undoLabel?: string; onUndo?: () => void | Promise<void> },
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      opts?: { undoLabel?: string; onUndo?: () => void | Promise<void> },
    ) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message, ...opts }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      {toasts.length > 0 && (
        <div className="fixed bottom-5 left-5 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="card-surface page-enter flex items-center gap-3 border-[var(--border-strong)] px-3.5 py-2.5 text-xs shadow-2xl"
            >
              <span className="text-[var(--text-primary)]">{t.message}</span>
              {t.onUndo && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2.5 text-[11px] text-[var(--accent)]"
                  onClick={async () => {
                    dismiss(t.id);
                    await t.onUndo?.();
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  {t.undoLabel ?? "Desfazer"}
                </Button>
              )}
              <button
                onClick={() => dismiss(t.id)}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                title="Fechar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}
