// src/utils/valoresContrato.js — o DINHEIRO do contrato no bloco "Plano e cobranca" (fatia A4).
//
// Contrato do backend: jme-back `services/cadastro/valores.js` + o bloco de
// dinheiro de `services/cadastro/edicao.js` (PATCH/simular `/contratos/:id/financeiro`).
//   valor de tabela      `valor_centavos` (reajuste caso a caso)
//   valor diferenciado   `valor_diferenciado_centavos` (null = vale o de tabela)
//   ajustes              desconto/acrescimo fixo (sem fim) ou temporario (com fim), por competencia AAAA-MM
//   isencao              { percentual 1..100, motivo, inicio?, fim } ou null (encerrar)
//   excecoes             nao_suspende_auto / nao_cancela_auto (so dado: o SGP suspende hoje)
// Mudou valor (tabela ou diferenciado) = `motivo` obrigatorio. Plano e valor no
// mesmo pedido = recusado (o plano novo traz o preco dele; preco especial e outro passo).
// Sem retroativo: inicio vazio = competencia atual (ajuste) ou proximo mes em aberto (isencao).
import { reaisParaCentavos, centavosParaCampo, fmtCentavos, fmtCompetencia, SEM_DADO } from './efi';

export const PERM_VER_DINHEIRO = 'financeiro.ver';
export const MAX_AJUSTES_POR_PEDIDO = 5;
export const ISENCAO_MAX_MESES = 24;
export const NOTA_EXCECOES = 'Regra guardada para o bloqueio automático nosso. Hoje quem suspende e cancela sozinho é o SGP: a mudança vira tarefa em "Aplicar no SGP".';

export const TIPOS_AJUSTE = [
  { valor: 'desconto', rotulo: 'Desconto' },
  { valor: 'acrescimo', rotulo: 'Acréscimo' },
];
export const DURACOES_AJUSTE = [
  { valor: 'fixo', rotulo: 'Fixo (sem fim)' },
  { valor: 'temporario', rotulo: 'Temporário' },
];
export const ACOES_ISENCAO = [
  { valor: 'manter', rotulo: 'Deixar como está' },
  { valor: 'dar', rotulo: 'Dar isenção' },
  { valor: 'encerrar', rotulo: 'Encerrar isenção' },
];

const COMP = /^\d{4}-(0[1-9]|1[0-2])$/;
const limpo = (v) => (v === null || v === undefined ? '' : String(v).trim());
const lista = (v) => (Array.isArray(v) ? v : []);

