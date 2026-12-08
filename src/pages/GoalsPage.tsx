import { useState } from "react";
import { Pencil, Plus, PlusCircle, Target, Trash2 } from "lucide-react";
import { useContextMenu } from "@/components/ui/ContextMenu";
import { Badge, Button, Card, Input, Modal } from "@/components/ui/primitives";
import {
  centsToInputString,
  formatCents,
  parseCurrencyToCents,
} from "@/lib/format";
import type { Goal, GoalInput } from "@/types/finance";

interface GoalsPageProps {
  goals: Goal[];
  privacyMode: boolean;
  onCreate: (input: GoalInput) => Promise<void>;
  onUpdate: (id: number, input: GoalInput) => Promise<void>;
  onDelete: (goal: Goal) => Promise<void>;
}

const GOAL_COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ec4899", "#06b6d4"];

function monthsUntil(deadlineMonth?: string | null): number | null {
  if (!deadlineMonth) return null;
  const parts = deadlineMonth.split("-");
  if (parts.length < 2) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!y || !m) return null;
  const now = new Date();
  const diff = (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
  return Math.max(1, diff);
}

export function GoalsPage({
  goals,
  privacyMode,
  onCreate,
  onUpdate,
  onDelete,
}: GoalsPageProps) {
  const { openMenu } = useContextMenu();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [name, setName] = useState("");
  const [targetStr, setTargetStr] = useState("");
  const [currentStr, setCurrentStr] = useState("0,00");
  const [deadlineMonth, setDeadlineMonth] = useState("");
  const [color, setColor] = useState("#10b981");

  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [depositStr, setDepositStr] = useState("");

  const totalTargetCents = goals.reduce((s, g) => s + g.targetCents, 0);
  const totalCurrentCents = goals.reduce((s, g) => s + g.currentCents, 0);

  const openNew = () => {
    setEditing(null);
    setName("");
    setTargetStr("");
    setCurrentStr("0,00");
    setDeadlineMonth("");
    setColor(GOAL_COLORS[goals.length % GOAL_COLORS.length]);
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setName(g.name);
    setTargetStr(centsToInputString(g.targetCents));
    setCurrentStr(centsToInputString(g.currentCents));
    setDeadlineMonth(g.deadlineMonth ?? "");
    setColor(g.color);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseCurrencyToCents(targetStr);
    const currentCents = parseCurrencyToCents(currentStr);
    if (!name.trim() || targetCents <= 0) return;

    const payload: GoalInput = {
      name: name.trim(),
      targetCents,
      currentCents: Math.max(0, currentCents),
      deadlineMonth: deadlineMonth.trim() || null,
      color,
    };

    if (editing) await onUpdate(editing.id, payload);
    else await onCreate(payload);
    setModalOpen(false);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositGoal) return;
    const delta = parseCurrencyToCents(depositStr);
    if (delta <= 0) return;
    await onUpdate(depositGoal.id, {
      name: depositGoal.name,
      targetCents: depositGoal.targetCents,
      currentCents: depositGoal.currentCents + delta,
      deadlineMonth: depositGoal.deadlineMonth,
      color: depositGoal.color,
    });
    setDepositGoal(null);
    setDepositStr("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <Card className="py-3">
            <div className="text-xs text-[var(--text-muted)]">Total Guardado nas Metas</div>
            <div className="font-num text-xl font-bold text-[var(--accent)]">
              {formatCents(totalCurrentCents, privacyMode)}
            </div>
          </Card>
          <Card className="py-3">
            <div className="text-xs text-[var(--text-muted)]">Objetivo Total</div>
            <div className="font-num text-xl font-bold text-[var(--text-primary)]">
              {formatCents(totalTargetCents, privacyMode)}
            </div>
          </Card>
        </div>

        <Button size="sm" onClick={openNew}>
          <Plus className="h-3.5 w-3.5" />
          Nova Meta / Caixinha
        </Button>
      </div>

      {goals.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Target className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            Nenhuma meta criada ainda
          </h3>
          <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
            Crie caixinhas para sua Reserva de Emergência, Viagem, Troca de Carro ou quitação antecipada de dívidas — o Mascote acompanha seu progresso!
          </p>
          <Button size="sm" className="mt-4" onClick={openNew}>
            <Plus className="h-3.5 w-3.5" />
            Criar primeira meta
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => {
            const pct = Math.min(100, (g.currentCents / g.targetCents) * 100);
            const missing = Math.max(0, g.targetCents - g.currentCents);
            const months = monthsUntil(g.deadlineMonth);
            const perMonth = months && missing > 0 ? Math.ceil(missing / months) : null;
            const done = g.currentCents >= g.targetCents;

            return (
              <div
                key={g.id}
                onContextMenu={(e) =>
                  openMenu(e, [
                    {
                      id: "deposit",
                      label: "Aportar na meta",
                      icon: <PlusCircle className="h-3.5 w-3.5" />,
                      onClick: () => {
                        setDepositGoal(g);
                        setDepositStr("");
                      },
                    },
                    {
                      id: "edit",
                      label: "Editar meta",
                      icon: <Pencil className="h-3.5 w-3.5" />,
                      onClick: () => openEdit(g),
                    },
                    {
                      id: "delete",
                      label: "Excluir meta",
                      icon: <Trash2 className="h-3.5 w-3.5" />,
                      danger: true,
                      dividerBefore: true,
                      onClick: () => onDelete(g),
                    },
                  ])
                }
              >
                <Card className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: g.color }}
                        />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {g.name}
                        </h3>
                      </div>
                      <Badge tone={done ? "positive" : "neutral"}>
                        {done ? "Concluída!" : `${pct.toFixed(0)}%`}
                      </Badge>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between">
                      <span className="font-num text-xl font-bold text-[var(--text-primary)]">
                        {formatCents(g.currentCents, privacyMode)}
                      </span>
                      <span className="font-num text-xs text-[var(--text-muted)]">
                        de {formatCents(g.targetCents, privacyMode)}
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: g.color,
                        }}
                      />
                    </div>

                    <div className="mt-3 space-y-1 text-[11px] text-[var(--text-muted)]">
                      {!done && (
                        <div>
                          Faltam{" "}
                          <span className="font-num font-semibold text-[var(--text-secondary)]">
                            {formatCents(missing, privacyMode)}
                          </span>
                        </div>
                      )}
                      {g.deadlineMonth && (
                        <div>
                          Prazo: <span className="font-num">{g.deadlineMonth}</span>
                          {perMonth && (
                            <>
                              {" "}•{" "}
                              <span className="font-num font-semibold text-[var(--accent)]">
                                {formatCents(perMonth, privacyMode)}/mês
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDepositGoal(g);
                        setDepositStr("");
                      }}
                    >
                      <PlusCircle className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Aportar
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openEdit(g)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 hover:text-[var(--danger)]"
                        onClick={() => onDelete(g)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Goal Modal */}
      <Modal
        open={modalOpen}
        title={editing ? "Editar Meta" : "Nova Meta / Caixinha"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Nome da Meta
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Reserva de Emergência, Viagem, Carro..."
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Valor Alvo (R$)
              </label>
              <Input
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
                placeholder="10.000,00"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Já Guardado (R$)
              </label>
              <Input
                value={currentStr}
                onChange={(e) => setCurrentStr(e.target.value)}
                placeholder="0,00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Prazo (opcional)
              </label>
              <Input
                type="month"
                value={deadlineMonth}
                onChange={(e) => setDeadlineMonth(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Cor
              </label>
              <div className="flex h-9 items-center gap-2">
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="h-6 w-6 rounded-full border-2 cursor-pointer"
                    style={{
                      backgroundColor: c,
                      borderColor: color === c ? "white" : "transparent",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editing ? "Salvar alterações" : "Criar Meta"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Deposit Modal */}
      <Modal
        open={Boolean(depositGoal)}
        title={`Aportar em ${depositGoal?.name ?? ""}`}
        onClose={() => setDepositGoal(null)}
      >
        <form onSubmit={handleDepositSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Quanto deseja adicionar agora? (R$)
            </label>
            <Input
              autoFocus
              value={depositStr}
              onChange={(e) => setDepositStr(e.target.value)}
              placeholder="250,00"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDepositGoal(null)}
            >
              Cancelar
            </Button>
            <Button type="submit">Adicionar à Meta</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
