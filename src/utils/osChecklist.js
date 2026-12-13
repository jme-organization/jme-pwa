// src/utils/osChecklist.js — checklist da OS (fatia E3): rascunho no aparelho,
// respostas para o servidor e a edicao do cadastro `checklists`.
//
// O tecnico responde no celular; as respostas ficam no localStorage por OS e
// vao no proprio POST /concluir (`checklist`). Assim sinal ruim ou 409
// `checklist_incompleto` nunca perdem o que foi preenchido. Item de foto nao se
// responde: conta pelas fotos enviadas com `item_id` (`os.fotos_por_item`).
// Funcoes puras (tem teste); quem le/grava o aparelho recebe o `armazem`.
import { SEM_DADO, idDoNome } from './atendimento';
import { validarComodato } from './cadastroA5';

export const MOTIVOS_COM_COMODATO = ['instalacao', 'troca_equipamento'];
export const MAX_COMODATO_CONCLUIR = 5;
export const itemComodatoConcluirVazio = () => ({ tipo: 'onu', modelo: '', serial: '', mac: '', observacao: '' });
export const motivoAceitaComodato = (motivo) => MOTIVOS_COM_COMODATO.includes(motivo);
const itemTemDado = (x) => Boolean(x && ['modelo', 'serial', 'mac', 'observacao'].some((k) => String(x[k] || '').trim()));

export const TIPOS_ITEM_CHECKLIST = [
  { valor: 'marcar', rotulo: 'Marcar (feito)' },
  { valor: 'texto', rotulo: 'Texto' },
  { valor: 'numero', rotulo: 'Número' },
  { valor: 'opcao', rotulo: 'Escolha numa lista' },
  { valor: 'foto', rotulo: 'Foto' },
];
export const rotuloTipoItem = (t) => TIPOS_ITEM_CHECKLIST.find((x) => x.valor === t)?.rotulo || String(t || '');

export const MAX_ITENS_CHECKLIST = 30;
export const MAX_OPCOES = 20;
export const TEXTO_ITEM_MAX = 500;
export const JUSTIFICATIVA_MIN = 10;
export const JUSTIFICATIVA_MAX = 300;
export const LIMITE_FOTOS_PADRAO = 10;

// ── rascunho no aparelho ──

const PREFIXO = 'jme_os_checklist:';
const chave = (osId) => `${PREFIXO}${osId}`;
export const rascunhoVazio = () => ({ respostas: {}, recebido: '', parentesco: '', justificativa: '', comodato: [], comodatoDevolvido: false });

const vazio = (r) => !Object.keys(r.respostas).length && !r.recebido.trim() && !r.parentesco.trim() && !r.justificativa.trim()
  && !(Array.isArray(r.comodato) && r.comodato.some(itemTemDado)) && !r.comodatoDevolvido;

/** Rascunho guardado (ou vazio). Nunca lanca: storage cheio/bloqueado = sem rascunho. */
export function lerRascunhoChecklist(osId, armazem = globalThis.localStorage) {
  try {
    const bruto = armazem?.getItem(chave(osId));
    if (!bruto) return rascunhoVazio();
    const d = JSON.parse(bruto);
    const respostas = d?.respostas && typeof d.respostas === 'object' && !Array.isArray(d.respostas) ? d.respostas : {};
    const txt = (v) => (typeof v === 'string' ? v : '');
    const comodato = Array.isArray(d?.comodato)
      ? d.comodato.slice(0, MAX_COMODATO_CONCLUIR).map((x) => ({
        tipo: txt(x?.tipo) || 'onu', modelo: txt(x?.modelo), serial: txt(x?.serial), mac: txt(x?.mac), observacao: txt(x?.observacao),
      }))
      : [];
    return {
      respostas, recebido: txt(d?.recebido), parentesco: txt(d?.parentesco), justificativa: txt(d?.justificativa),
      comodato, comodatoDevolvido: d?.comodatoDevolvido === true,
    };
  } catch {
    return rascunhoVazio();
  }
}

