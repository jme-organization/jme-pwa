// src/utils/planos.js — formulario e tabela de planos (logica pura, sem React).
//
// Contrato do backend: jme-back `services/efi/planos.js` (fatia A4). O plano
// tem comercial (nome, tipo, valor, ativo), rede (download/upload em Mbps), os
// POPs onde e vendido (vazio = todos) e a politica de bloqueio — que e SO DADO:
// fica guardada e passa a valer com o RADIUS proprio (fase M/K). Preco novo vale
// so para contrato novo; o contrato existente muda caso a caso ou pelo reajuste
// em lote. O PUT leva a `versao` lida (409 = alguem mudou) e so o que mudou:
// sem `tipo` o backend mantem o tipo (radio continua radio).
import { reaisParaCentavos, centavosParaCampo, fmtCentavos, SEM_DADO } from './efi';

export const TIPOS_PLANO = [
  { id: 'fibra', rotulo: 'Fibra' },
  { id: 'cabo', rotulo: 'Cabo' },
  { id: 'radio', rotulo: 'Rádio' },
];
const ROTULO_TIPO = Object.fromEntries(TIPOS_PLANO.map((t) => [t.id, t.rotulo]));

export const DIAS_MAX = 120;
export const NOTA_POLITICA = 'Regra guardada — passa a valer com o RADIUS próprio. Hoje quem bloqueia é o SGP, pela política dele.';

const POLITICA_VAZIA = { auto_bloqueio: false, dias_aviso: '', dias_reducao: '', velocidade_reduzida_kbps: '', dias_bloqueio: '' };

export const FORM_PLANO_VAZIO = {
  nome: '', tipo: 'fibra', download: '', upload: '', valor: '', ativo: true, pops: [], politica: { ...POLITICA_VAZIA },
};

const txtInt = (v) => (Number.isInteger(v) ? String(v) : '');

function formPolitica(p) {
  if (!p || typeof p !== 'object') return { ...POLITICA_VAZIA };
  return {
    auto_bloqueio: p.auto_bloqueio === true,
    dias_aviso: txtInt(p.dias_aviso),
    dias_reducao: txtInt(p.dias_reducao),
    velocidade_reduzida_kbps: txtInt(p.velocidade_reduzida_kbps),
    dias_bloqueio: txtInt(p.dias_bloqueio),
  };
}

/** Download do plano: o campo novo, senao o `velocidade_mb` antigo (sao o mesmo numero). */
const downloadDe = (p) => (Number.isInteger(p?.download_mbps) ? p.download_mbps : (Number.isInteger(p?.velocidade_mb) ? p.velocidade_mb : null));

export function formDoPlano(plano) {
  if (!plano) return { ...FORM_PLANO_VAZIO, pops: [], politica: { ...POLITICA_VAZIA } };
  return {
    nome: plano.nome || '',
    // Tipo desconhecido no edit fica vazio: o PUT nao manda `tipo` e o backend mantem o que esta la.
    tipo: ROTULO_TIPO[plano.tipo] ? plano.tipo : '',
    download: txtInt(downloadDe(plano)),
    upload: txtInt(plano.upload_mbps),
    valor: centavosParaCampo(plano.valor_centavos),
    ativo: plano.ativo !== false,
    pops: Array.isArray(plano.pops) ? plano.pops.map(String) : [],
    politica: formPolitica(plano.politica_bloqueio),
  };
}

/** Inteiro do campo: vazio = null; invalido = NaN. */
function inteiro(v) {
  const t = String(v ?? '').trim();
  if (!t) return null;
  return /^\d+$/.test(t) ? Number(t) : NaN;
}

