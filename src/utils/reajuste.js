// src/utils/reajuste.js — logica pura da tela "Reajuste em lote" (fatia A4).
//
// Contrato do backend: jme-back `services/cadastro/reajuste.js` + `routes/cadastro.js`.
//   POST /api/cadastro/reajustes/simular  { filtros: { plano_id?, pop_id?, status[], cobrados? }, regra }
//        -> { itens: [{ contrato_id, versao, valor_antes, valor_depois, efetivo_antes, efetivo_depois, cobrado, carne_ativo, ... }],
//             pulados: [{ contrato_id, motivo }], totais, limite_atingido }
//   POST /api/cadastro/reajustes/aplicar  { chave, motivo, regra, itens: [{ contrato_id, versao, valor_depois }] } (ate 300)
//        -> 202 { lote_id, estado: 'em_andamento' } | 200 relatorio (mesma chave, ja concluido)
//   GET  /api/cadastro/reajustes/:id -> { reajuste: { estado, progresso, parado, relatorio, erro } }
//   POST /api/cadastro/reajustes/:id/retomar (lote parado: o servidor caiu no meio)
// So dono/administrador (acesso total). Nunca automatico: so os contratos MARCADOS
// vao no aplicar, e nenhum nasce marcado.
import { reaisParaCentavos, fmtCentavos } from './efi';

export const MAX_ITENS = 300;
export const PASSO_LOTE_MS = 3000;

export const STATUS_LOTE = [
  { valor: 'novo', rotulo: 'Novo' },
  { valor: 'ativo', rotulo: 'Ativo' },
  { valor: 'reduzido', rotulo: 'Reduzido' },
  { valor: 'suspenso', rotulo: 'Suspenso' },
  { valor: 'inativo', rotulo: 'Inativo' },
  { valor: 'inviavel', rotulo: 'Inviável' },
];
export const STATUS_PADRAO = ['novo', 'ativo', 'reduzido', 'suspenso'];

export const COBRADOS = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'sim', rotulo: 'Só cobrados' },
  { valor: 'nao', rotulo: 'Só não cobrados' },
];

export const REGRAS = [
  { valor: 'preco_do_plano', rotulo: 'Preço do plano' },
  { valor: 'percentual', rotulo: 'Percentual' },
  { valor: 'novo_valor', rotulo: 'Valor fixo' },
];

const REGRA_OK = new Set(REGRAS.map((r) => r.valor));
const limpo = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** Formulario inicial, a partir da URL (`?plano=&pop=&regra=`, vindo da tela de planos). */
export function formReajuste(params = {}) {
  return {
    plano: limpo(params.plano),
    pop: limpo(params.pop),
    status: [...STATUS_PADRAO],
    cobrados: 'todos',
    regra: REGRA_OK.has(params.regra) ? params.regra : 'preco_do_plano',
    percentual: '',
    valor: '',
  };
}

/** "10" | "-5,5" | "+2.25" -> numero com ate 2 casas; invalido -> NaN. */
export function lerPercentual(t) {
  const s = limpo(t).replace('%', '').replace(',', '.').replace(/^\+/, '');
  if (!/^-?\d{1,3}(\.\d{1,2})?$/.test(s)) return NaN;
  return Number(s);
}

/** { erros, corpo } do simular. Plano e/ou POP obrigatorio (nunca a base inteira). */
export function corpoSimular(form) {
  const erros = {};
  const filtros = {};
  if (form.plano) filtros.plano_id = form.plano;
  if (form.pop) filtros.pop_id = form.pop;
  if (!form.plano && !form.pop) erros.filtros = 'Escolha o plano, o POP ou os dois.';
  if (!Array.isArray(form.status) || !form.status.length) erros.status = 'Marque ao menos um status.';
  else filtros.status = [...form.status];
  if (form.cobrados === 'sim') filtros.cobrados = true;
  if (form.cobrados === 'nao') filtros.cobrados = false;
  let regra = { tipo: form.regra };
  if (form.regra === 'percentual') {
    const p = lerPercentual(form.percentual);
    if (Number.isNaN(p) || p === 0 || p < -50 || p > 100) erros.percentual = 'De -50 a 100 (até 2 casas), diferente de zero.';
    else regra = { tipo: 'percentual', percentual: p };
  } else if (form.regra === 'novo_valor') {
    const v = reaisParaCentavos(form.valor);
    if (v === null) erros.valor = 'Valor em reais, maior que zero.';
    else regra = { tipo: 'novo_valor', valor_centavos: v };
  } else if (!REGRA_OK.has(form.regra)) erros.regra = 'Escolha a regra.';
  if (Object.keys(erros).length) return { erros, corpo: null };
  return { erros: {}, corpo: { filtros, regra } };
}

/** Frase da regra para a confirmacao e o relatorio. */
export function textoRegra(regra) {
  if (!regra) return '';
  if (regra.tipo === 'percentual') return `${regra.percentual > 0 ? '+' : ''}${String(regra.percentual).replace('.', ',')}% sobre o valor de tabela`;
  if (regra.tipo === 'novo_valor') return `valor de tabela novo: ${fmtCentavos(regra.valor_centavos)}`;
  return 'preço de hoje do plano de cada contrato';
}

