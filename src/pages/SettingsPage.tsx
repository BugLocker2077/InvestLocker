import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Database,
  Download,
  EyeOff,
  FileSpreadsheet,
  Info,
  KeyRound,
  LayoutGrid,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { MascotAvatar } from "@/components/mascot/MascotAvatar";
import { MASCOT_META } from "@/components/mascot/mascotEngine";
import { Badge, Button, Card, cn, Input, Modal, Select } from "@/components/ui/primitives";
import { api, DEFAULT_SETTINGS } from "@/lib/api";
import { formatCents } from "@/lib/format";
import type {
  AppSettings,
  Category,
  DashboardStyleId,
  DashboardWidgetConfig,
  DashboardWidgetId,
  MascotCharacterId,
  MascotModeId,
  PortfolioId,
  ThemeId,
} from "@/types/finance";

interface SettingsPageProps {
  settings: AppSettings;
  categories: Category[];
  lockEnabled: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onAddCategory: (name: string, kind: "expense" | "income", color: string) => Promise<void>;
  onDeleteCategory: (id: number) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onLockStatusChanged: () => Promise<void>;
  onDataImported: () => Promise<void>;
  onUnlockSecretMascots: () => Promise<void>;
  onOpenWhatsNew?: () => void;
}

const THEME_OPTIONS: {
  id: ThemeId;
  name: string;
  desc: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "vault-obsidian",
    name: "InvestLocker Signature",
    desc: "Grafite obsidiana + esmeralda-menta harmonizado com o logo IL",
    swatches: ["#070a0f", "#0f1520", "#1fe09e"],
  },
  {
    id: "editorial-warm",
    name: "Editorial Warm",
    desc: "Tons quentes e orgânicos, leitura leve no dia a dia",
    swatches: ["#f7f4ef", "#fffdf9", "#0f766e"],
  },
  {
    id: "minimal-light",
    name: "Minimal Clean",
    desc: "Claro neutro estilo app desktop nativo",
    swatches: ["#f8fafc", "#ffffff", "#4f46e5"],
  },
  {
    id: "pro-terminal",
    name: "Pro Terminal",
    desc: "Preto profundo, alta densidade e números monospace",
    swatches: ["#040608", "#0a0f15", "#00d084"],
  },
];

const LAYOUT_OPTIONS: {
  id: DashboardStyleId;
  name: string;
  desc: string;
}[] = [
  {
    id: "bento",
    name: "Bento Grid Cofre",
    desc: "Card principal de balanço + barra de comprometimento + grid assimétrico moderno.",
  },
  {
    id: "editorial",
    name: "Editorial Financeiro",
    desc: "Hero tipográfico limpo sem excesso de bordas, gráfico de área protagonista e listas leves.",
  },
  {
    id: "executive",
    name: "Executivo Clássico",
    desc: "4 KPIs tradicionais no topo e blocos empilhados totalmente reordenáveis.",
  },
];

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  kpis: "KPIs / Balanço do Mês",
  mascot: "Mascote Companheiro (dicas & humor)",
  trend_chart: "Gráfico Receitas vs Despesas (12 meses)",
  expense_donut: "Gráfico de Rosca — Despesas por Categoria",
  expense_breakdown_chart: "Gráfico Empilhado — Avulsas vs Fixas vs Parcelas",
  portfolio_donut: "Mini-Carteira de Investimentos na Tela Inicial",
  categories: "Resumo por Categoria (barras)",
  relief_timeline: "Linha do Tempo de Alívio de Parcelas",
  overall_totals: "Totais Acumulados",
};

const MASCOT_MODES: { id: MascotModeId; label: string }[] = [
  { id: "both", label: "Dashboard + Flutuante" },
  { id: "dashboard", label: "Apenas no Dashboard" },
  { id: "floating", label: "Apenas Flutuante" },
  { id: "off", label: "Desativado" },
];

type SettingsTabId = "appearance" | "market" | "categories" | "security" | "backup" | "about";

const SETTINGS_TABS: { id: SettingsTabId; label: string; icon: typeof Palette }[] = [
  { id: "appearance", label: "Aparência", icon: Palette },
  { id: "market", label: "Mercado", icon: TrendingUp },
  { id: "categories", label: "Categorias", icon: Tag },
  { id: "security", label: "Segurança", icon: Shield },
  { id: "backup", label: "Backup & Dados", icon: Database },
  { id: "about", label: "Sobre", icon: Info },
];

