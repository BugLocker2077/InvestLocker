import { formatCents, formatPercent } from "@/lib/format";
import type {
  Goal,
  InstallmentReliefItem,
  InvestmentAsset,
  MascotCharacterId,
  MonthlySummary,
} from "@/types/finance";

export type MascotMood = "happy" | "calm" | "worried" | "angry" | "investor";

export interface MascotSpeech {
  mood: MascotMood;
  badge: string;
  title: string;
  message: string;
}

export const MASCOT_META: Record<
  MascotCharacterId,
  { name: string; role: string; desc: string }
> = {
  locky: {
    name: "Locky",
    role: "Guardião do Cofre",
    desc: "Cadeado-cofre geométrico nas cores do InvestLocker",
  },
  owl: {
    name: "Athena",
    role: "Coruja Estrategista",
    desc: "Coruja minimalista focada em sabedoria e longo prazo",
  },
  piggy: {
    name: "BitPig",
    role: "Cofrinho Fintech",
    desc: "Releitura moderna do cofrinho clássico com fenda luminosa",
  },
};

export function buildMascotSpeeches(params: {
  summary: MonthlySummary;
  reliefItems: InstallmentReliefItem[];
  assets: InvestmentAsset[];
  goals: Goal[];
  fixedIncomeTargetPct: number;
  lastBackupAt?: string | null;
  privacyMode: boolean;
}): { primaryMood: MascotMood; speeches: MascotSpeech[] } {
  const {
    summary,
    reliefItems,
    assets,
    goals,
    fixedIncomeTargetPct,
    lastBackupAt,
    privacyMode,
  } = params;
  const speeches: MascotSpeech[] = [];

  const hasBudgetData =
    summary.totalIncomeCents > 0 || summary.totalExpenseCents > 0;
  const totalWealthCents = assets.reduce(
    (acc, a) => acc + Math.round(a.currentPriceCents * a.quantity),
    0,
  );
  const fixedIncomeCents = assets
    .filter((a) => a.portfolio === "renda_fixa")
    .reduce((acc, a) => acc + Math.round(a.currentPriceCents * a.quantity), 0);
  const missingFixedCents = Math.max(
    0,
    Math.round(totalWealthCents * fixedIncomeTargetPct) - fixedIncomeCents,
  );

  let primaryMood: MascotMood = "calm";

  if (!hasBudgetData && totalWealthCents === 0) {
    primaryMood = "happy";
    speeches.push({
      mood: "happy",
      badge: "Bem-vindo!",
      title: "Cofre pronto para começar!",
      message:
        "Aperte Ctrl+K para lançar um gasto rapidinho (ex: 'gasto 35,90 padaria') ou carregue os Dados Demo em Configurações para me ver reagindo aos números!",
    });
    return { primaryMood, speeches };
  }

  // 1. Budget health reaction
  if (summary.balanceCents < 0) {
    primaryMood = "angry";
    speeches.push({
      mood: "angry",
      badge: "Alerta no Orçamento",
      title: "Ei! Segura o cartão de crédito!",
      message: `Este mês está fechando no vermelho em ${formatCents(Math.abs(summary.balanceCents), privacyMode)}. Dá uma olhada nas despesas avulsas e evita novos parcelamentos agora!`,
    });
  } else if (summary.totalIncomeCents > 0 && summary.savingsRate >= 0.2) {
    primaryMood = "happy";
    speeches.push({
      mood: "happy",
      badge: "Mandou bem!",
      title: "Meta de poupança batida!",
      message: `Você poupou ${formatPercent(summary.savingsRate, privacyMode)} da renda neste mês (${formatCents(summary.balanceCents, privacyMode)} livres). Esse excedente já pode ir direto para o Simulador de Aporte!`,
    });
  } else if (
    summary.totalIncomeCents > 0 &&
    summary.totalExpenseCents / summary.totalIncomeCents > 0.85
  ) {
    primaryMood = "worried";
    speeches.push({
      mood: "worried",
      badge: "Atenção",
      title: "Orçamento bem apertado neste mês",
      message: `Suas despesas já consumiram ${formatPercent(summary.totalExpenseCents / summary.totalIncomeCents, privacyMode)} da receita. Tente preservar uma folga para imprevistos e aportes.`,
    });
  } else if (hasBudgetData) {
    primaryMood = "calm";
    speeches.push({
      mood: "calm",
      badge: "No Azul",
      title: "Mês equilibrado e no positivo!",
      message: `Saldo positivo de ${formatCents(summary.balanceCents, privacyMode)} (${formatPercent(summary.savingsRate, privacyMode)} poupado). Que tal tentar chegar em 20% no próximo mês?`,
    });
  }

  // 2. Top expense category tip
  if (summary.expensesByCategory.length > 0 && summary.totalExpenseCents > 0) {
    const top = summary.expensesByCategory[0];
    const pct = top.totalCents / summary.totalExpenseCents;
    if (pct >= 0.3) {
      speeches.push({
        mood: pct >= 0.45 ? "worried" : "calm",
        badge: "Raio-X dos Gastos",
        title: `${top.category} puxou ${formatPercent(pct, privacyMode)} das despesas`,
        message: `Sua maior categoria no mês é ${top.category} com ${formatCents(top.totalCents, privacyMode)}. Vale conferir se há algo recorrente que dá para enxugar.`,
      });
    }
  }

  // 3. Installment relief encouragement
  if (reliefItems.length > 0) {
    const next = reliefItems[0];
    speeches.push({
      mood: "happy",
      badge: "Alívio à Vista",
      title: `Faltam ${next.remainingInstallments}x de ${next.description}`,
      message: `A partir de ${next.reliefLabel}, sua fatura cai ${formatCents(next.monthlyCents, privacyMode)}/mês! Já planeja direcionar parte dessa folga para investimentos.`,
    });
  }

  // 4. Fixed income target reminder
  if (totalWealthCents > 0 && missingFixedCents > 0) {
    speeches.push({
      mood: "worried",
      badge: "Proteção de Carteira",
      title: "Reforce sua Renda Fixa",
      message: `Faltam ${formatCents(missingFixedCents, privacyMode)} em Renda Fixa para atingir sua meta de ${(fixedIncomeTargetPct * 100).toFixed(0)}% do patrimônio. Liquidez te protege nas quedas da bolsa!`,
    });
  } else if (totalWealthCents > 0 && missingFixedCents === 0) {
    speeches.push({
      mood: "investor",
      badge: "Reserva em Dia",
      title: "Meta de Renda Fixa atingida!",
      message: `Seu patrimônio de ${formatCents(totalWealthCents, privacyMode)} está com a meta de ${(fixedIncomeTargetPct * 100).toFixed(0)}% em Renda Fixa protegida. Pode focar nos aportes em ações e FIIs!`,
    });
  }

  // 5. Below-ceiling investment opportunities
  const bargains = assets.filter(
    (a) =>
      a.status === "Comprar" &&
      a.ceilingPriceCents != null &&
      a.ceilingPriceCents > 0 &&
      a.currentPriceCents > 0 &&
      a.currentPriceCents <= a.ceilingPriceCents,
  );
  if (bargains.length > 0) {
    const sample = bargains
      .slice(0, 3)
      .map((a) => a.ticker)
      .join(", ");
    speeches.push({
      mood: "investor",
      badge: "Oportunidades B3",
      title: `${bargains.length} ativo(s) abaixo do Preço Teto`,
      message: `Ativos em 'Comprar' com margem de segurança agora: ${sample}. Abra Carteira & Metas e use o Simulador de Aporte!`,
    });
  }

  // 6. Goals celebration / progress
  const completedGoal = goals.find((g) => g.currentCents >= g.targetCents);
  const halfwayGoal = goals.find(
    (g) => g.currentCents < g.targetCents && g.currentCents / g.targetCents >= 0.5,
  );
  if (completedGoal) {
    speeches.push({
      mood: "happy",
      badge: "Meta Batida!",
      title: `Você conquistou "${completedGoal.name}"!`,
      message: `Parabéns! 100% da meta concluída (${formatCents(completedGoal.targetCents, privacyMode)}). Que tal criar a próxima caixinha?`,
    });
  } else if (halfwayGoal) {
    const pct = Math.round((halfwayGoal.currentCents / halfwayGoal.targetCents) * 100);
    speeches.push({
      mood: "happy",
      badge: "Quase lá!",
      title: `"${halfwayGoal.name}" já está em ${pct}%`,
      message: `Faltam apenas ${formatCents(halfwayGoal.targetCents - halfwayGoal.currentCents, privacyMode)} para completar essa meta. Continua firme!`,
    });
  }

  // 7. Gentle encrypted backup reminder (> 30 days or never backed up with data)
  if (hasBudgetData || totalWealthCents > 0) {
    let daysSinceBackup: number | null = null;
    if (lastBackupAt) {
      const diffMs = Date.now() - new Date(lastBackupAt).getTime();
      if (!Number.isNaN(diffMs)) {
        daysSinceBackup = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      }
    }
    if (daysSinceBackup === null || daysSinceBackup >= 30) {
      speeches.push({
        mood: "worried",
        badge: "Lembrete do Cofre",
        title:
          daysSinceBackup === null
            ? "Faça seu primeiro backup .ilock"
            : `Já faz ${daysSinceBackup} dias desde o último backup`,
        message:
          "Seus dados vivem 100% no seu PC. Passe em Configurações e exporte um backup criptografado (.ilock) para manter tudo a salvo!",
      });
    }
  }

  // 8. Rich curated evergreen tips (financial education, investing & InvestLocker mastery)
  const evergreenTips: MascotSpeech[] = [
    {
      mood: "investor",
      badge: "Regra de Ouro",
      title: "Pague-se primeiro",
      message:
        "Assim que o salário cair, separe primeiro o valor do seu aporte antes de gastar o restante — esperar sobrar no fim do mês quase nunca funciona.",
    },
    {
      mood: "calm",
      badge: "Juros Compostos",
      title: "Constância vence timing perfeito",
      message:
        "Aportar todo mês em bons ativos abaixo do Preço Teto costuma superar tentar adivinhar o fundo exato da bolsa.",
    },
    {
      mood: "worried",
      badge: "Cuidado com Parcelas",
      title: "Parcelas pequenas somam rápido",
      message:
        "Antes de parcelar uma compra em 10x, confira sua Projeção Mensal para ver quanto da sua renda futura já está comprometida.",
    },
    {
      mood: "investor",
      badge: "Preço Teto",
      title: "Margem de segurança protege seu bolso",
      message:
        "Mesmo uma empresa excelente pode ser um mau negócio se comprada cara demais. Use a opção 'Respeitar Preço Teto' no Simulador de Aporte!",
    },
    {
      mood: "calm",
      badge: "Regra 50 / 30 / 20",
      title: "Um norte simples para o orçamento",
      message:
        "Tente manter ~50% da renda em essenciais (moradia, alimentação, transporte), ~30% em estilo de vida e pelo menos ~20% para metas e investimentos.",
    },
    {
      mood: "happy",
      badge: "Atalho Ninja",
      title: "Lançamento em 3 segundos com Ctrl+K",
      message:
        "Aperte Ctrl+K de qualquer tela e digite algo como 'gasto 29,90 lanche' ou 'receita 500 freela' e aperte Enter!",
    },
    {
      mood: "calm",
      badge: "Revisão de Assinaturas",
      title: "Faxina nas Despesas Fixas",
      message:
        "Dê uma olhada na aba Despesas Fixas a cada 3 meses: cancelar 2 assinaturas esquecidas pode liberar R$ 600+ por ano para sua carteira.",
    },
    {
      mood: "investor",
      badge: "Diversificação",
      title: "Sub-carteiras independentes trazem clareza",
      message:
        "Separar Valorização, Dividendos, FIIs e Renda Fixa evita que um ativo disparando distorça o balanceamento do resto da sua carteira.",
    },
    {
      mood: "calm",
      badge: "Privacidade Total",
      title: "Vai abrir o app perto de alguém?",
      message:
        "Pressione Alt+P a qualquer momento para ativar o Modo Privacidade e ocultar todos os valores em R$ e percentuais instantaneamente.",
    },
    {
      mood: "happy",
      badge: "Reserva de Emergência",
      title: "Tranquilidade vale ouro",
      message:
        "Uma reserva de 6 meses de despesas fixas em liquidez diária (Tesouro Selic / CDB 100% CDI) impede que você precise vender ações na baixa.",
    },
    {
      mood: "calm",
      badge: "Extrato em 1 clique",
      title: "Sem digitar extrato na mão",
      message:
        "Baixe o arquivo .OFX do seu banco (Nubank, Inter, Itaú, BB, BTG) e importe em Configurações — o InvestLocker categoriza e ignora duplicatas sozinho!",
    },
    {
      mood: "investor",
      badge: "Reinvestir Proventos",
      title: "Bola de neve de dividendos",
      message:
        "Quando receber dividendos ou aluguéis de FIIs, some esse valor no Simulador de Aporte junto com seu aporte mensal para acelerar os juros compostos.",
    },
  ];

  // Append evergreen tips ensuring variety
  for (const tip of evergreenTips) {
    speeches.push(tip);
  }

  return { primaryMood, speeches };
}