function politicaDoForm(f, erros) {
  const p = f || POLITICA_VAZIA;
  const out = { auto_bloqueio: p.auto_bloqueio === true };
  for (const k of ['dias_aviso', 'dias_reducao', 'dias_bloqueio']) {
    const n = inteiro(p[k]);
    if (Number.isNaN(n) || (n !== null && n > DIAS_MAX)) erros[`politica.${k}`] = `Dias de 0 a ${DIAS_MAX} depois do vencimento.`;
    out[k] = Number.isNaN(n) ? null : n;
  }
  const kbps = inteiro(p.velocidade_reduzida_kbps);
  if (Number.isNaN(kbps) || (kbps !== null && kbps < 64)) erros['politica.velocidade_reduzida_kbps'] = 'Velocidade em kbps, 64 ou mais.';
  out.velocidade_reduzida_kbps = Number.isNaN(kbps) ? null : kbps;
  // Ordem do SGP: avisar, depois reduzir, depois bloquear.
  if (out.dias_aviso !== null && out.dias_reducao !== null && out.dias_reducao < out.dias_aviso) erros['politica.dias_reducao'] = 'Reduzir vem depois de avisar.';
  const antesDoBloqueio = out.dias_reducao ?? out.dias_aviso;
  if (out.dias_bloqueio !== null && antesDoBloqueio !== null && out.dias_bloqueio < antesDoBloqueio) erros['politica.dias_bloqueio'] = 'Bloquear vem depois de avisar e de reduzir.';
  if (out.dias_reducao !== null && out.velocidade_reduzida_kbps === null && !erros['politica.velocidade_reduzida_kbps']) erros['politica.velocidade_reduzida_kbps'] = 'Reduzir pede a velocidade reduzida.';
  if (out.auto_bloqueio && out.dias_bloqueio === null && !erros['politica.dias_bloqueio']) erros['politica.dias_bloqueio'] = 'Bloqueio automático pede o dia do bloqueio.';
  const vazia = !out.auto_bloqueio && ['dias_aviso', 'dias_reducao', 'velocidade_reduzida_kbps', 'dias_bloqueio'].every((k) => out[k] === null);
  return vazia ? null : out;
}

const mesmo = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const ordenado = (l) => [...(Array.isArray(l) ? l : [])].map(String).sort();

/**
 * Valida e monta o corpo. Novo plano (sem `original`): corpo inteiro. Edicao:
 * SO o que mudou + `versao` (a trava do backend). O valor segue em centavos.
 * Devolve { erros, corpo } — corpo null com erro; {} sem `versao` nunca sai (nada mudou = corpo null + erro).
 */
export function corpoDoPlano(form, original = null) {
  const erros = {};
  const nome = String(form.nome || '').trim();
  if (!nome) erros.nome = 'Informe o nome do plano.';
  else if (nome.length > 80) erros.nome = 'Até 80 caracteres.';
  const tipoOk = Boolean(ROTULO_TIPO[form.tipo]);
  if (!tipoOk && (!original || form.tipo)) erros.tipo = 'Escolha fibra, cabo ou rádio.';
  const valor = reaisParaCentavos(form.valor);
  if (valor === null) erros.valor = 'Informe o valor em reais, maior que zero.';
  const vel = {};
  for (const [k, campo] of [['download', 'download_mbps'], ['upload', 'upload_mbps']]) {
    const n = inteiro(form[k]);
    if (Number.isNaN(n) || n === 0) erros[k] = 'Velocidade em Mbps, número inteiro.';
    else vel[campo] = n;
  }
  const politica = politicaDoForm(form.politica, erros);
  const pops = ordenado(form.pops);
  if (Object.keys(erros).length) return { erros, corpo: null };

  const completo = {
    nome, valor_centavos: valor, ativo: form.ativo !== false, pops, politica_bloqueio: politica,
    ...(tipoOk ? { tipo: form.tipo } : {}),
  };
  if (vel.download_mbps !== null && vel.download_mbps !== undefined) completo.download_mbps = vel.download_mbps;
  if (vel.upload_mbps !== null && vel.upload_mbps !== undefined) completo.upload_mbps = vel.upload_mbps;
  if (!original) return { erros: {}, corpo: completo };

  const antes = formDoPlano(original);
  const corpo = {};
  if (nome !== String(original.nome || '').trim()) corpo.nome = nome;
  if (tipoOk && form.tipo !== antes.tipo) corpo.tipo = form.tipo;
  if (valor !== original.valor_centavos) corpo.valor_centavos = valor;
  if ((form.ativo !== false) !== (original.ativo !== false)) corpo.ativo = form.ativo !== false;
  if (!mesmo(pops, ordenado(original.pops))) corpo.pops = pops;
  if (!mesmo(politica, politicaDoForm(antes.politica, {}))) corpo.politica_bloqueio = politica;
  // Apagar a velocidade (campo vazio) manda null; o backend aceita.
  if (String(form.download ?? '').trim() !== antes.download) corpo.download_mbps = vel.download_mbps ?? null;
  if (String(form.upload ?? '').trim() !== antes.upload) corpo.upload_mbps = vel.upload_mbps ?? null;
  if (!Object.keys(corpo).length) return { erros: { geral: 'Nada mudou: os valores já são estes.' }, corpo: null };
  return { erros: {}, corpo: { ...corpo, versao: Number.isInteger(original.versao) ? original.versao : 0 } };
}