export function SettingsPage({
  settings,
  categories,
  lockEnabled,
  onSaveSettings,
  onAddCategory,
  onDeleteCategory,
  onLoadDemo,
  onClearAll,
  onLockStatusChanged,
  onDataImported,
  onUnlockSecretMascots,
  onOpenWhatsNew,
}: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("appearance");
  const [logoClicks, setLogoClicks] = useState(0);
  const [newCatName, setNewCatName] = useState("");
  const [newCatKind, setNewCatKind] = useState<"expense" | "income">("expense");
  const [newCatColor, setNewCatColor] = useState("#10b981");
  const [confirmClear, setConfirmClear] = useState(false);

  // Lock state
  const [pinInput, setPinInput] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [recoveryKeyShown, setRecoveryKeyShown] = useState<string | null>(null);
  const [recoveryCopied, setRecoveryCopied] = useState(false);

  // Backup & CSV state
  const [backupPass, setBackupPass] = useState("");
  const [restorePass, setRestorePass] = useState("");
  const [csvImportKind, setCsvImportKind] = useState<"expense" | "income">("expense");
  const [b3PreviewItems, setB3PreviewItems] = useState<
    {
      ticker: string;
      name: string;
      quantity: number;
      priceCents: number;
      portfolio: PortfolioId | "ignore";
      existingPortfolio: PortfolioId | null;
    }[]
  >([]);
  const [b3ModalOpen, setB3ModalOpen] = useState(false);
  const [b3Committing, setB3Committing] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateUrl, setUpdateUrl] = useState<string | null>(null);
  const [updateDownloadUrl, setUpdateDownloadUrl] = useState<string | null>(null);
  const [updateAssetName, setUpdateAssetName] = useState<string | null>(null);
  const ilockInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const ofxInputRef = useRef<HTMLInputElement>(null);
  const b3InputRef = useRef<HTMLInputElement>(null);

  const readTextSmartEncoding = async (file: File): Promise<string> => {
    const buf = await file.arrayBuffer();
    const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (utf8.includes("\uFFFD")) {
      return new TextDecoder("iso-8859-1").decode(buf);
    }
    return utf8;
  };

  const handleImportOfxFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupMsg(null);
    try {
      const text = await readTextSmartEncoding(file);
      const res = await api.importOfxStatement(text);
      await onDataImported();
      setBackupMsg(
        `Extrato OFX importado: ${res.imported} lançamento(s) novo(s), ${res.duplicates} duplicado(s) ignorado(s).`,
      );
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const fileToBase64 = async (file: File): Promise<string> => {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const handleImportB3File = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupMsg(null);
    try {
      const lower = file.name.toLowerCase();
      const preview =
        lower.endsWith(".xlsx") || lower.endsWith(".xls")
          ? await api.previewB3PositionsXlsx(await fileToBase64(file))
          : await api.previewB3PositionsCsv(await readTextSmartEncoding(file));
      setB3PreviewItems(
        preview.map((item) => ({
          ticker: item.ticker,
          name: item.name,
          quantity: item.quantity,
          priceCents: item.priceCents,
          portfolio: item.suggestedPortfolio,
          existingPortfolio: item.existingPortfolio,
        })),
      );
      setB3ModalOpen(true);
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const handleConfirmB3Import = async () => {
    setB3Committing(true);
    try {
      const res = await api.commitB3PositionsImport(
        b3PreviewItems.map((i) => ({
          ticker: i.ticker,
          name: i.name,
          quantity: i.quantity,
          priceCents: i.priceCents,
          portfolio: i.portfolio,
        })),
      );
      await onDataImported();
      setB3ModalOpen(false);
      setB3PreviewItems([]);
      setBackupMsg(
        `Posição B3 sincronizada: ${res.created} ativo(s) criado(s), ${res.updated} atualizado(s), ${res.skipped} ignorado(s).`,
      );
    } catch (err) {
      setBackupMsg(String(err));
    } finally {
      setB3Committing(false);
    }
  };

  const applyPortfolioToStocks = (target: PortfolioId) => {
    setB3PreviewItems((prev) =>
      prev.map((item) =>
        item.portfolio === "acoes_dividendos" || item.portfolio === "acoes_valorizacao"
          ? { ...item, portfolio: target }
          : item,
      ),
    );
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    setUpdateUrl(null);
    setUpdateDownloadUrl(null);
    setUpdateAssetName(null);
    try {
      const res = await api.checkForUpdates();
      if (res.updateAvailable) {
        setUpdateMsg(
          `Nova versão disponível: v${res.latestVersion} (você está na v${res.currentVersion}).`,
        );
        setUpdateUrl(res.releaseUrl);
        setUpdateDownloadUrl(res.downloadUrl ?? null);
        setUpdateAssetName(res.assetName ?? null);
      } else {
        setUpdateMsg(
          `Você já está na versão mais recente (v${res.currentVersion}).`,
        );
      }
    } catch (err) {
      setUpdateMsg(String(err));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdateNow = async () => {
    if (!updateDownloadUrl) return;
    setInstallingUpdate(true);
    setUpdateMsg("Baixando instalador oficial do GitHub... aguarde.");
    try {
      await api.downloadAndInstallUpdate(updateDownloadUrl, updateAssetName);
      setUpdateMsg("Instalador iniciado! O InvestLocker será fechado para concluir a atualização.");
    } catch (err) {
      setUpdateMsg(String(err));
      setInstallingUpdate(false);
    }
  };

  const handleOpenExternalLink = async (url: string) => {
    try {
      await api.openExternalUrl(url);
    } catch (err) {
      setUpdateMsg(String(err));
    }
  };

  const downloadTextFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEnableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockMsg(null);
    if (pinInput.trim().length < 4) {
      setLockMsg("Use pelo menos 4 caracteres.");
      return;
    }
    if (pinInput !== pinConfirm) {
      setLockMsg("Os campos não coincidem.");
      return;
    }
    try {
      const res = await api.setAppLock(pinInput);
      setPinInput("");
      setPinConfirm("");
      setRecoveryKeyShown(res.recoveryKey);
      await onLockStatusChanged();
      setLockMsg("Bloqueio ativado! Guarde sua Chave de Recuperação abaixo em local seguro.");
    } catch (err) {
      setLockMsg(String(err));
    }
  };

  const handleRegenerateRecovery = async () => {
    setLockMsg(null);
    if (!pinInput.trim()) {
      setLockMsg("Digite seu PIN/senha atual no campo acima para gerar uma nova chave.");
      return;
    }
    try {
      const res = await api.regenerateRecoveryKey(pinInput);
      setPinInput("");
      setRecoveryKeyShown(res.recoveryKey);
      setLockMsg("Nova Chave de Recuperação gerada (a anterior foi invalidada).");
    } catch (err) {
      setLockMsg(String(err));
    }
  };

  const handleDisableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockMsg(null);
    try {
      await api.removeAppLock(pinInput);
      setPinInput("");
      setRecoveryKeyShown(null);
      await onLockStatusChanged();
      setLockMsg("Bloqueio do cofre removido.");
    } catch (err) {
      setLockMsg(String(err));
    }
  };

  const handleExportIlock = async () => {
    setBackupMsg(null);
    if (backupPass.trim().length < 4) {
      setBackupMsg("Digite uma senha (mín. 4 caracteres) para criptografar o backup .ilock.");
      return;
    }
    try {
      const content = await api.exportEncryptedBackup(backupPass);
      const today = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `investlocker-backup-${today}.ilock`,
        content,
        "application/json",
      );
      setBackupPass("");
      await onSaveSettings({
        ...settings,
        lastBackupAt: new Date().toISOString(),
      });
      setBackupMsg("Backup criptografado (.ilock) gerado com sucesso!");
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const handleRestoreIlockFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupMsg(null);
    if (!restorePass.trim()) {
      setBackupMsg("Digite a senha do backup antes de selecionar o arquivo .ilock.");
      return;
    }
    try {
      const text = await file.text();
      const summary = await api.importEncryptedBackup(text, restorePass);
      setRestorePass("");
      await onDataImported();
      setBackupMsg(summary);
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const handleExportCsv = async () => {
    setBackupMsg(null);
    try {
      const csv = await api.exportTransactionsCsv();
      const today = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `investlocker-lancamentos-${today}.csv`,
        csv,
        "text/csv;charset=utf-8",
      );
      setBackupMsg("CSV exportado (pronto para abrir no Excel)!");
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const handleImportCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupMsg(null);
    try {
      const text = await file.text();
      const res = await api.importTransactionsCsv(text, csvImportKind);
      await onDataImported();
      setBackupMsg(
        `CSV importado: ${res.imported} lançamento(s) adicionado(s), ${res.skipped} linha(s) ignorada(s).`,
      );
    } catch (err) {
      setBackupMsg(String(err));
    }
  };

  const orderedWidgets = [...settings.dashboardWidgets].sort(
    (a, b) => a.order - b.order,
  );

  const updateWidgets = (nextWidgets: DashboardWidgetConfig[]) => {
    onSaveSettings({ ...settings, dashboardWidgets: nextWidgets });
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedWidgets.length) return;
    const copy = orderedWidgets.map((w) => ({ ...w }));
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    updateWidgets(copy.map((w, i) => ({ ...w, order: i })));
  };

  const toggleWidget = (id: DashboardWidgetId) => {
    updateWidgets(
      orderedWidgets.map((w) =>
        w.id === id ? { ...w, visible: !w.visible } : w,
      ),
    );
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await onAddCategory(newCatName.trim(), newCatKind, newCatColor);
    setNewCatName("");
  };

  const expenseCats = categories.filter((c) => c.kind === "expense");
  const incomeCats = categories.filter((c) => c.kind === "income");

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-8">
      {/* Horizontal Settings Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-2.5">
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                active
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: APPEARANCE & DASHBOARD */}
      {activeTab === "appearance" && (
      <div className="space-y-6">
      {/* 1. Themes */}
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Tema de Cores
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Escolha a paleta visual do InvestLocker (salva automaticamente no SQLite)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {THEME_OPTIONS.map((t) => {
            const active =
              settings.theme === t.id ||
              (t.id === "vault-obsidian" && (settings.theme as string) === "fintech-dark");
            return (
              <button
                key={t.id}
                onClick={() => onSaveSettings({ ...settings, theme: t.id })}
                className="flex items-start justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer"
                style={{
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-muted)",
                }}
              >
                <div className="pr-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {t.name}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{t.desc}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                  {t.swatches.map((hex) => (
                    <span
                      key={hex}
                      className="h-5 w-5 rounded-full border border-white/15 shadow-xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Interface animations toggle */}
        <div className="mt-4 flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/50 px-3.5 py-2.5">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Animações da Interface
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Transições suaves entre telas, hover nos cards e animações do mascote
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              onSaveSettings({
                ...settings,
                animationsEnabled: !settings.animationsEnabled,
              })
            }
          >
            {settings.animationsEnabled ? "Ativadas" : "Desativadas"}
          </Button>
        </div>
      </Card>

      {/* 1B. Mascot Companion */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Mascote do InvestLocker
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Reage aos seus números reais (comemora metas, alerta gastos no vermelho e lembra dos investimentos)
            </p>
          </div>
          <Select
            value={settings.mascotMode}
            onChange={(e) =>
              onSaveSettings({
                ...settings,
                mascotMode: e.target.value as MascotModeId,
              })
            }
            className="w-48"
          >
            {MASCOT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(["locky", "owl", "piggy"] as MascotCharacterId[]).map((charId) => {
            const info = MASCOT_META[charId];
            const isSecretLocked =
              charId !== "locky" && !settings.unlockedSecretMascots;
            const active = !isSecretLocked && settings.mascotCharacter === charId;
            return (
              <button
                key={charId}
                type="button"
                disabled={isSecretLocked}
                onClick={() =>
                  !isSecretLocked &&
                  onSaveSettings({ ...settings, mascotCharacter: charId })
                }
                className="relative flex flex-col items-center rounded-xl border p-4 text-center transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
                style={{
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-muted)",
                }}
              >
                {isSecretLocked ? (
                  <>
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-muted)]">
                      <Lock className="h-6 w-6" />
                    </div>
                    <div className="mt-2 text-xs font-bold text-[var(--text-secondary)]">
                      Mascote Secreto
                    </div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      Bloqueado
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Descubra o segredo escondido do criador para desbloquear...
                    </p>
                  </>
                ) : (
                  <>
                    <MascotAvatar character={charId} mood="happy" size={64} />
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      {info.name}
                      {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--accent)]">
                      {info.role}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {info.desc}
                    </p>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* 2. Dashboard Layout Style */}
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Estilo de Layout do Dashboard
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Alterne livremente entre estilos para testar qual encaixa melhor na sua rotina
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {LAYOUT_OPTIONS.map((opt) => {
            const active = settings.dashboardStyle === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() =>
                  onSaveSettings({ ...settings, dashboardStyle: opt.id })
                }
                className="flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer"
                style={{
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-muted)",
                }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {opt.name}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Widget visibility & order */}
        <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Blocos visíveis e ordem no Dashboard
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => updateWidgets(DEFAULT_SETTINGS.dashboardWidgets)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar padrão
            </Button>
          </div>

          <div className="space-y-1.5">
            {orderedWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-3 py-2"
              >
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={w.visible}
                    onChange={() => toggleWidget(w.id)}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  {WIDGET_LABELS[w.id]}
                </label>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === 0}
                    onClick={() => moveWidget(idx, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={idx === orderedWidgets.length - 1}
                    onClick={() => moveWidget(idx, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
      </div>
      )}

      {/* TAB 2: MARKET & QUOTES */}
      {activeTab === "market" && (
      <div className="space-y-6">
      {/* 3. Market & Quotes Settings */}
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Mercado &amp; Cotações (B3 / BCB / Cripto)
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Selic, CDI, IPCA e IGP-M vêm direto do Banco Central. Ações/FIIs usam Yahoo Finance (ou brapi.dev) e Criptomoedas usam Binance/CoinGecko.
        </p>

        <div className="mt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Atualizar cotações automaticamente ao abrir
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Atualiza Dólar, BCB, B3 e Cripto silenciosamente em segundo plano (intervalo mínimo de 30 min)
              </div>
            </div>
            <Button
              variant={settings.autoRefreshQuotes ? "primary" : "secondary"}
              size="sm"
              onClick={() =>
                onSaveSettings({
                  ...settings,
                  autoRefreshQuotes: !settings.autoRefreshQuotes,
                })
              }
            >
              {settings.autoRefreshQuotes ? "Ativado" : "Desativado"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Mudar para &ldquo;Aguardar&rdquo; automaticamente acima do Preço Teto
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Quando a cotação passa do Preço Teto, alterna de Comprar para Aguardar (e volta para Comprar se cair abaixo; nunca altera ativos em Evitar)
              </div>
            </div>
            <Button
              variant={settings.autoWaitAboveCeiling ? "primary" : "secondary"}
              size="sm"
              onClick={() =>
                onSaveSettings({
                  ...settings,
                  autoWaitAboveCeiling: !settings.autoWaitAboveCeiling,
                })
              }
            >
              {settings.autoWaitAboveCeiling ? "Ativado" : "Manual"}
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Token brapi.dev (opcional)
            </label>
            <Input
              type="password"
              value={settings.brapiToken}
              onChange={(e) =>
                onSaveSettings({ ...settings, brapiToken: e.target.value })
              }
              placeholder="Cole seu token gratuito se desejar"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Meta Global de Renda Fixa (% do patrimônio)
            </label>
            <Input
              type="number"
              min={0}
              max={100}
              step={1}
              value={Math.round(settings.fixedIncomeTargetPct * 100)}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isNaN(v)) {
                  onSaveSettings({
                    ...settings,
                    fixedIncomeTargetPct: Math.min(100, Math.max(0, v)) / 100,
                  });
                }
              }}
            />
          </div>
        </div>
      </Card>
      </div>
      )}

      {/* TAB 3: CATEGORIES */}
      {activeTab === "categories" && (
      <div className="space-y-6">
      {/* 4. Categories */}
      <Card>
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Gerenciar Categorias
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Adicione ou remova categorias de Despesas e Receitas
        </p>

        <form onSubmit={handleAddCat} className="mt-4 flex flex-wrap items-center gap-2">
          <Input
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nome da nova categoria..."
            className="min-w-[180px] flex-1"
          />
          <Select
            value={newCatKind}
            onChange={(e) => setNewCatKind(e.target.value as "expense" | "income")}
            className="w-36"
          >
            <option value="expense">Despesa</option>
            <option value="income">Receita</option>
          </Select>
          <input
            type="color"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            className="h-9 w-11 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1"
            title="Cor da categoria"
          />
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Adicionar
          </Button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
              Despesas ({expenseCats.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {expenseCats.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  {c.name}
                  <button
                    onClick={() => onDeleteCategory(c.id)}
                    className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    title="Remover categoria"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
              Receitas ({incomeCats.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {incomeCats.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  {c.name}
                  <button
                    onClick={() => onDeleteCategory(c.id)}
                    className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    title="Remover categoria"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </Card>
      </div>
      )}

      {/* TAB 4: SECURITY */}
      {activeTab === "security" && (
      <div className="space-y-6">
      {/* 5. Vault Security (PIN / Password Lock) */}
      <Card>
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Segurança do Cofre (PIN / Senha)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Proteja a abertura do app com hash Argon2id local e bloqueie rápido com Ctrl+L
              </p>
            </div>
          </div>
          <Badge tone={lockEnabled ? "positive" : "neutral"}>
            {lockEnabled ? "Ativado" : "Desativado"}
          </Badge>
        </div>

        {!lockEnabled ? (
          <form onSubmit={handleEnableLock} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Novo PIN ou senha (mín. 4)"
            />
            <Input
              type="password"
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value)}
              placeholder="Confirmar PIN ou senha"
            />
            <Button type="submit" size="sm" className="h-9">
              <Lock className="h-3.5 w-3.5" />
              Ativar Bloqueio
            </Button>
          </form>
        ) : (
          <form onSubmit={handleDisableLock} className="flex flex-wrap items-center gap-3">
            <Input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Digite o PIN/senha atual..."
              className="max-w-xs"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={handleRegenerateRecovery}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Nova Chave de Recuperação
            </Button>
            <Button type="submit" variant="danger" size="sm" className="h-9">
              Remover Bloqueio
            </Button>
          </form>
        )}

        {recoveryKeyShown && (
          <div className="mt-4 rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Chave de Recuperação (uso único — guarde em local seguro)
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(recoveryKeyShown);
                    setRecoveryCopied(true);
                    setTimeout(() => setRecoveryCopied(false), 2000);
                  }}
                >
                  {recoveryCopied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {recoveryCopied ? "Copiada!" : "Copiar"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    downloadTextFile(
                      "InvestLocker-Recovery-Key.txt",
                      `InvestLocker — Chave de Recuperação\n\nChave: ${recoveryKeyShown}\n\nGuarde em local seguro. Permite redefinir seu PIN/senha caso esqueça.\n`,
                      "text/plain;charset=utf-8",
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar .txt
                </Button>
              </div>
            </div>
            <div className="font-num mt-2.5 rounded-lg bg-[var(--bg-input)] px-3 py-2 text-center text-sm font-bold tracking-wider text-[var(--accent)] select-all">
              {recoveryKeyShown}
            </div>
          </div>
        )}

        {lockMsg && (
          <p className="mt-2.5 text-xs font-medium text-[var(--accent)]">
            {lockMsg}
          </p>
        )}
      </Card>
      </div>
      )}

      {/* TAB 5: BACKUP, IMPORTERS & DATA */}
      {activeTab === "backup" && (
      <div className="space-y-6">
      {/* 6. Encrypted Backup (.ilock) & CSV Import/Export */}
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Backup Criptografado (.ilock) &amp; Planilha (CSV)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Exporte todo o cofre com criptografia AES-256-GCM ou importe/exporte lançamentos em CSV
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {/* Export .ilock */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Exportar Backup Completo Criptografado (.ilock)
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Inclui lançamentos, fixas, parcelamentos, investimentos e preferências (AES-256)
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="password"
                value={backupPass}
                onChange={(e) => setBackupPass(e.target.value)}
                placeholder="Senha do backup"
                className="w-40"
              />
              <Button size="sm" onClick={handleExportIlock}>
                <Download className="h-3.5 w-3.5" />
                Exportar .ilock
              </Button>
            </div>
          </div>

          {/* Restore .ilock */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Restaurar Backup (.ilock)
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Digite a senha do arquivo e selecione o .ilock para restaurar
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="password"
                value={restorePass}
                onChange={(e) => setRestorePass(e.target.value)}
                placeholder="Senha do arquivo"
                className="w-40"
              />
              <input
                ref={ilockInputRef}
                type="file"
                accept=".ilock,application/json"
                onChange={handleRestoreIlockFile}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => ilockInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Selecionar .ilock
              </Button>
            </div>
          </div>

          {/* CSV Export & Import */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Planilha CSV (Excel / Google Sheets)
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Importa CSV no formato da sua planilha (Data, Mês/Ano, Categoria, Descrição, Valor) ou exporta para Excel
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={csvImportKind}
                onChange={(e) =>
                  setCsvImportKind(e.target.value as "expense" | "income")
                }
                className="w-36"
              >
                <option value="expense">CSV Despesas</option>
                <option value="income">CSV Receitas</option>
              </Select>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsvFile}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => csvInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Importar CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" />
                Exportar CSV
              </Button>
            </div>
          </div>

          {/* Bank Statement OFX Importer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 p-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                Importar Extrato Bancário (.OFX)
                <Badge tone="positive">Sem duplicatas</Badge>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Compatível com Nubank, Inter, Itaú, Bradesco, BB, Santander e BTG — auto-categoriza e evita duplicar transações já importadas
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={ofxInputRef}
                type="file"
                accept=".ofx,.qfx,text/plain"
                onChange={handleImportOfxFile}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => ofxInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Importar .OFX
              </Button>
            </div>
          </div>

          {/* B3 Investor Area Position Excel/CSV Importer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 p-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                Importar Posição da Área do Investidor B3 (.XLSX / .CSV)
                <Badge tone="neutral">Escolha por ativo</Badge>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Lê direto o Excel (.xlsx) baixado da B3 (todas as abas) e abre uma tela para escolher a sub-carteira de cada ativo
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={b3InputRef}
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={handleImportB3File}
                className="hidden"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => b3InputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Importar B3 (.XLSX)
              </Button>
            </div>
          </div>
        </div>

        {backupMsg && (
          <p className="mt-3 text-xs font-medium text-[var(--accent)]">
            {backupMsg}
          </p>
        )}
      </Card>

      {/* 7. Data & Privacy */}
      <Card>
        <div className="mb-4 flex items-center gap-2">
          <Database className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Dados &amp; Privacidade
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Seus dados ficam 100% armazenados localmente em SQLite no seu computador
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/50 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <EyeOff className="h-4 w-4 text-[var(--text-secondary)]" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Modo Privacidade
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Oculta valores em R$ e percentuais em todas as telas
                </div>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onSaveSettings({ ...settings, privacyMode: !settings.privacyMode })
              }
            >
              {settings.privacyMode ? "Ativado" : "Desativado"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/50 px-3.5 py-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                Dados de Demonstração
                <Badge tone="neutral">Seguro para testes</Badge>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Substitui o banco atual por lançamentos fictícios para testar gráficos e layouts
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={onLoadDemo}>
              Carregar Dados Demo
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--danger-soft)] bg-[var(--danger-soft)]/30 px-3.5 py-3">
            <div>
              <div className="text-xs font-semibold text-[var(--danger)]">
                Limpar Todos os Lançamentos
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Remove lançamentos, despesas fixas e parcelamentos (mantém categorias e configurações)
              </div>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancelar
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClear(false);
                  }}
                >
                  Confirmar limpeza
                </Button>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar Dados
              </Button>
            )}
          </div>
        </div>
      </Card>
      </div>
      )}

      {/* TAB 6: ABOUT & UPDATES */}
      {activeTab === "about" && (
      <div className="space-y-6">
      {/* 8. About & Updates */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = logoClicks + 1;
                setLogoClicks(next);
                if (next >= 5 && !settings.unlockedSecretMascots) {
                  setLogoClicks(0);
                  void onUnlockSecretMascots();
                }
              }}
              className="rounded-xl transition-transform active:scale-95 cursor-pointer"
              title="InvestLocker"
            >
              <BrandLogo size="md" className="h-10 w-10" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  InvestLocker v0.2.5
                </h2>
                <Badge tone="neutral">AGPL-3.0</Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Criado por{" "}
                <button
                  type="button"
                  onClick={() => void handleOpenExternalLink("mailto:LostByteX@gmail.com")}
                  title="Enviar e-mail para LostByteX@gmail.com"
                  className="font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)] hover:underline cursor-pointer"
                >
                  BugLocker
                </button>{" "}
                •{" "}
                <button
                  type="button"
                  onClick={() =>
                    void handleOpenExternalLink("https://github.com/BugLocker2077/InvestLocker")
                  }
                  className="transition-colors hover:text-[var(--accent)] hover:underline cursor-pointer"
                >
                  github.com/BugLocker2077/InvestLocker
                </button>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenWhatsNew && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenWhatsNew}
              >
                Ver novidades
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCheckUpdates}
              disabled={checkingUpdate || installingUpdate}
            >
              {checkingUpdate ? "Verificando..." : "Verificar Atualizações"}
            </Button>
          </div>
        </div>

        {updateMsg && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-muted)]/60 px-3 py-2 text-xs text-[var(--text-secondary)]">
            <span>{updateMsg}</span>
            <div className="flex flex-wrap items-center gap-2">
              {updateDownloadUrl && (
                <Button
                  size="sm"
                  onClick={handleInstallUpdateNow}
                  disabled={installingUpdate}
                >
                  <Download className="h-3.5 w-3.5" />
                  {installingUpdate ? "Baixando..." : "Baixar e instalar agora"}
                </Button>
              )}
              {updateUrl && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleOpenExternalLink(updateUrl)}
                >
                  Abrir Release no GitHub
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
      </div>
      )}

      {/* B3 Per-Asset Portfolio Mapping Modal */}
      <Modal
        open={b3ModalOpen}
        title={`Revisar Posição B3 (${b3PreviewItems.length} ativo${b3PreviewItems.length === 1 ? "" : "s"})`}
        onClose={() => {
          if (!b3Committing) setB3ModalOpen(false);
        }}
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            Escolha em qual sub-carteira cada ativo deve entrar (ou selecione <strong>Ignorar</strong> para pular).
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">Atalho para ações:</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => applyPortfolioToStocks("acoes_dividendos")}
            >
              Todas → Dividendos
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => applyPortfolioToStocks("acoes_valorizacao")}
            >
              Todas → Valorização
            </Button>
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {b3PreviewItems.map((item, idx) => (
              <div
                key={`${item.ticker}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-num text-xs font-bold text-[var(--text-primary)]">
                      {item.ticker}
                    </span>
                    {item.existingPortfolio && (
                      <Badge tone="neutral">Já na carteira</Badge>
                    )}
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-muted)]">
                    {item.name} • Qtd: {item.quantity}
                    {item.priceCents > 0
                      ? ` • ${formatCents(item.priceCents, false)}`
                      : ""}
                  </div>
                </div>
                <Select
                  value={item.portfolio}
                  onChange={(e) => {
                    const nextPort = e.target.value as PortfolioId | "ignore";
                    setB3PreviewItems((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx ? { ...row, portfolio: nextPort } : row,
                      ),
                    );
                  }}
                  className="w-44 text-xs"
                >
                  <option value="acoes_dividendos">Ações — Dividendos</option>
                  <option value="acoes_valorizacao">Ações — Valorização</option>
                  <option value="fiis">FIIs</option>
                  <option value="renda_fixa">Renda Fixa</option>
                  <option value="cripto">Cripto</option>
                  <option value="ignore">Ignorar este ativo</option>
                </Select>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={b3Committing}
              onClick={() => setB3ModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={b3Committing}
              onClick={() => void handleConfirmB3Import()}
            >
              {b3Committing
                ? "Importando..."
                : `Importar ${b3PreviewItems.filter((i) => i.portfolio !== "ignore").length} ativo(s)`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
