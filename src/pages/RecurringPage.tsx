import { useState } from "react";
import { Pencil, Plus, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { useContextMenu } from "@/components/ui/ContextMenu";
import {
  Badge,
  Button,
  Card,
  cn,
  Input,
  Modal,
  Select,
} from "@/components/ui/primitives";
import {
  centsToInputString,
  formatCents,
  parseCurrencyToCents,
} from "@/lib/format";
import type {
  Category,
  RecurringExpense,
  RecurringExpenseInput,
} from "@/types/finance";

interface RecurringPageProps {
  year: number;
  month: number;
  recurrings: RecurringExpense[];
  categories: Category[];
  privacyMode: boolean;
  onCreate: (input: RecurringExpenseInput) => Promise<void>;
  onUpdate: (id: number, input: RecurringExpenseInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function RecurringPage({
  year,
  month,
  recurrings,
  categories,
  privacyMode,
  onCreate,
  onUpdate,
  onDelete,
}: RecurringPageProps) {
  const { openMenu } = useContextMenu();
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const incomeCategories = categories.filter((c) => c.kind === "income");
  const currentYM = `${year}-${String(month).padStart(2, "0")}`;

  const [kindFilter, setKindFilter] = useState<"all" | "income" | "expense">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringExpense | null>(null);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(expenseCategories[0]?.name ?? "Assinaturas");
  const [amount, setAmount] = useState("");
  const [startMonth, setStartMonth] = useState(currentYM);
  const [endMonth, setEndMonth] = useState("");

  const isActiveInSelectedMonth = (rec: RecurringExpense) => {
    if (currentYM < rec.startMonth) return false;
    if (rec.endMonth && currentYM > rec.endMonth) return false;
    return true;
  };

  const activeExpenseTotalCents = recurrings
    .filter((r) => (r.kind ?? "expense") === "expense" && isActiveInSelectedMonth(r))
    .reduce((acc, r) => acc + r.amountCents, 0);

  const activeIncomeTotalCents = recurrings
    .filter((r) => r.kind === "income" && isActiveInSelectedMonth(r))
    .reduce((acc, r) => acc + r.amountCents, 0);

  const filteredRecurrings = recurrings.filter((r) => {
    const rKind = r.kind ?? "expense";
    if (kindFilter === "all") return true;
    return rKind === kindFilter;
  });

  const openNew = (initialKind: "expense" | "income") => {
    setEditing(null);
    setKind(initialKind);
    setDescription("");
    setCategory(
      initialKind === "income"
        ? (incomeCategories[0]?.name ?? "Salário")
        : (expenseCategories[0]?.name ?? "Assinaturas"),
    );
    setAmount("");
    setStartMonth(currentYM);
    setEndMonth("");
    setModalOpen(true);
  };

  const openEdit = (rec: RecurringExpense) => {
    const rKind = rec.kind ?? "expense";
    setEditing(rec);
    setKind(rKind);
    setDescription(rec.description);
    setCategory(rec.category);
    setAmount(centsToInputString(rec.amountCents));
    setStartMonth(rec.startMonth);
    setEndMonth(rec.endMonth ?? "");
    setModalOpen(true);
  };

  const handleKindChange = (nextKind: "expense" | "income") => {
    setKind(nextKind);
    const list = nextKind === "income" ? incomeCategories : expenseCategories;
    if (!list.some((c) => c.name === category)) {
      setCategory(list[0]?.name ?? (nextKind === "income" ? "Salário" : "Assinaturas"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyToCents(amount);
    if (amountCents <= 0 || !description.trim()) return;
    const payload: RecurringExpenseInput = {
      kind,
      description: description.trim(),
      category,
      amountCents,
      startMonth,
      endMonth: endMonth.trim() ? endMonth.trim() : null,
    };
    if (editing) await onUpdate(editing.id, payload);
    else await onCreate(payload);
    setModalOpen(false);
  };

  const activeCategories = kind === "income" ? incomeCategories : expenseCategories;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Card className="flex items-center gap-3 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                Receitas Fixas ({currentYM})
              </div>
              <div className="font-num text-lg font-bold text-[var(--accent)]">
                {formatCents(activeIncomeTotalCents, privacyMode)}
                <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
              </div>
            </div>
          </Card>

          <Card className="flex items-center gap-3 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--danger-soft)] text-[var(--danger)]">
              <TrendingDown className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                Despesas Fixas ({currentYM})
              </div>
              <div className="font-num text-lg font-bold text-[var(--danger)]">
                {formatCents(activeExpenseTotalCents, privacyMode)}
                <span className="text-xs font-normal text-[var(--text-muted)]">/mês</span>
              </div>
            </div>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => openNew("income")}>
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
            Nova Receita Fixa
          </Button>
          <Button size="sm" onClick={() => openNew("expense")}>
            <Plus className="h-3.5 w-3.5" />
            Nova Despesa Fixa
          </Button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: "all", label: `Todos (${recurrings.length})` },
            {
              id: "income",
              label: `Receitas Fixas (${recurrings.filter((r) => r.kind === "income").length})`,
            },
            {
              id: "expense",
              label: `Despesas Fixas (${recurrings.filter((r) => (r.kind ?? "expense") === "expense").length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setKindFilter(tab.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              kindFilter === tab.id
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Início</th>
                <th className="px-4 py-3">Fim</th>
                <th className="px-4 py-3">Status no Mês</th>
                <th className="px-4 py-3 text-right">Valor Mensal</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredRecurrings.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                  >
                    Nenhum lançamento recorrente encontrado. Cadastre seu Salário, Vale Alimentação, Aluguel ou Assinaturas para projetar automaticamente os próximos meses.
                  </td>
                </tr>
              ) : (
                filteredRecurrings.map((rec) => {
                  const active = isActiveInSelectedMonth(rec);
                  const isIncome = rec.kind === "income";
                  return (
                    <tr
                      key={rec.id}
                      onContextMenu={(e) =>
                        openMenu(e, [
                          {
                            id: "edit",
                            label: isIncome ? "Editar receita fixa" : "Editar despesa fixa",
                            icon: <Pencil className="h-3.5 w-3.5" />,
                            onClick: () => openEdit(rec),
                          },
                          {
                            id: "delete",
                            label: isIncome ? "Excluir receita fixa" : "Excluir despesa fixa",
                            icon: <Trash2 className="h-3.5 w-3.5" />,
                            danger: true,
                            dividerBefore: true,
                            onClick: () => onDelete(rec.id),
                          },
                        ])
                      }
                      className="transition-colors hover:bg-[var(--bg-card-hover)]"
                    >
                      <td className="px-4 py-2.5">
                        <Badge tone={isIncome ? "positive" : "negative"}>
                          {isIncome ? "Receita" : "Despesa"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                        {rec.description}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {rec.category}
                      </td>
                      <td className="font-num px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {rec.startMonth}
                      </td>
                      <td className="font-num px-4 py-2.5 text-xs text-[var(--text-muted)]">
                        {rec.endMonth || "Contínuo"}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={active ? (isIncome ? "positive" : "warning") : "neutral"}>
                          {active ? "Ativa" : "Inativa"}
                        </Badge>
                      </td>
                      <td
                        className={cn(
                          "font-num px-4 py-2.5 text-right text-xs font-semibold",
                          isIncome ? "text-[var(--accent)]" : "text-[var(--danger)]",
                        )}
                      >
                        {isIncome ? "+" : "-"}
                        {formatCents(rec.amountCents, privacyMode)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openEdit(rec)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 hover:text-[var(--danger)]"
                            onClick={() => onDelete(rec.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        title={
          editing
            ? kind === "income"
              ? "Editar Receita Fixa"
              : "Editar Despesa Fixa"
            : kind === "income"
              ? "Nova Receita Fixa"
              : "Nova Despesa Fixa"
        }
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-[var(--bg-muted)]/60 p-1">
            <button
              type="button"
              onClick={() => handleKindChange("income")}
              className={cn(
                "rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                kind === "income"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              Receita Fixa
            </button>
            <button
              type="button"
              onClick={() => handleKindChange("expense")}
              className={cn(
                "rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                kind === "expense"
                  ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              Despesa Fixa
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Descrição
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                kind === "income"
                  ? "Ex: Salário, Vale Alimentação, Aluguel recebido..."
                  : "Ex: Spotify, Aluguel, Internet, Consórcio..."
              }
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Categoria
              </label>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Valor Mensal (R$)
              </label>
              <Input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mês de Início
              </label>
              <Input
                type="month"
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mês de Fim (opcional)
              </label>
              <Input
                type="month"
                value={endMonth}
                onChange={(e) => setEndMonth(e.target.value)}
              />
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
              {editing ? "Salvar alterações" : "Adicionar"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
