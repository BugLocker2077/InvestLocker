export const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export const PAYMENT_METHODS = [
  "Cartão de crédito",
  "Pix",
  "Débito",
  "Dinheiro",
  "Boleto",
  "Cartão VA/VR",
  "Transferência",
];

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCents(cents: number, privacyMode = false): string {
  if (privacyMode) return "R$ •••••";
  return brlFormatter.format(cents / 100);
}

export function formatPercent(rate: number, privacyMode = false): string {
  if (privacyMode) return "••%";
  return `${(rate * 100).toFixed(1).replace(".", ",")}%`;
}

export function parseCurrencyToCents(raw: string): number {
  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const num = Number.parseFloat(cleaned);
  if (Number.isNaN(num)) return 0;
  return Math.round(num * 100);
}

export function centsToInputString(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? ""} ${year}`;
}

export function formatMMYYYY(year: number, month: number): string {
  return `${String(month).padStart(2, "0")}/${year}`;
}

export function formatDateBR(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
