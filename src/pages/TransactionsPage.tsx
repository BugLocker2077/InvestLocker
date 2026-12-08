import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useContextMenu } from "@/components/ui/ContextMenu";
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
} from "@/components/ui/primitives";
import {
  centsToInputString,
  formatCents,
  formatDateBR,
  parseCurrencyToCents,
  PAYMENT_METHODS,
} from "@/lib/format";
import type {
  Category,
  Transaction,
  TransactionInput,
} from "@/types/finance";

interface TransactionsPageProps {
  year: number;
  month: number;
  transactions: Transaction[];
  categories: Category[];
  privacyMode: boolean;
  onCreate: (input: TransactionInput) => Promise<void>;
  onUpdate: (id: number, input: TransactionInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function TransactionsPage({
  year,
  month,
  transactions,
  categories,
  privacyMode,
  onCreate,
  onUpdate,
  onDelete,
}: TransactionsPageProps) {
  const { openMenu } = useContextMenu();
  const [kindFilter, setKindFilter] = useState<"all" | "expense" | "income">("all");
  const [scopeFilter, setScopeFilter] = useState<"month" | "all">("month");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const defaultDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const [formKind, setFormKind] = useState<"expense" | "income">("expense");
  const [formDate, setFormDate] = useState(defaultDate);
  const [formCategory, setFormCategory] = useState("Alimentação");
  const [formDescription, setFormDescription] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formPayment, setFormPayment] = useState("Cartão de crédito");

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (scopeFilter === "month" && !tx.date.startsWith(monthPrefix)) {
        return false;
      }
      if (kindFilter !== "all" && tx.kind !== kindFilter) return false;
      if (
        q &&
        !tx.description.toLowerCase().includes(q) &&
        !tx.category.toLowerCase().includes(q) &&
        !(tx.paymentMethod ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, scopeFilter, monthPrefix, kindFilter, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.kind === "income") income += tx.amountCents;
      else expense += tx.amountCents;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const availableCategories = useMemo(
    () => categories.filter((c) => c.kind === formKind),
    [categories, formKind],
  );

  const openNew = (kind: "expense" | "income") => {
    setEditing(null);
    setFormKind(kind);
    const cats = categories.filter((c) => c.kind === kind);
    setFormCategory(cats[0]?.name ?? "Outros");
    const today = new Date();
    const isCurrentMonth =
      today.getFullYear() === year && today.getMonth() + 1 === month;
    const day = isCurrentMonth ? String(today.getDate()).padStart(2, "0") : "01";
    setFormDate(`${year}-${String(month).padStart(2, "0")}-${day}`);
    setFormDescription("");
    setFormAmount("");
    setFormPayment(kind === "expense" ? "Cartão de crédito" : "Pix");
    setModalOpen(true);
  };

  const openEdit = (tx: Transaction) => {
    setEditing(tx);
    setFormKind(tx.kind);
    setFormDate(tx.date);
    setFormCategory(tx.category);
    setFormDescription(tx.description);
    setFormAmount(centsToInputString(tx.amountCents));
    setFormPayment(tx.paymentMethod ?? "Pix");
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyToCents(formAmount);
    if (amountCents <= 0 || !formDescription.trim()) return;

    const payload: TransactionInput = {
      date: formDate,
      kind: formKind,
      category: formCategory,
      description: formDescription.trim(),
      amountCents,
      paymentMethod: formPayment || null,
    };

    if (editing) {
      await onUpdate(editing.id, payload);
    } else {
      await onCreate(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Action + filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição, categoria..."
              className="w-60 pl-8"
            />
          </div>

          <Select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as "all" | "expense" | "income")}
            className="w-36"
          >
            <option value="all">Todos os tipos</option>
            <option value="expense">Despesas</option>
            <option value="income">Receitas</option>
          </Select>

          <Select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as "month" | "all")}
            className="w-40"
          >
            <option value="month">Mês selecionado</option>
            <option value="all">Todos os meses</option>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => openNew("income")}>
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
            Nova Receita
          </Button>
          <Button size="sm" onClick={() => openNew("expense")}>
            <Plus className="h-3.5 w-3.5" />
            Nova Despesa
          </Button>
        </div>
      </div>

      {/* Quick summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="py-3">
          <div className="text-xs text-[var(--text-muted)]">Receitas Filtradas</div>
          <div className="font-num mt-1 text-lg font-bold text-[var(--accent)]">
            {formatCents(totals.income, privacyMode)}
          </div>
        </Card>
        <Card className="py-3">
          <div className="text-xs text-[var(--text-muted)]">Despesas Filtradas</div>
          <div className="font-num mt-1 text-lg font-bold text-[var(--danger)]">
            {formatCents(totals.expense, privacyMode)}
          </div>
        </Card>
        <Card className="py-3">
          <div className="text-xs text-[var(--text-muted)]">Saldo dos Lançamentos</div>
          <div
            className="font-num mt-1 text-lg font-bold"
            style={{
              color: totals.net >= 0 ? "var(--accent)" : "var(--danger)",
            }}
          >
            {formatCents(totals.net, privacyMode)}
          </div>
        </Card>
      </div>

      {/* Table */}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Pagamento</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                  >
                    Nenhum lançamento encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr
                    key={tx.id}
                    onContextMenu={(e) =>
                      openMenu(e, [
                        {
                          id: "edit",
                          label: "Editar lançamento",
                          icon: <Pencil className="h-3.5 w-3.5" />,
                          onClick: () => openEdit(tx),
                        },
                        {
                          id: "delete",
                          label: "Excluir lançamento",
                          icon: <Trash2 className="h-3.5 w-3.5" />,
                          danger: true,
                          dividerBefore: true,
                          onClick: () => onDelete(tx.id),
                        },
                      ])
                    }
                    className="transition-colors hover:bg-[var(--bg-card-hover)]"
                  >
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                      {formatDateBR(tx.date)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Badge tone={tx.kind === "income" ? "positive" : "negative"}>
                        {tx.kind === "income" ? "Receita" : "Despesa"}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                      {tx.category}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[var(--text-primary)]">
                      {tx.description}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--text-muted)]">
                      {tx.paymentMethod || "—"}
                    </td>
                    <td
                      className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs font-semibold"
                      style={{
                        color:
                          tx.kind === "income" ? "var(--accent)" : "var(--danger)",
                      }}
                    >
                      {tx.kind === "income" ? "+" : "-"}
                      {formatCents(tx.amountCents, privacyMode)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => openEdit(tx)}
                          title="Editar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 hover:text-[var(--danger)]"
                          onClick={() => onDelete(tx.id)}
                          title="Excluir"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? "Editar Lançamento" : "Novo Lançamento"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tipo
              </label>
              <Select
                value={formKind}
                onChange={(e) => {
                  const nextKind = e.target.value as "expense" | "income";
                  setFormKind(nextKind);
                  const cats = categories.filter((c) => c.kind === nextKind);
                  setFormCategory(cats[0]?.name ?? "Outros");
                }}
              >
                <option value="expense">Despesa</option>
                <option value="income">Receita</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Data
              </label>
              <Input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Categoria
              </label>
              <Select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
              >
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Valor (R$)
              </label>
              <Input
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Descrição
            </label>
            <Input
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Ex: Supermercado, Salário, Combustível..."
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Forma de Pagamento
            </label>
            <Select
              value={formPayment}
              onChange={(e) => setFormPayment(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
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