export function gravarRascunhoChecklist(osId, rascunho, armazem = globalThis.localStorage) {
  try {
    const r = { ...rascunhoVazio(), ...(rascunho || {}) };
    // Resposta "vazia" nao ocupa lugar (texto apagado, opcao desfeita).
    const respostas = Object.fromEntries(Object.entries(r.respostas || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));
    const comodato = Array.isArray(r.comodato) ? r.comodato.slice(0, MAX_COMODATO_CONCLUIR).filter(itemTemDado) : [];
    const limpo = { ...r, respostas, comodato, comodatoDevolvido: Boolean(r.comodatoDevolvido) };
    if (vazio(limpo)) armazem?.removeItem(chave(osId));
    else armazem?.setItem(chave(osId), JSON.stringify(limpo));
  } catch { /* modo anonimo / cheio: segue sem rascunho */ }
}

export function apagarRascunhoChecklist(osId, armazem = globalThis.localStorage) {
  try { armazem?.removeItem(chave(osId)); } catch { /* idem */ }
}

// ── respostas ──

/** "-19,5" -> -19.5; vazio -> null; lixo -> NaN. */
export function lerNumero(texto) {
  const t = String(texto ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^[-+]?\d*\.?\d+$/.test(t)) return Number.NaN;
  return Number(t);
}

/**
 * Valor digitado -> valor do servidor. { valor } (pode ser undefined = sem
 * resposta) ou { erro }. marcar = boolean, numero = numero, opcao = id da
 * opcao, texto = ate 500. Foto nunca (vai pela rota de fotos).
 */
export function valorParaEnviar(item, bruto) {
  if (!item || item.tipo === 'foto') return { valor: undefined };
  if (item.tipo === 'marcar') return { valor: typeof bruto === 'boolean' ? bruto : undefined };
  if (item.tipo === 'numero') {
    const n = lerNumero(bruto);
    if (n === null) return { valor: undefined };
    if (!Number.isFinite(n) || Math.abs(n) > 1e6) return { erro: 'Escreva só o número (ex.: -19,5).' };
    return { valor: n };
  }
  if (item.tipo === 'opcao') {
    const v = typeof bruto === 'string' ? bruto : '';
    if (!v) return { valor: undefined };
    if (!(item.opcoes || []).some((o) => o.id === v)) return { valor: undefined };
    return { valor: v };
  }
  const t = typeof bruto === 'string' ? bruto.trim().slice(0, TEXTO_ITEM_MAX) : '';
  return { valor: t || undefined };
}

/** Rascunho -> { checklist: { item_id: valor }, erros: { item_id: frase } }. So itens ativos que se respondem. */
export function respostasParaEnviar(itens, respostas = {}) {
  const checklist = {};
  const erros = {};
  for (const it of Array.isArray(itens) ? itens : []) {
    if (!it || it.ativo === false || it.tipo === 'foto' || !(it.id in (respostas || {}))) continue;
    const r = valorParaEnviar(it, respostas[it.id]);
    if (r.erro) erros[it.id] = r.erro;
    else if (r.valor !== undefined) checklist[it.id] = r.valor;
  }
  return { checklist, erros };
}

/**
 * Obrigatorios ainda sem resposta no aparelho (ou sem foto enviada). So para a
 * marca na tela: quem decide e o servidor (409 `checklist_incompleto`).
 */
export function faltandoLocal(itens, respostas = {}, fotosPorItem = {}) {
  return (Array.isArray(itens) ? itens : []).filter((it) => {
    if (!it?.obrigatorio || it.ativo === false) return false;
    if (it.tipo === 'foto') return !(Number(fotosPorItem?.[it.id] ?? 0) > 0);
    const r = valorParaEnviar(it, respostas?.[it.id]);
    if (r.erro || r.valor === undefined) return true;
    return it.tipo === 'marcar' && r.valor !== true;
  }).map((it) => ({ id: it.id, nome: it.nome, tipo: it.tipo }));
}

/** "Falta: Serial da ONU, Foto da potência." */
export function textoFaltando(faltando) {
  const nomes = (Array.isArray(faltando) ? faltando : []).map((x) => x?.nome || x?.id).filter(Boolean);
  return nomes.length ? `Falta: ${nomes.join(', ')}.` : '';
}

/** "1 resposta do checklist foi ignorada: o item mudou no cadastro." */
export function textoIgnorados(ignorados) {
  const n = Array.isArray(ignorados) ? ignorados.length : 0;
  if (!n) return '';
  return `${n === 1 ? '1 resposta do checklist foi ignorada' : `${n} respostas do checklist foram ignoradas`}: o item mudou no cadastro.`;
}