/** 'AAAA-MM' + n meses. */
export function somarMeses(comp, n) {
  const [a, m] = String(comp).split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export const ajusteNovo = () => ({ tipo: 'desconto', valor: '', duracao: 'fixo', inicio: '', fim: '', motivo: '' });

export function formDinheiro(k = {}) {
  return {
    valor: centavosParaCampo(k?.valor_centavos),
    diferenciado: centavosParaCampo(k?.valor_diferenciado_centavos),
    motivo: '',
    ajustesRemover: [],
    ajustesNovos: [],
    isencaoAcao: 'manter',
    isencao: { percentual: '100', motivo: '', inicio: '', fim: '' },
    nao_suspende_auto: k?.nao_suspende_auto === true,
    nao_cancela_auto: k?.nao_cancela_auto === true,
  };
}

/** O valor (tabela/diferenciado) do formulario mudou? Pede `motivo`. */
function mudancasDeValor(form, original) {
  const saida = {};
  const t = limpo(form.valor);
  if (t !== '' && t !== centavosParaCampo(original?.valor_centavos)) {
    const c = reaisParaCentavos(t);
    saida.valor_centavos = c === null ? NaN : c;
  }
  const d = limpo(form.diferenciado);
  if (d !== centavosParaCampo(original?.valor_diferenciado_centavos)) {
    if (d === '') saida.valor_diferenciado_centavos = null;
    else { const c = reaisParaCentavos(d); saida.valor_diferenciado_centavos = c === null ? NaN : c; }
  }
  return saida;
}

/** Corpo do dinheiro (so o que mudou), no formato do backend. Invalido nao entra (o validar diz). */
export function corpoDinheiro(form, original = {}) {
  if (!form) return {};
  const corpo = {};
  for (const [k, v] of Object.entries(mudancasDeValor(form, original))) if (!Number.isNaN(v)) corpo[k] = v;
  if ('valor_centavos' in corpo || 'valor_diferenciado_centavos' in corpo) corpo.motivo = limpo(form.motivo);
  if (lista(form.ajustesRemover).length) corpo.ajustes_remover = [...form.ajustesRemover];
  if (lista(form.ajustesNovos).length) {
    corpo.ajustes_adicionar = form.ajustesNovos.map((a) => ({
      tipo: a.tipo,
      valor_centavos: reaisParaCentavos(a.valor),
      inicio: limpo(a.inicio) || null,
      fim: a.duracao === 'temporario' ? (limpo(a.fim) || null) : null,
      motivo: limpo(a.motivo),
    }));
  }
  if (form.isencaoAcao === 'encerrar') corpo.isencao = null;
  if (form.isencaoAcao === 'dar') {
    const i = form.isencao || {};
    corpo.isencao = {
      percentual: Number(limpo(i.percentual)),
      motivo: limpo(i.motivo),
      ...(limpo(i.inicio) ? { inicio: limpo(i.inicio) } : {}),
      fim: limpo(i.fim) || null,
    };
  }
  for (const k of ['nao_suspende_auto', 'nao_cancela_auto']) {
    if (Boolean(form[k]) !== (original?.[k] === true)) corpo[k] = Boolean(form[k]);
  }
  return corpo;
}

const motivoRuim = (t) => limpo(t).length < 3 || limpo(t).length > 200;

/**
 * Erros do dinheiro { campo: frase }, com o MESMO nome de campo do backend (o
 * 400 dele cai no mesmo lugar). `planoMudou`: plano e valor juntos nao vao.
 */
export function validarDinheiro(form, original = {}, { planoMudou = false } = {}) {
  const erros = {};
  if (!form) return erros;
  const v = mudancasDeValor(form, original);
  if (Number.isNaN(v.valor_centavos)) erros.valor_centavos = 'Valor em reais, maior que zero.';
  if (Number.isNaN(v.valor_diferenciado_centavos)) erros.valor_diferenciado_centavos = 'Valor em reais, maior que zero (vazio = vale o de tabela).';
  const mudaValor = 'valor_centavos' in v || 'valor_diferenciado_centavos' in v;
  if (mudaValor && motivoRuim(form.motivo)) erros.motivo = 'Diga o motivo (3 a 200 letras): é dinheiro.';
  if (mudaValor && planoMudou) erros.plano_id = 'Troque o plano e o valor em pedidos separados: o plano novo já traz o preço dele.';
  lista(form.ajustesNovos).forEach((a, i) => {
    const p = `ajustes_adicionar.${i}`;
    if (reaisParaCentavos(a.valor) === null) erros[`${p}.valor_centavos`] = 'Valor em reais, maior que zero.';
    if (limpo(a.inicio) && !COMP.test(limpo(a.inicio))) erros[`${p}.inicio`] = 'Mês e ano (AAAA-MM).';
    if (a.duracao === 'temporario') {
      if (!COMP.test(limpo(a.fim))) erros[`${p}.fim`] = 'Temporário pede o último mês.';
      else if (limpo(a.inicio) && limpo(a.fim) < limpo(a.inicio)) erros[`${p}.fim`] = 'O fim vem depois do início.';
    }
    if (motivoRuim(a.motivo)) erros[`${p}.motivo`] = 'Diga o motivo (3 a 200 letras).';
  });
  if (lista(form.ajustesNovos).length > MAX_AJUSTES_POR_PEDIDO) erros.ajustes_adicionar = `No máximo ${MAX_AJUSTES_POR_PEDIDO} por vez.`;
  if (form.isencaoAcao === 'dar') {
    const i = form.isencao || {};
    const pct = Number(limpo(i.percentual));
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) erros['isencao.percentual'] = 'Percentual inteiro de 1 a 100 (100 = isenção total).';
    if (motivoRuim(i.motivo)) erros['isencao.motivo'] = 'Diga o motivo (3 a 200 letras).';
    if (limpo(i.inicio) && !COMP.test(limpo(i.inicio))) erros['isencao.inicio'] = 'Mês e ano (AAAA-MM).';
    if (!COMP.test(limpo(i.fim))) erros['isencao.fim'] = 'Isenção sempre tem fim: o último mês isento.';
    else if (limpo(i.inicio) && COMP.test(limpo(i.inicio))) {
      if (limpo(i.fim) < limpo(i.inicio)) erros['isencao.fim'] = 'O fim vem depois do início.';
      else if (somarMeses(limpo(i.inicio), ISENCAO_MAX_MESES - 1) < limpo(i.fim)) erros['isencao.fim'] = `No máximo ${ISENCAO_MAX_MESES} meses.`;
    }
  }
  return erros;
}

// ── leitura ──

const rotuloTipo = (t) => (t === 'acrescimo' ? 'Acréscimo' : 'Desconto');

/** "Desconto R$ 10,00 · fixo desde 12/2026" | "... · de 12/2026 até 02/2027". */
export function textoAjuste(a) {
  if (!a || typeof a !== 'object') return SEM_DADO;
  const quando = a.fim
    ? `de ${fmtCompetencia(a.inicio)} até ${fmtCompetencia(a.fim)}`
    : `fixo desde ${fmtCompetencia(a.inicio)}`;
  return `${rotuloTipo(a.tipo)} ${fmtCentavos(a.valor_centavos)} · ${quando}`;
}

/** "100% (isenção total) de 12/2026 até 03/2027" | "Nenhuma". */
export function textoIsencao(i) {
  if (!i || typeof i !== 'object') return 'Nenhuma';
  const pct = i.percentual === 100 ? '100% (isenção total)' : `${i.percentual}%`;
  return `${pct} de ${fmtCompetencia(i.inicio)} até ${fmtCompetencia(i.fim)}`;
}

