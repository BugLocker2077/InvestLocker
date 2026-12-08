import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { WindowControls } from "@/components/layout/WindowControls";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/api";

interface LockScreenProps {
  onUnlock: (secret: string) => Promise<boolean>;
  onRecovered: () => void;
  onEmergencyReset: () => Promise<void>;
}

type ScreenMode = "unlock" | "recover" | "reset" | "new-key";

export function LockScreen({
  onUnlock,
  onRecovered,
  onEmergencyReset,
}: LockScreenProps) {
  const [mode, setMode] = useState<ScreenMode>("unlock");
  const [secret, setSecret] = useState("");
  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");
  const [newSecret, setNewSecret] = useState("");
  const [newSecretConfirm, setNewSecretConfirm] = useState("");
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const downloadRecoveryTxt = (key: string) => {
    const content = [
      "InvestLocker — Chave de Recuperação do Cofre",
      "============================================",
      "",
      `Chave: ${key}`,
      "",
      "Guarde este arquivo em local seguro (pendrive, gerenciador de senhas ou impresso).",
      "Esta chave permite redefinir seu PIN/senha caso você esqueça. Uso único.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "InvestLocker-Recovery-Key.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secret.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await onUnlock(secret);
      if (!ok) {
        setError("PIN ou senha incorreto. Tente novamente.");
        setSecret("");
      }
    } catch {
      setError("Falha ao verificar senha.");
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newSecret.trim().length < 4) {
      setError("O novo PIN/senha precisa ter pelo menos 4 caracteres.");
      return;
    }
    if (newSecret !== newSecretConfirm) {
      setError("Os novos PINs/senhas não coincidem.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.recoverWithKey(recoveryKeyInput, newSecret);
      setFreshKey(res.recoveryKey);
      setMode("new-key");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.emergencyResetVault(resetConfirmText);
      await onEmergencyReset();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex h-screen w-screen items-center justify-center bg-[var(--bg-app)] p-6">
      <div
        data-tauri-drag-region
        className="fixed top-0 right-0 left-0 flex h-11 items-center justify-end px-3"
      >
        <WindowControls />
      </div>

      <div className="card-vault-hero page-enter w-full max-w-sm p-7 shadow-2xl">
        {/* UNLOCK MODE */}
        {mode === "unlock" && (
          <>
            <div className="flex flex-col items-center text-center">
              <BrandLogo size="lg" className="rounded-2xl shadow-lg" />
              <h1 className="mt-4 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                InvestLocker Bloqueado
              </h1>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Digite seu PIN ou senha para destravar o cofre financeiro local.
              </p>
            </div>

            <form onSubmit={handleUnlockSubmit} className="mt-6 space-y-3">
              <Input
                type="password"
                autoFocus
                value={secret}
                onChange={(e) => {
                  setSecret(e.target.value);
                  setError(null);
                }}
                placeholder="Digite seu PIN ou senha..."
                className="h-10 text-center tracking-widest"
              />

              {error && (
                <p className="text-center text-xs font-medium text-[var(--danger)]">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={busy || secret.trim().length === 0}
                className="h-10 w-full"
              >
                <ShieldCheck className="h-4 w-4" />
                {busy ? "Verificando..." : "Desbloquear Cofre"}
              </Button>
            </form>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("recover");
                }}
                className="text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                Esqueci minha senha
              </button>
            </div>
          </>
        )}

        {/* RECOVER WITH KEY MODE */}
        {mode === "recover" && (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("unlock");
                }}
                className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                title="Voltar"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Recuperar Acesso ao Cofre
              </h2>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
              Cole sua <strong>Chave de Recuperação</strong> (ex: <code className="font-num">ILOCK-XXXX-...</code>) para definir um novo PIN ou senha sem perder seus dados.
            </p>

            <form onSubmit={handleRecoverSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Chave de Recuperação
                </label>
                <Input
                  value={recoveryKeyInput}
                  onChange={(e) => {
                    setRecoveryKeyInput(e.target.value.toUpperCase());
                    setError(null);
                  }}
                  placeholder="ILOCK-XXXX-XXXX-XXXX-XXXX"
                  className="font-num text-xs"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Novo PIN ou Senha
                </label>
                <Input
                  type="password"
                  value={newSecret}
                  onChange={(e) => setNewSecret(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Confirmar Novo PIN ou Senha
                </label>
                <Input
                  type="password"
                  value={newSecretConfirm}
                  onChange={(e) => setNewSecretConfirm(e.target.value)}
                  placeholder="Repita o novo PIN/senha"
                  required
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-[var(--danger)]">{error}</p>
              )}

              <Button type="submit" disabled={busy} className="w-full">
                <KeyRound className="h-4 w-4" />
                {busy ? "Validando..." : "Redefinir Senha"}
              </Button>
            </form>

            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setResetConfirmText("");
                  setMode("reset");
                }}
                className="text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
              >
                Perdi a senha e a chave — Reset de emergência
              </button>
            </div>
          </>
        )}

        {/* NEW RECOVERY KEY DISPLAY AFTER RECOVERY */}
        {mode === "new-key" && freshKey && (
          <>
            <div className="text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                Senha Redefinida!
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Sua chave anterior foi invalidada. Guarde esta <strong>nova Chave de Recuperação</strong> em local seguro:
              </p>
            </div>

            <div className="font-num mt-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-input)] p-3 text-center text-xs font-bold tracking-wider text-[var(--accent)] select-all">
              {freshKey}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(freshKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copiada!" : "Copiar"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadRecoveryTxt(freshKey)}
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .txt
              </Button>
            </div>

            <Button className="mt-4 w-full" onClick={onRecovered}>
              Já guardei — Entrar no Cofre
            </Button>
          </>
        )}

        {/* EMERGENCY RESET MODE */}
        {mode === "reset" && (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("recover");
                }}
                className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-bold text-[var(--danger)]">
                Reset de Emergência
              </h2>
            </div>

            <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
              <p className="leading-relaxed">
                Esta ação remove o bloqueio <strong>e apaga permanentemente</strong> todos os lançamentos, fixas, parcelas e investimentos locais. Se você tiver um backup <code className="font-num">.ilock</code>, poderá restaurá-lo depois.
              </p>
            </div>

            <form onSubmit={handleResetSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                  Digite <strong className="text-[var(--danger)]">RESETAR</strong> para confirmar:
                </label>
                <Input
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESETAR"
                  className="font-num"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-[var(--danger)]">{error}</p>
              )}

              <Button
                type="submit"
                variant="danger"
                disabled={busy || resetConfirmText.trim().toUpperCase() !== "RESETAR"}
                className="w-full"
              >
                {busy ? "Resetando..." : "Apagar Tudo e Destravar"}
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 border-t border-[var(--border-subtle)] pt-3 text-center text-[11px] text-[var(--text-muted)]">
          InvestLocker • por{" "}
          <a
            href="mailto:LostByteX@gmail.com"
            title="Enviar e-mail para LostByteX@gmail.com"
            className="font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)] hover:underline"
          >
            BugLocker
          </a>
        </div>
      </div>
    </div>
  );
}