/** Velocidade "300 ↓ / 150 ↑ Mbps", so o download, ou "—". */
export function rotuloVelocidade(p) {
  const d = downloadDe(p);
  const u = Number.isInteger(p?.upload_mbps) ? p.upload_mbps : null;
  if (d === null && u === null) return SEM_DADO;
  if (u === null) return `${d} Mbps`;
  return `${d ?? SEM_DADO} ↓ / ${u} ↑ Mbps`;
}

/** POPs do plano em texto, pelo nome do /api/gestao/pops. Vazio = todos. */
export function rotuloPops(ids, pops = []) {
  const lista = Array.isArray(ids) ? ids.map(String) : [];
  if (!lista.length) return 'Todos';
  const nome = new Map((Array.isArray(pops) ? pops : []).map((p) => [String(p.id), p.nome || String(p.id)]));
  return lista.map((id) => nome.get(id) || id).join(', ');
}

export function linhaDoPlano(plano, pops = []) {
  return {
    id: plano.id,
    nome: plano.nome || SEM_DADO,
    tipo: ROTULO_TIPO[plano.tipo] || SEM_DADO,
    velocidade: rotuloVelocidade(plano),
    pops: rotuloPops(plano.pops, pops),
    valor: fmtCentavos(plano.valor_centavos),
    contratos: Number.isInteger(plano.contratos_no_plano) ? plano.contratos_no_plano : null,
    ativo: plano.ativo !== false,
    politica: Boolean(plano.politica_bloqueio),
  };
}

// Ativos primeiro, depois por nome.
export function ordenarPlanos(planos) {
  return [...(Array.isArray(planos) ? planos : [])].sort((a, b) => {
    const aa = a.ativo !== false;
    const bb = b.ativo !== false;
    if (aa !== bb) return aa ? -1 : 1;
    return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
  });
}

const AVISO_PLANO = {
  velocidade_sem_efeito: 'Velocidade nova não muda conexão nenhuma agora (o RADIUS próprio vem depois): mude a velocidade do plano também no SGP.',
  politica_so_dado: 'A política de bloqueio ficou guardada; quem bloqueia hoje é o SGP, pela política dele.',
};

/**
 * Resposta do PUT -> o que a tela diz depois de salvar:
 *   { precoMudou: {de, para} | null, contratos: n | null, avisos: [texto], reajuste: url | null }
 * `reajuste` aponta a tela de reajuste em lote ja filtrada pelo plano.
 */
export function resultadoDoPlano(r) {
  if (!r || typeof r !== 'object') return null;
  const contratos = Number.isInteger(r.contratos_no_plano) ? r.contratos_no_plano : null;
  const preco = r.preco_mudou && typeof r.preco_mudou === 'object' ? { de: r.preco_mudou.de ?? null, para: r.preco_mudou.para ?? null } : null;
  const avisos = (Array.isArray(r.avisos) ? r.avisos : [])
    .map((a) => String(a).split(':')[0].trim())
    .filter((c) => AVISO_PLANO[c])
    .map((c) => AVISO_PLANO[c]);
  return {
    precoMudou: preco,
    contratos,
    avisos,
    reajuste: preco && r.id && contratos ? `/painel/reajuste?plano=${encodeURIComponent(r.id)}&regra=preco_do_plano` : null,
  };
}

/** Frase do preco mudado: "N contratos neste plano continuam no preço antigo". */
export function frasePrecoMudou(n) {
  if (!Number.isInteger(n)) return 'Os contratos deste plano continuam no preço antigo.';
  if (n === 0) return 'Nenhum contrato do nosso cadastro usa este plano: o preço novo vale para os próximos.';
  return `${n} ${n === 1 ? 'contrato neste plano continua' : 'contratos neste plano continuam'} no preço antigo.`;
}