/** Valida os itens de comodato preenchidos no concluir. Devolve { 'comodato.0.serial': frase }. */
export function errosComodatoConcluir(lista) {
  const erros = {};
  const vistos = new Set();
  (Array.isArray(lista) ? lista : []).forEach((item, i) => {
    if (!itemTemDado(item)) return;
    const e = validarComodato(item, { comValor: false });
    for (const [k, msg] of Object.entries(e)) erros[`comodato.${i}.${k}`] = msg;
    const serial = String(item.serial || '').trim().toUpperCase().replace(/\s+/g, '');
    const mac = String(item.mac || '').trim().toUpperCase().replace(/-/g, ':');
    const ident = `${serial}|${mac}`;
    if ((serial || mac) && vistos.has(ident)) erros[`comodato.${i}.serial`] = 'Equipamento repetido nesta lista.';
    vistos.add(ident);
  });
  return erros;
}

/** Itens preenchidos normalizados para o corpo `comodato[]` do POST /concluir (so os 5 campos aceitos). */
export function comodatoParaEnviar(lista) {
  return (Array.isArray(lista) ? lista : [])
    .filter(itemTemDado)
    .slice(0, MAX_COMODATO_CONCLUIR)
    .map((x) => {
      const item = { tipo: x.tipo || 'onu' };
      const modelo = String(x.modelo || '').trim().slice(0, 60);
      const serial = String(x.serial || '').trim().toUpperCase().replace(/\s+/g, '');
      const mac = String(x.mac || '').trim().toUpperCase().replace(/-/g, ':');
      const obs = String(x.observacao || '').trim().slice(0, 300);
      if (modelo) item.modelo = modelo;
      if (serial) item.serial = serial;
      if (mac) item.mac = mac;
      if (obs) item.observacao = obs;
      return item;
    });
}

/** Erros do concluir antes de mandar: { campo: frase }. */
export function errosConcluir(rascunho, { comJustificativa = false, aceitaComodato = false } = {}) {
  const e = {};
  const nome = String(rascunho?.recebido || '').trim();
  const parentesco = String(rascunho?.parentesco || '').trim();
  if (nome && nome.length < 2) e.recebido = 'Escreva o nome de quem recebeu (2 letras ou mais).';
  if (!nome && parentesco) e.recebido = 'Escreva o nome de quem recebeu.';
  const j = String(rascunho?.justificativa || '').trim();
  if (comJustificativa && j && j.length < JUSTIFICATIVA_MIN) e.justificativa = `Explique em pelo menos ${JUSTIFICATIVA_MIN} letras por que ficou sem foto.`;
  if (aceitaComodato) Object.assign(e, errosComodatoConcluir(rascunho?.comodato));
  return e;
}

/**
 * Corpo do POST /concluir (sem versao/GPS). Campo vazio nao vai. A
 * justificativa so vai quando a tela mostrou o campo (armazenamento fora).
 */
export function corpoConcluir({ servico = '', rascunho = rascunhoVazio(), itens = [], comJustificativa = false, aceitaComodato = false, temRecolhimentoComodato = false } = {}) {
  const corpo = {};
  const s = String(servico || '').trim();
  if (s) corpo.servico_prestado = s;
  const nome = String(rascunho.recebido || '').trim();
  if (nome) {
    const parentesco = String(rascunho.parentesco || '').trim();
    corpo.recebido_por = parentesco ? { nome, parentesco } : { nome };
  }
  const { checklist } = respostasParaEnviar(itens, rascunho.respostas);
  if (Object.keys(checklist).length) corpo.checklist = checklist;
  const j = String(rascunho.justificativa || '').trim();
  if (comJustificativa && j) corpo.justificativa_sem_foto = j.slice(0, JUSTIFICATIVA_MAX);
  if (aceitaComodato) {
    const cmd = comodatoParaEnviar(rascunho.comodato);
    if (cmd.length) corpo.comodato = cmd;
  }
  if (temRecolhimentoComodato && rascunho.comodatoDevolvido === true) {
    corpo.comodato_devolvido = true;
  }
  return corpo;
}

