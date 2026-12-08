import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
  formatMMYYYY,
  MONTH_NAMES,
  parseCurrencyToCents,
} from "@/lib/format";
import type {
  Category,
  Installment,
  InstallmentInput,
} from "@/types/finance";

interface InstallmentsPageProps {
  year: number;
  month: number;
  installments: Installment[];
  categories: Category[];
  privacyMode: boolean;
  onCreate: (input: InstallmentInput) => Promise<void>;
  onUpdate: (id: number, input: InstallmentInput) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function endMonthOf(inst: Installment) {
  const startIdx = inst.startYear * 12 + (inst.startMonth - 1);
  const endIdx = startIdx + inst.installmentsCount - 1;
  return {
    year: Math.floor(endIdx / 12),
    month: (endIdx % 12) + 1,
    startIdx,
    endIdx,
  };
}

export function InstallmentsPage({
  year,
  month,
  installments,
  categories,
  privacyMode,
  onCreate,
  onUpdate,
  onDelete,
}: InstallmentsPageProps) {
  const { openMenu } = useContextMenu();
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const selectedIdx = year * 12 + (month - 1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Installment | null>(null);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Empréstimos");
  const [totalStr, setTotalStr] = useState("");
  const [countStr, setCountStr] = useState("10");
  const [startYear, setStartYear] = useState(year);
  const [startMonth, setStartMonth] = useState(month);

  const monthlyActiveTotal = installments.reduce((sum, inst) => {
    const { startIdx, endIdx } = endMonthOf(inst);
    if (selectedIdx >= startIdx && selectedIdx <= endIdx) {
      return sum + Math.round(inst.totalCents / inst.installmentsCount);
    }
    return sum;
  }, 0);

  const openNew = () => {
    setEditing(null);
    setDescription("");
    setCategory(
      expenseCategories.find((c) => c.name === "Empréstimos")?.name ??
        expenseCategories[0]?.name ??
        "Outros",
    );
    setTotalStr("");
    setCountStr("6");
    setStartYear(year);
    setStartMonth(month);
    setModalOpen(true);
  };

  const openEdit = (inst: Installment) => {
    setEditing(inst);
    setDescription(inst.description);
    setCategory(inst.category);
    setTotalStr(centsToInputString(inst.totalCents));
    setCountStr(String(inst.installmentsCount));
    setStartYear(inst.startYear);
    setStartMonth(inst.startMonth);
    setModalOpen(true);
  };

  const previewParcelCents = (() => {
    const total = parseCurrencyToCents(totalStr);
    const cnt = Number.parseInt(countStr, 10);
    if (total <= 0 || !cnt || cnt <= 0) return 0;
    return Math.round(total / cnt);
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalCents = parseCurrencyToCents(totalStr);
    const installmentsCount = Number.parseInt(countStr, 10);
    if (totalCents <= 0 || !installmentsCount || installmentsCount <= 0 || !description.trim()) {
      return;
    }

    const payload: InstallmentInput = {
      description: description.trim(),
      category,
      totalCents,
      installmentsCount,
      startYear,
      startMonth,
    };

    if (editing) await onUpdate(editing.id, payload);
    else await onCreate(payload);
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Card className="py-3">
          <div className="text-xs text-[var(--text-muted)]">
            Parcelas no Mês Selecionado ({formatMMYYYY(year, month)})
          </div>
          <div className="font-num text-xl font-bold text-[var(--danger)]">
            {formatCents(monthlyActiveTotal, privacyMode)}
          </div>
        </Card>

        <Button size="sm" onClick={openNew}>
          <Plus className="h-3.5 w-3.5" />
          Novo Parcelamento
        </Button>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Período</th>
                <th className="px-4 py-3">Parcela Atual</th>
                <th className="px-4 py-3 text-right">Valor da Parcela</th>
                <th className="px-4 py-3 text-right">Valor Total</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {installments.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                  >
                    Nenhum parcelamento cadastrado. As parcelas cadastradas aqui entram automaticamente na projeção mensal.
                  </td>
                </tr>
              ) : (
                installments.map((inst) => {
                  const end = endMonthOf(inst);
                  const parcelCents = Math.round(
                    inst.totalCents / inst.installmentsCount,
                  );
                  const currentNum = selectedIdx - end.startIdx + 1;
                  const status =
                    selectedIdx < end.startIdx
                      ? "Futuro"
                      : selectedIdx > end.endIdx
                        ? "Quitado"
                        : `${currentNum}/${inst.installmentsCount}`;

                  return (
                    <tr
                      key={inst.id}
                      onContextMenu={(e) =>
                        openMenu(e, [
                          {
                            id: "edit",
                            label: "Editar parcelamento",
                            icon: <Pencil className="h-3.5 w-3.5" />,
                            onClick: () => openEdit(inst),
                          },
                          {
                            id: "delete",
                            label: "Excluir parcelamento",
                            icon: <Trash2 className="h-3.5 w-3.5" />,
                            danger: true,
                            dividerBefore: true,
                            onClick: () => onDelete(inst.id),
                          },
                        ])
                      }
                      className="transition-colors hover:bg-[var(--bg-card-hover)]"
                    >
                      <td className="px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                        {inst.description}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {inst.category}
                      </td>
                      <td className="font-num px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        {formatMMYYYY(inst.startYear, inst.startMonth)} →{" "}
                        {formatMMYYYY(end.year, end.month)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            status === "Quitado"
                              ? "positive"
                              : status === "Futuro"
                                ? "neutral"
                                : "warning"
                          }
                        >
                          {status}
                        </Badge>
                      </td>
                      <td className="font-num px-4 py-2.5 text-right text-xs font-semibold text-[var(--danger)]">
                        {formatCents(parcelCents, privacyMode)}
                      </td>
                      <td className="font-num px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                        {formatCents(inst.totalCents, privacyMode)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openEdit(inst)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 hover:text-[var(--danger)]"
                            onClick={() => onDelete(inst.id)}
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
        title={editing ? "Editar Parcelamento" : "Novo Parcelamento / Empréstimo"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Descrição
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Empréstimo Nubank, Notebook..."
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
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Valor Total (R$)
              </label>
              <Input
                value={totalStr}
                onChange={(e) => setTotalStr(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Nº Parcelas
              </label>
              <Input
                type="number"
                min={1}
                max={120}
                value={countStr}
                onChange={(e) => setCountStr(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Mês 1ª Parcela
              </label>
              <Select
                value={startMonth}
                onChange={(e) => setStartMonth(Number(e.target.value))}
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Ano 1ª Parcela
              </label>
              <Input
                type="number"
                min={2020}
                max={2040}
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                required
              />
            </div>
          </div>

          {previewParcelCents > 0 && (
            <div className="rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              Valor estimado por parcela:{" "}
              <span className="font-num font-bold text-[var(--text-primary)]">
                {formatCents(previewParcelCents, privacyMode)}
              </span>
            </div>
          )}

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
