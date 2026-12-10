import { Heart, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Badge, Button, Modal } from "@/components/ui/primitives";

export const APP_VERSION = "0.2.5";
export const WHATS_NEW_STORAGE_KEY = "investlocker:lastSeenVersion";

interface ReleaseHighlight {
  title: string;
  desc: string;
}

const RELEASE_HIGHLIGHTS: Record<string, ReleaseHighlight[]> = {
  "0.2.5": [
    {
      title: "Configurações organizadas por abas",
      desc: "Acabou a lista gigante! Agora Configurações está dividida em 6 abas limpas: Aparência, Mercado, Categorias, Segurança, Backup & Dados e Sobre.",
    },
  ],
  "0.2.4": [
    {
      title: "Simulador Buy & Hold (Só Comprar)",
      desc: "Ativos em Aguardar ou já acima da meta agora mostram 'Manter' (nunca sugerindo vendas). Ao digitar um aporte, o app distribui exatamente esse valor entre as ações mais atrasadas!",
    },
    {
      title: "Prioridade #1 quando não há aporte digitado",
      desc: "Sem preencher o campo Aporte, o app destaca automaticamente qual é o 1º ativo da fila (★ Prioridade #1) que você precisa comprar para equilibrar a carteira.",
    },
    {
      title: "Resumo de alocação e sobra em tempo real",
      desc: "Ao simular um aporte (ex: R$ 1.000), a barra mostra quanto todas as compras juntas somam e quanto sobra no caixa.",
    },
  ],
  "0.2.3": [
    {
      title: "Status 'Aguardar' automático acima do Preço Teto",
      desc: "Quando um ativo ultrapassa o Preço Teto, ele passa sozinho de Comprar para Aguardar (e volta se cair abaixo). Você pode voltar ao modo manual em Configurações → Mercado.",
    },
    {
      title: "Proteção contra ativos duplicados + consolidação B3",
      desc: "O app agora impede cadastrar o mesmo ticker duas vezes na mesma sub-carteira e soma automaticamente linhas repetidas ao importar planilhas da B3.",
    },
    {
      title: "Botão direito 'Adicionar Ativo' em Minha Carteira",
      desc: "Clique com o botão direito em qualquer área da aba Minha Carteira para adicionar um novo ativo ou atualizar cotações rapidamente.",
    },
  ],
  "0.2.2": [
    {
      title: "Importação nativa de Excel (.xlsx) da B3!",
      desc: "Agora você pode importar o arquivo .xlsx baixado direto da Área do Investidor B3 (tanto Posição quanto Proventos), sem precisar converter para CSV.",
    },
    {
      title: "Leitura automática de todas as abas da B3",
      desc: "O app lê Ações, FIIs, Renda Fixa e Tesouro Direto de uma vez, ignora linhas de Total e abre a tela para escolher em qual sub-carteira cada ativo entra.",
    },
    {
      title: "Cotações automáticas ao abrir",
      desc: "Dólar, BCB, B3 e Cripto atualizam sozinhos em segundo plano ao abrir o app (com intervalo mínimo de 30 min).",
    },
  ],
  "0.2.1": [
    {
      title: "Cotações automáticas ao abrir",
      desc: "Dólar, Selic, CDI, B3 e Cripto agora atualizam sozinhos em segundo plano ao abrir o app (a cada 30 min, sem travar nada).",
    },
    {
      title: "Escolha por ativo ao importar CSV da B3",
      desc: "Ao importar sua Posição da B3, agora você pode escolher individualmente em qual sub-carteira cada ativo entra — ou ignorar algum.",
    },
    {
      title: "Menu mais limpo",
      desc: "A aba de investimentos agora se chama Minha Carteira, removendo o 'Metas' duplicado na barra lateral.",
    },
    {
      title: "Novidades da versão",
      desc: "A partir de agora, sempre que você atualizar o app, vai ver rapidinho aqui o que mudou!",
    },
  ],
};

interface WhatsNewModalProps {
  open: boolean;
  onClose: () => void;
}

export function WhatsNewModal({ open, onClose }: WhatsNewModalProps) {
  const items = RELEASE_HIGHLIGHTS[APP_VERSION] ?? [];

  return (
    <Modal open={open} title="" onClose={onClose}>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <BrandLogo size="md" className="h-11 w-11 rounded-xl" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Novidades da atualização
              </h3>
              <Badge tone="positive">v{APP_VERSION}</Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Veja rapidinho o que chegou de novo no InvestLocker:
            </p>
          </div>
        </div>

        {/* Highlights list */}
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li
              key={item.title}
              className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {item.title}
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {item.desc}
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* Creator note */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
          <span className="flex items-center gap-2">
            <Heart className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span>
              Recado do criador (<strong>BugLocker</strong>): <em>espero que goste &lt;3</em>
            </span>
          </span>
        </div>

        <div className="flex justify-end pt-1">
          <Button size="sm" onClick={onClose}>
            Entendi, vamos lá!
          </Button>
        </div>
      </div>
    </Modal>
  );
}
