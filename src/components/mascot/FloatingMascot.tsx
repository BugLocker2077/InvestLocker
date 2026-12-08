import { useEffect, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import type { MascotCharacterId } from "@/types/finance";
import { MascotAvatar } from "./MascotAvatar";
import { MASCOT_META, type MascotMood, type MascotSpeech } from "./mascotEngine";

interface FloatingMascotProps {
  character: MascotCharacterId;
  mood: MascotMood;
  speeches: MascotSpeech[];
  hidden: boolean;
  autoRotate?: boolean;
}

export function FloatingMascot({
  character,
  mood,
  speeches,
  hidden,
  autoRotate = true,
}: FloatingMascotProps) {
  const [open, setOpen] = useState(false);
  const [speechIdx, setSpeechIdx] = useState(0);

  useEffect(() => {
    if (!open || !autoRotate || speeches.length <= 1) return;
    const timer = window.setInterval(() => {
      setSpeechIdx((i) => (i + 1) % speeches.length);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [open, autoRotate, speeches.length]);

  if (hidden || speeches.length === 0) return null;

  const current = speeches[speechIdx % speeches.length];
  const meta = MASCOT_META[character];

  const badgeTone =
    current.mood === "angry"
      ? "negative"
      : current.mood === "worried"
        ? "warning"
        : "positive";

  return (
    <div className="fixed right-5 bottom-5 z-30 flex flex-col items-end gap-2.5">
      {open && (
        <div className="card-vault-hero page-enter w-80 p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {meta.name}
              </span>
              <Badge tone={badgeTone}>{current.badge}</Badge>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Minimizar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 truncate text-xs font-semibold text-[var(--text-primary)]">
            {current.title}
          </div>
          <p className="mt-1 line-clamp-3 min-h-[3.375rem] text-xs leading-relaxed text-[var(--text-secondary)]">
            {current.message}
          </p>

          {speeches.length > 1 && (
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="text-[10px] text-[var(--text-muted)]">
                Dica {(speechIdx % speeches.length) + 1} de {speeches.length}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => setSpeechIdx((i) => (i + 1) % speeches.length)}
              >
                Próxima dica
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          if (open && speeches.length > 1) {
            setSpeechIdx((i) => (i + 1) % speeches.length);
          } else {
            setOpen(true);
          }
        }}
        title={open ? "Clique no mascote para próxima dica" : `${meta.name} — clique para ver dicas`}
        className="group relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-xl transition-transform hover:scale-105 cursor-pointer"
      >
        <MascotAvatar character={character} mood={open ? current.mood : mood} size={48} />
        {!open && (
          <span
            className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-[var(--bg-app)]"
            style={{
              backgroundColor:
                mood === "angry"
                  ? "var(--danger)"
                  : mood === "worried"
                    ? "var(--warning)"
                    : "var(--accent)",
            }}
          />
        )}
      </button>
    </div>
  );
}
