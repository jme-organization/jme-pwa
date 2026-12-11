// src/utils/acaoIa.js — cartao de confirmacao das acoes da IA (jme-pwa#14).
// Funcoes puras: tempo restante e frase de cada recusa do servidor.
import { lerRecusa } from './acesso';

/** Timeout de confirmar/cancelar: a baixa de cliente Efi espera a Efi. */
export const TIMEOUT_ACAO_MS = 45000;

/** Segundos que faltam para `expira_em` (ISO). Nunca negativo; data invalida = 0. */
export function segundosRestantes(expiraEm, agora = Date.now()) {
  const fim = Date.parse(expiraEm);
  if (!Number.isFinite(fim)) return 0;
  return Math.max(0, Math.ceil((fim - agora) / 1000));
}

/** 125 -> "2:05". */
export function fmtRestante(s) {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

const FRASES_409 = {
  expirada: 'Esta ação expirou. Peça de novo ao assistente.',
  acao_alterada: 'A ação mudou depois de proposta, então não foi executada. Peça de novo ao assistente.',
  ja_executada: 'Esta ação já foi executada.',
  ja_confirmada: 'Esta ação já foi confirmada.',
  ja_cancelada: 'Esta ação já foi cancelada.',
  ja_falhou: 'Esta ação já tentou executar e falhou. Peça de novo ao assistente.',
};

/**
 * Erro de confirmar/cancelar -> { texto, final }.
 * `final` = o cartao nao tenta de novo (o servidor ja decidiu). Sem final
 * (429, rede, timeout) o cartao continua aberto: o servidor trava repeticao
 * com 409 ja_<estado>, entao tentar de novo e seguro.
 */
export function erroDaAcao(e) {
  const corpo = e?.corpo || {};
  const codigo = corpo.codigo;
  const status = e?.status;
  if (status === 409) {
    return { texto: FRASES_409[codigo] || corpo.erro || 'Esta ação não está mais disponível.', final: true };
  }
  if (status === 403) {
    const r = lerRecusa(corpo);
    if (r) return { texto: [r.frase, r.limite].filter(Boolean).join(' '), final: true };
    if (codigo === 'outra_pessoa') return { texto: 'Esta ação foi pedida por outra pessoa.', final: true };
    return { texto: corpo.erro || 'Seu acesso não permite esta ação.', final: true };
  }
  if (status === 429) {
    return { texto: corpo.erro || 'Muitas ações em pouco tempo. Espere um pouco e tente de novo.', final: false };
  }
  if (status === 503 && codigo === 'ia_acoes_desligada') {
    return { texto: 'As ações da IA estão desligadas no servidor.', final: true };
  }
  if (status === 404) return { texto: 'O servidor não encontrou esta ação.', final: true };
  if (status === 502) return { texto: corpo.erro || 'A execução falhou. Confira o cliente antes de tentar de novo.', final: true };
  if (status >= 400) return { texto: corpo.erro || e?.message || 'Não foi possível concluir a ação.', final: true };
  return { texto: e?.message || 'Sem resposta do servidor. Confira antes de repetir.', final: false };
}