export function textoExcecoes(k = {}) {
  const l = [k?.nao_suspende_auto === true ? 'Não suspende automático' : null, k?.nao_cancela_auto === true ? 'Não cancela automático' : null].filter(Boolean);
  return l.length ? l.join(' · ') : 'Nenhuma';
}

/** Ajustes ainda valendo (ou futuros) do contrato. */
export const ajustesDoContrato = (k) => lista(k?.ajustes).filter((a) => a && a.id);

/**
 * Linhas de leitura do dinheiro (sem `financeiro.ver`: so as excecoes — o backend
 * ja manda o contrato sem valor, e a tela tambem nao desenha a linha).
 * `din` marca valor em dinheiro (verde, DESIGN.md).
 */
export function linhasDinheiro(k = {}, { verDinheiro = true } = {}) {
  const linhas = [];
  if (verDinheiro) {
    const v = k?.valores && typeof k.valores === 'object' ? k.valores : null;
    if (v && Number.isInteger(v.efetivo_centavos)) {
      linhas.push({ chave: 'valor_mes', campo: 'valor', rotulo: `Valor do mês${v.competencia ? ` (${fmtCompetencia(v.competencia)})` : ''}`, valor: fmtCentavos(v.efetivo_centavos), din: true, soLeitura: true });
    }
    linhas.push({ chave: 'valor_tabela', campo: 'valor', rotulo: 'Valor de tabela', valor: fmtCentavos(k?.valor_centavos), din: Number.isInteger(k?.valor_centavos) });
    linhas.push({
      chave: 'valor_diferenciado', campo: 'diferenciado', rotulo: 'Valor diferenciado',
      valor: Number.isInteger(k?.valor_diferenciado_centavos) ? fmtCentavos(k.valor_diferenciado_centavos) : 'Não tem (vale o de tabela)',
      din: Number.isInteger(k?.valor_diferenciado_centavos),
    });
    const aj = ajustesDoContrato(k);
    linhas.push({ chave: 'ajustes', campo: 'ajustesRemover', rotulo: 'Descontos e acréscimos', valor: aj.length ? aj.map(textoAjuste).join('; ') : 'Nenhum' });
    linhas.push({ chave: 'isencao', campo: 'isencaoAcao', rotulo: 'Isenção', valor: textoIsencao(k?.isencao) });
  }
  linhas.push({ chave: 'excecoes', campo: 'nao_suspende_auto', rotulo: 'Exceções', valor: textoExcecoes(k) });
  return linhas;
}

/** Valor de um campo do `mudaria`/`mudou` do backend, em frase. */
export function valorMudancaDinheiro(campo, v) {
  if (campo === 'valor_diferenciado_centavos') return v === null || v === undefined ? 'sem diferenciado' : fmtCentavos(v);
  if (campo === 'ajustes') return lista(v).length ? lista(v).map(textoAjuste).join('; ') : 'nenhum';
  if (campo === 'isencao') return textoIsencao(v).toLowerCase() === 'nenhuma' ? 'nenhuma' : textoIsencao(v);
  if (campo === 'nao_suspende_auto' || campo === 'nao_cancela_auto') return v === true ? 'marcado' : 'desmarcado';
  return undefined;
}

/**
 * `valores` da resposta (simular/salvar) -> o que a previa mostra:
 *   { competencia, antes, depois, constante, serie: [{ competencia, valor }] }
 * `serie` so quando o valor muda de um mes para outro (temporario/isencao).
 */
export function previaValores(r) {
  const v = r?.valores;
  if (!v || typeof v !== 'object') return null;
  const n = (x) => (Number.isInteger(x?.efetivo_centavos) ? x.efetivo_centavos : null);
  const serie = lista(v.proximos)
    .filter((p) => p && COMP.test(String(p.competencia)))
    .map((p) => ({ competencia: p.competencia, valor: Number.isInteger(p.efetivo_centavos) ? p.efetivo_centavos : null }));
  return {
    competencia: v.competencia || null,
    antes: n(v.antes),
    depois: n(v.depois),
    constante: v.constante !== false,
    serie: v.constante === false ? serie : [],
  };
}

/** Oferta de cancelar so as parcelas dos meses isentos: { clienteId, competencias } ou null. */
export function parcelasIsentas(r) {
  const o = r?.isencao_total?.carne;
  if (!o || o.oferta !== 'cancelar_parcelas_isentas') return null;
  const competencias = lista(o.competencias).filter((c) => COMP.test(String(c)));
  if (!competencias.length) return null;
  const m = /\/api\/efi\/cliente\/([^/]+)\/cancelar-parcelas/.exec(String(o.cancelar?.rota || o.simular?.rota || ''));
  const clienteId = m ? decodeURIComponent(m[1]) : (r?.cobranca?.cliente_id ? String(r.cobranca.cliente_id) : null);
  return clienteId ? { clienteId, competencias } : null;
}

/** Lista de competencias em texto: "12/2026, 01/2027". */
export const textoMeses = (l) => lista(l).map(fmtCompetencia).join(', ');