const MOTIVO = {
  registro_do_sgp: 'Registro no SGP (POP do sócio): muda lá.',
  contrato_cancelado: 'Contrato cancelado.',
  valor_diferenciado: 'Tem valor diferenciado (preço negociado): muda na ficha, caso a caso.',
  sem_plano: 'Sem plano (ou o plano não existe mais).',
  plano_sem_valor: 'O plano está sem valor.',
  sem_valor: 'Sem valor de tabela para aplicar o percentual.',
  valor_invalido: 'O valor calculado ficou inválido.',
  sem_mudanca: 'Já está neste valor.',
  nao_encontrado: 'Contrato não encontrado.',
  valor_mudou: 'O valor calculado mudou desde a prévia (o contrato ou o plano mudou): simule de novo.',
  versao: 'Alguém mudou o contrato depois da prévia: simule de novo.',
};

/** Motivo de pulado (simular) ou recusado (relatorio), em frase. */
export function textoMotivo(codigo, mensagem = null) {
  return MOTIVO[codigo] || mensagem || `Não aplicado (${codigo || 'erro'}).`;
}

/** Soma das linhas marcadas: { n, tabelaAntes, tabelaDepois, efetivoAntes, efetivoDepois, diferenca, comCarne }. */
export function totaisSelecao(itens = [], marcados = new Set()) {
  const sel = (Array.isArray(itens) ? itens : []).filter((i) => marcados.has(String(i.contrato_id)));
  const soma = (k) => sel.reduce((s, i) => s + (Number.isInteger(i[k]) ? i[k] : 0), 0);
  return {
    n: sel.length,
    efetivoAntes: soma('efetivo_antes'),
    efetivoDepois: soma('efetivo_depois'),
    diferenca: soma('efetivo_depois') - soma('efetivo_antes'),
    comCarne: sel.filter((i) => i.carne_ativo).length,
  };
}

/** { erros, corpo } do aplicar: so os marcados, com a versao e o valor que a pessoa viu. */
export function corpoAplicar({ chave, motivo, regra, itens = [], marcados = new Set() }) {
  const erros = {};
  const m = limpo(motivo);
  if (m.length < 3 || m.length > 200) erros.motivo = 'Diga o motivo (3 a 200 letras): fica no histórico de cada contrato.';
  const sel = (Array.isArray(itens) ? itens : []).filter((i) => marcados.has(String(i.contrato_id)));
  if (!sel.length) erros.itens = 'Marque os contratos que vão mudar.';
  else if (sel.length > MAX_ITENS) erros.itens = `No máximo ${MAX_ITENS} contratos por vez: desmarque ${sel.length - MAX_ITENS}.`;
  if (Object.keys(erros).length) return { erros, corpo: null };
  return {
    erros: {},
    corpo: {
      chave, motivo: m, regra,
      itens: sel.map((i) => ({ contrato_id: String(i.contrato_id), versao: Number(i.versao) || 0, valor_depois: i.valor_depois })),
    },
  };
}

/** Chave de idempotencia do lote: uma por previa (retry de rede manda a mesma). */
export function novaChaveLote(gerar = () => globalThis.crypto?.randomUUID?.()) {
  const uuid = gerar();
  if (uuid) return `rj-${uuid}`;
  return `rj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Erro do simular/aplicar/retomar em frase (e o que fazer). */
export function erroReajuste(err) {
  const c = err?.corpo && typeof err.corpo === 'object' ? err.corpo : {};
  const s = err?.status;
  if (!s) return { tipo: 'rede', texto: 'Sem resposta do servidor. Tocar de novo manda o mesmo pedido: nada sai em dobro.' };
  if (c.codigo === 'lote_requer_acesso_total' || s === 403) return { tipo: 'acesso', texto: 'O reajuste em lote é só para dono ou administrador.' };
  if (s === 503) return { tipo: 'desligado', texto: 'O cadastro próprio está desligado no servidor.' };
  if (s === 409 && c.codigo === 'chave_reusada') return { tipo: 'chave', texto: 'Este pedido já tinha chegado com outra seleção. Gerei um pedido novo: confira e toque em Aplicar de novo.' };
  if (s === 409 && c.codigo === 'lote_sem_itens') return { tipo: 'erro', texto: 'Este lote não guardou os contratos: simule e aplique de novo.' };
  if (s === 400 && Array.isArray(c.erros) && c.erros.length) return { tipo: 'campos', texto: c.erros.map((e) => e?.mensagem).filter(Boolean).join(' · ') || 'Dados inválidos.' };
  if (s === 404) return { tipo: 'erro', texto: 'O servidor não achou este reajuste.' };
  return { tipo: 'erro', texto: c.erro || err?.message || 'Não consegui falar com o servidor.' };
}

/** Lote lido do GET: { estado, progresso, parado, relatorio, erro, final }. */
export function lerLote(r) {
  const x = r?.reajuste && typeof r.reajuste === 'object' ? r.reajuste : (r && typeof r === 'object' && r.estado ? r : null);
  if (!x) return null;
  const estado = x.estado || (x.aplicados ? 'concluido' : 'em_andamento');
  const relatorio = x.relatorio && typeof x.relatorio === 'object' ? x.relatorio : (estado === 'concluido' && Array.isArray(x.aplicados) ? x : null);
  const p = x.progresso && typeof x.progresso === 'object' ? x.progresso : null;
  return {
    id: x.id || x.lote_id || null,
    estado,
    parado: x.parado === true,
    progresso: p ? { feitos: Number(p.feitos) || 0, total: Number(p.total) || 0, aplicados: Number(p.aplicados) || 0, recusados: Number(p.recusados) || 0 } : null,
    relatorio,
    erro: x.erro || null,
    final: estado === 'concluido' || estado === 'erro',
  };
}

/** Largura (0..100) da barra de andamento. */
export function pctLote(p) {
  if (!p || !p.total) return 0;
  return Math.max(0, Math.min(100, Math.round((p.feitos / p.total) * 100)));
}
