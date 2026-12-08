import { Badge, Card, Select } from "@/components/ui/primitives";
import { formatCents, formatPercent } from "@/lib/format";
import type { MonthlyHistoryPoint } from "@/types/finance";

interface ProjectionPageProps {
  history: MonthlyHistoryPoint[];
  monthsCount: number;
  onChangeMonthsCount: (n: number) => void;
  privacyMode: boolean;
  selectedYear: number;
  selectedMonth: number;
}

export function ProjectionPage({
  history,
  monthsCount,
  onChangeMonthsCount,
  privacyMode,
  selectedYear,
  selectedMonth,
}: ProjectionPageProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-muted)]">
          Projeção automática combinando lançamentos avulsos, despesas fixas e parcelas futuras.
        </p>
        <Select
          value={monthsCount}
          onChange={(e) => onChangeMonthsCount(Number(e.target.value))}
          className="w-44"
        >
          <option value={12}>Próximos 12 meses</option>
          <option value={24}>Próximos 24 meses</option>
          <option value={36}>Próximos 36 meses</option>
          <option value={60}>Próximos 60 meses</option>
        </Select>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                <th className="px-4 py-3">Mês/Ano</th>
                <th className="px-4 py-3 text-right">Receitas</th>
                <th className="px-4 py-3 text-right">Avulsas</th>
                <th className="px-4 py-3 text-right">Fixas</th>
                <th className="px-4 py-3 text-right">Parcelas</th>
                <th className="px-4 py-3 text-right">Total Despesas</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3 text-right">% Poupado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {history.map((row) => {
                const isSelected =
                  row.year === selectedYear && row.month === selectedMonth;
                return (
                  <tr
                    key={row.label}
                    className="transition-colors hover:bg-[var(--bg-card-hover)]"
                    style={
                      isSelected
                        ? { backgroundColor: "var(--accent-soft)" }
                        : undefined
                    }
                  >
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
                      {row.label}{" "}
                      {isSelected && <Badge tone="positive" className="ml-1">Atual</Badge>}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--accent)]">
                      {formatCents(row.incomeCents, privacyMode)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                      {formatCents(row.variableExpenseCents, privacyMode)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                      {formatCents(row.fixedCents, privacyMode)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--warning)]">
                      {formatCents(row.installmentCents, privacyMode)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs font-semibold text-[var(--danger)]">
                      {formatCents(row.expenseCents, privacyMode)}
                    </td>
                    <td
                      className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs font-bold"
                      style={{
                        color:
                          row.balanceCents >= 0
                            ? "var(--accent)"
                            : "var(--danger)",
                      }}
                    >
                      {formatCents(row.balanceCents, privacyMode)}
                    </td>
                    <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                      {formatPercent(row.savingsRate, privacyMode)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