/** Respostas gravadas para ler na gaveta: [{ id, nome, texto }], na ordem dos itens + orfas pelo id. */
export function linhasRespostas(itens, checklist) {
  const resp = checklist && typeof checklist === 'object' ? checklist : {};
  const lista = Array.isArray(itens) ? itens : [];
  const conhecidos = new Set(lista.map((it) => it?.id).filter(Boolean));
  const linhas = lista
    .filter((it) => it && it.tipo !== 'foto' && resp[it.id] !== undefined && resp[it.id] !== null)
    .map((it) => {
      const v = resp[it.id];
      let texto;
      if (it.tipo === 'marcar') texto = v === true ? 'Feito' : 'Não feito';
      else if (it.tipo === 'opcao') texto = (it.opcoes || []).find((o) => o.id === v)?.nome || String(v);
      else if (it.tipo === 'numero') texto = String(v).replace('.', ',');
      else texto = String(v);
      return { id: it.id, nome: it.nome, texto: texto || SEM_DADO };
    });
  for (const [id, v] of Object.entries(resp)) {
    if (conhecidos.has(id) || v === undefined || v === null) continue;
    let texto;
    if (typeof v === 'boolean') texto = v ? 'Feito' : 'Não feito';
    else if (typeof v === 'number') texto = String(v).replace('.', ',');
    else texto = String(v);
    linhas.push({ id, nome: id, texto: texto || SEM_DADO });
  }
  return linhas;
}

// ── cadastro `checklists` (so acesso total) ──

/**
 * Opcoes de um item "opcao" a partir de uma por linha:
 * - nome que ja existia mantem o id (mesmo se mudou de linha);
 * - linha apenas renomeada na mesma posicao tambem mantem o id.
 */
export function opcoesDoTexto(texto, antigas = []) {
  const listaAntigas = Array.isArray(antigas) ? antigas : [];
  const vistos = new Set();
  const linhas = [];
  String(texto || '').split('\n').forEach((linha, pos) => {
    const nome = linha.trim().slice(0, 80);
    const k = nome.toLowerCase();
    if (!nome || vistos.has(k)) return;
    vistos.add(k);
    linhas.push({ pos, nome, k, id: null });
  });
  const usados = new Set();
  for (const l of linhas) {
    const velha = listaAntigas.find((o) => o?.id && !usados.has(o.id) && String(o.nome || '').trim().toLowerCase() === l.k);
    if (velha) {
      l.id = velha.id;
      usados.add(velha.id);
    }
  }
  for (const l of linhas) {
    if (l.id) continue;
    const naPosicao = listaAntigas[l.pos];
    if (naPosicao?.id && !usados.has(naPosicao.id)) {
      l.id = naPosicao.id;
      usados.add(naPosicao.id);
    }
  }
  const reservados = [...usados, ...listaAntigas.map((o) => o?.id).filter(Boolean)];
  return linhas.map((l) => {
    if (l.id) return { id: l.id, nome: l.nome };
    const id = idDoNome(l.nome, reservados);
    reservados.push(id);
    return { id, nome: l.nome };
  });
}
export const textoDasOpcoes = (opcoes) => (Array.isArray(opcoes) ? opcoes.map((o) => o.nome).join('\n') : '');

/** Lista editada -> itens do PUT (sem campo de tela). */
export function itensChecklistParaSalvar(itens) {
  return (Array.isArray(itens) ? itens : []).map((x) => {
    const saida = { id: x.id, nome: String(x.nome || '').trim(), tipo: x.tipo, obrigatorio: x.obrigatorio === true, ativo: x.ativo !== false };
    if (x.tipo === 'opcao') saida.opcoes = (x.opcoes || []).map((o) => ({ id: o.id, nome: String(o.nome || '').trim() }));
    return saida;
  });
}

/** Problema da lista antes de salvar: frase ou null (a mesma regra do backend). */
export function problemaChecklist(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  if (lista.length > MAX_ITENS_CHECKLIST) return `Até ${MAX_ITENS_CHECKLIST} itens por motivo.`;
  const semNome = lista.find((x) => !String(x.nome || '').trim());
  if (semNome) return 'Todo item precisa de nome.';
  const ruim = lista.find((x) => x.tipo === 'opcao' && ((x.opcoes || []).length < 2 || (x.opcoes || []).length > MAX_OPCOES));
  if (ruim) return `"${ruim.nome}": escreva de 2 a ${MAX_OPCOES} opções, uma por linha.`;
  return null;
}
