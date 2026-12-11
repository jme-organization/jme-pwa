// src/utils/atendimento.js — ocorrencias com protocolo (fatia E1), funcoes puras.
//
// O backend (jme-back routes/atendimento.js, services/atendimento/*) e a
// autoridade: cadastros (setores, tipos, classificacoes, origens, SLA) vem do
// GET /api/atendimento/config e NAO sao copiados aqui. O que se repete e so o
// que o backend nao manda: os 5 status e quais transicoes existem (para nao
// desenhar botao que vai dar 409). Se divergir, o 409 `transicao_invalida`
// relê a ocorrencia — a tela nunca age em cima do que adivinhou.
//
// Visual: nenhuma classe nova. Prioridade e status usam a escala `.badge-st-*`
// (vermelho/ambar/neutro, todos >= 4.5:1) e o contorno tracejado de "historia"
// (`.badge-cmd--devolvido`); o prazo pinta a faixa lateral de 3px da lista
// (`.cli-st--*`) e o texto diz sempre o que e (cor nunca sozinha).

export const SEM_DADO = '—';

export const STATUS = ['aberta', 'em_atendimento', 'aguardando_cliente', 'encerrada', 'cancelada'];
export const EM_ABERTO = ['aberta', 'em_atendimento', 'aguardando_cliente'];
export const FINAIS = ['encerrada', 'cancelada'];
// Espelho de services/atendimento/ocorrencias.js (TRANSICOES).
export const TRANSICOES = {
  aberta: ['em_atendimento', 'aguardando_cliente', 'encerrada', 'cancelada'],
  em_atendimento: ['aberta', 'aguardando_cliente', 'encerrada', 'cancelada'],
  aguardando_cliente: ['em_atendimento', 'encerrada', 'cancelada'],
  encerrada: [],
  cancelada: [],
};

const ROTULO_STATUS = {
  aberta: 'Aberta',
  em_atendimento: 'Em atendimento',
  aguardando_cliente: 'Aguardando cliente',
  encerrada: 'Encerrada',
  cancelada: 'Cancelada',
};
// Verbo do botao que leva AO status (o que a pessoa faz, nao o estado).
const VERBO_STATUS = {
  aberta: 'Voltar para a fila',
  em_atendimento: 'Atender',
  aguardando_cliente: 'Aguardar cliente',
  encerrada: 'Encerrar',
  cancelada: 'Cancelar ocorrência',
};
export const rotuloStatus = (s) => ROTULO_STATUS[s] || (s ? String(s) : SEM_DADO);
export const verboStatus = (s) => VERBO_STATUS[s] || rotuloStatus(s);

// Ordem de quem le a lista (mais grave primeiro). O backend guarda outra ordem.
export const PRIORIDADES = ['critica', 'alta', 'normal', 'baixa'];
const ROTULO_PRIORIDADE = { critica: 'Crítica', alta: 'Alta', normal: 'Normal', baixa: 'Baixa' };
export const rotuloPrioridade = (p) => ROTULO_PRIORIDADE[p] || (p ? String(p) : SEM_DADO);

/** Badge da prioridade: critica vermelho, alta ambar, o resto neutro. */
export function classePrioridade(p) {
  if (p === 'critica') return 'badge badge-st-cancelado';
  if (p === 'alta') return 'badge badge-st-outros';
  return 'badge badge-st-sem';
}
/** Badge do status: em aberto neutro solido; final e historia (contorno tracejado). */
export const classeStatus = (s) => (FINAIS.includes(s) ? 'badge badge-cmd--devolvido' : 'badge badge-st-sem');

/** Destinos de status que a tela oferece a partir de `de`. */
export const transicoesDe = (de) => TRANSICOES[de] || [];

/** Nome do item do cadastro pelo id (item inativo continua com nome: o historico le). */
export function nomeDe(lista, id) {
  if (id === null || id === undefined || id === '') return SEM_DADO;
  const it = (Array.isArray(lista) ? lista : []).find((x) => x?.id === id);
  return it?.nome || String(id);
}

/** Itens que se pode ESCOLHER (ativos), mantendo o atual mesmo se inativo. */
export function opcoesAtivas(lista, atual = null) {
  return (Array.isArray(lista) ? lista : []).filter((x) => x && (x.ativo !== false || x.id === atual));
}

// ── filtros da fila: a URL e a verdade ──

export const ABAS_STATUS = [
  { valor: 'em_aberto', rotulo: 'Em aberto' },
  { valor: 'aberta', rotulo: 'Abertas' },
  { valor: 'em_atendimento', rotulo: 'Em atendimento' },
  { valor: 'aguardando_cliente', rotulo: 'Aguardando cliente' },
  { valor: 'encerrada', rotulo: 'Encerradas' },
  { valor: 'cancelada', rotulo: 'Canceladas' },
  { valor: 'todas', rotulo: 'Todas' },
];
const STATUS_FILTRO = ABAS_STATUS.map((a) => a.valor);
const ID_OK = /^[A-Za-z0-9_.-]{1,100}$/;
const idOuVazio = (v) => (typeof v === 'string' && ID_OK.test(v) ? v : '');
// `resp`: '' = todos; 'eu' = as minhas; outro = id de uma pessoa.
export const RESP_EU = 'eu';

/** URLSearchParams -> filtros da fila (valor desconhecido cai no padrao). */
export function lerFiltrosFila(params) {
  const p = params || new URLSearchParams();
  const status = p.get('status');
  const prioridade = p.get('prioridade');
  return {
    status: STATUS_FILTRO.includes(status) ? status : 'em_aberto',
    setor: idOuVazio(p.get('setor') || ''),
    prioridade: PRIORIDADES.includes(prioridade) ? prioridade : '',
    resp: idOuVazio(p.get('resp') || ''),
    atrasadas: p.get('atrasadas') === '1',
    oc: idOuVazio(p.get('oc') || ''),
  };
}

/** Aplica `mudanca` nos params (valor vazio/falso/padrao sai da URL). */
export function escreverFiltrosFila(params, mudanca) {
  const n = new URLSearchParams(params);
  for (const [k, v] of Object.entries(mudanca)) {
    const padrao = (k === 'status' && v === 'em_aberto');
    if (v === true) n.set(k, '1');
    else if (!v || padrao) n.delete(k);
    else n.set(k, String(v));
  }
  return n;
}

/** Atrasada so existe com a ocorrencia em aberto: com status final o filtro some. */
export const podeFiltrarAtrasadas = (status) => !FINAIS.includes(status);

/** Algum filtro alem do status? (decide a frase da tela vazia e o "Limpar filtros"). */
export const temFiltroExtra = (f) => Boolean(f.setor || f.prioridade || f.resp || (f.atrasadas && podeFiltrarAtrasadas(f.status)));

export const LIMITE_FILA = 50;
const POP_TODOS = 'Todos';

/** Filtros da URL -> o que vai para o GET da fila (`resp=eu` vira o id de quem pede). */
export function consultaDaFila(filtros, { pop = '', euId = '' } = {}) {
  const f = filtros || {};
  const responsavel = f.resp === RESP_EU ? (euId ? String(euId) : '') : (f.resp || '');
  return { status: f.status, setor: f.setor, prioridade: f.prioridade, atrasadas: f.atrasadas, responsavel, pop };
}

/** GET da fila. Paginada no servidor: `cursor` = `proximo` da pagina anterior. */
export function urlFila({ status = 'em_aberto', setor = '', prioridade = '', atrasadas = false, responsavel = '', pop = '', contrato = '', cursor = '', limite = LIMITE_FILA } = {}) {
  const q = new URLSearchParams();
  if (status && status !== 'todas') q.set('status', status);
  if (setor) q.set('setor', setor);
  if (prioridade) q.set('prioridade', prioridade);
  if (responsavel) q.set('responsavel_id', responsavel);
  if (contrato) q.set('contrato_id', String(contrato));
  if (atrasadas && podeFiltrarAtrasadas(status)) q.set('atrasadas', '1');
  if (pop && pop !== POP_TODOS) q.set('pop', pop);
  if (cursor) q.set('cursor', cursor);
  q.set('limite', String(limite));
  return `/api/atendimento/ocorrencias?${q.toString()}`;
}

/** Junta paginas sem repetir id (uma ocorrencia que mudou entre paginas). */
export function juntarOcorrencias(atuais, novas) {
  const vistos = new Set((atuais || []).map((o) => o.id));
  return [...(atuais || []), ...(Array.isArray(novas) ? novas : []).filter((o) => o && !vistos.has(o.id))];
}

/**
 * Releitura da 1a pagina (SSE) com mais paginas ja carregadas: a pagina nova
 * por cima e o que ja estava abaixo dela, sem repetir. Com uma pagina so, ou
 * quando a nova ja cobre tudo, troca inteira e fica com o cursor novo.
 */
export function juntarReleitura(atual, nova) {
  const novos = Array.isArray(nova?.itens) ? nova.itens : [];
  const proximoNovo = nova?.proximo || null;
  const itensAtuais = Array.isArray(atual?.itens) ? atual.itens : [];
  if (!atual?.proximo || !proximoNovo) return { itens: novos, proximo: proximoNovo };
  const ids = new Set(novos.map((o) => o.id));
  const corte = itensAtuais.findIndex((o) => o.id === proximoNovo);
  // Abaixo do ultimo item da pagina nova: so o que ja estava carregado depois dele.
  const resto = (corte >= 0 ? itensAtuais.slice(corte + 1) : itensAtuais).filter((o) => !ids.has(o.id));
  return resto.length ? { itens: [...novos, ...resto], proximo: atual.proximo } : { itens: novos, proximo: proximoNovo };
}

/** Troca um item pela versao que a escrita devolveu (sem esperar o SSE). */
export const trocarOcorrencia = (itens, oc) => (oc?.id ? (itens || []).map((o) => (o.id === oc.id ? { ...o, ...oc } : o)) : (itens || []));

// ── prazo (SLA): so prazo e cor, nenhuma acao automatica ──

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
// Abaixo disso o prazo "esta perto": ambar. Duas horas e o que da para agir
// numa tarde; a SLA mais curta (critica) e de 4 h.
export const PERTO_MS = 2 * HORA;

/** 45 min · 2 h · 2h10 · 3 dias. */
export function fmtDuracao(valor) {
  const v = Math.max(0, Number(valor) || 0);
  if (v < HORA) return `${Math.max(1, Math.round(v / MIN))} min`;
  if (v < DIA) {
    const h = Math.floor(v / HORA);
    const m = Math.floor((v % HORA) / MIN);
    return m ? `${h}h${String(m).padStart(2, '0')}` : `${h} h`;
  }
  const d = Math.floor(v / DIA);
  return d === 1 ? '1 dia' : `${d} dias`;
}

const ms = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? t : null;
};

/** 07/12 14:30, no fuso de Brasilia (o painel e usado no Brasil, o navegador pode nao estar). */
export function fmtQuando(iso) {
  const t = ms(iso);
  if (t === null) return SEM_DADO;
  const d = new Date(t - 3 * HORA); // BRT, sem horario de verao desde 2019
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/**
 * Estado do prazo de uma ocorrencia: { tom, texto }.
 * tom: atrasada (vermelho) | perto (ambar) | ok | fechada | sem.
 */
export function estadoPrazo(oc, agora = Date.now()) {
  if (!oc) return { tom: 'sem', texto: SEM_DADO };
  if (oc.em_aberto === false || FINAIS.includes(oc.status)) {
    const quando = ms(oc.encerrada_em) === null ? '' : ` ${fmtQuando(oc.encerrada_em)}`;
    return { tom: 'fechada', texto: `${rotuloStatus(oc.status)}${quando}` };
  }
  const prazo = ms(oc.prazo_em);
  if (prazo === null) return { tom: 'sem', texto: 'Sem prazo' };
  const falta = prazo - agora;
  if (falta < 0) return { tom: 'atrasada', texto: `Atrasada há ${fmtDuracao(-falta)}` };
  // O servidor ja diz atrasada e o relogio daqui ainda nao: vale o do servidor.
  if (oc.atrasada) return { tom: 'atrasada', texto: 'Atrasada' };
  if (falta <= PERTO_MS) return { tom: 'perto', texto: `Vence em ${fmtDuracao(falta)}` };
  return { tom: 'ok', texto: `Prazo ${fmtQuando(oc.prazo_em)}` };
}

/** Faixa lateral da linha/cartao pelo prazo (so atrasada e perto pintam). */
export function faixaPrazo(tom) {
  if (tom === 'atrasada') return 'cli-st--cancelado';
  if (tom === 'perto') return 'cli-st--outros';
  return '';
}

// ── quem ──

/** Cliente/contato da ocorrencia em uma linha. */
export function quemLigou(oc) {
  if (!oc) return SEM_DADO;
  const c = oc.contato || {};
  const nome = oc.cliente_nome || c.nome;
  if (nome) return nome;
  if (c.telefone) return c.telefone;
  if (oc.contrato_id) return `Contrato ${oc.contrato_id}`;
  if (oc.cliente_id) return `Cliente ${oc.cliente_id}`;
  return 'Sem identificação';
}

/** Link da ficha (a ficha abre pelo contrato). */
export const linkFicha = (contratoId) => (contratoId ? `/painel/clientes?ficha=${encodeURIComponent(contratoId)}` : null);
/** Link da ocorrencia na fila (status "todas": a encerrada tambem abre). */
export const linkOcorrencia = (id) => `/painel/atendimento?status=todas&oc=${encodeURIComponent(id)}`;

/**
 * Quem pode virar responsavel: usuario ativo que gerencia ocorrencias (ou tem
 * acesso total). O backend ainda confere o POP (409 responsavel_sem_acesso).
 */
export function responsaveisPossiveis(usuarios) {
  return (Array.isArray(usuarios) ? usuarios : [])
    .filter((u) => u && u.id && u.ativo !== false)
    .filter((u) => u.acesso_total || (Array.isArray(u.permissoes_efetivas) && (u.permissoes_efetivas.includes('*') || u.permissoes_efetivas.includes('ocorrencia.gerenciar'))))
    .map((u) => ({ id: String(u.id), nome: u.nome || u.login || String(u.id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ── linha do tempo ──

const campoRotulo = { setor: 'Setor', tipo: 'Tipo', prioridade: 'Prioridade', classificacoes: 'Classificações', descricao: 'Descrição', obs_interna: 'Obs. interna' };

function valorCampo(campo, v, cfg) {
  if (v === null || v === undefined || v === '') return 'vazio';
  if (campo === 'setor') return nomeDe(cfg?.setores, v);
  if (campo === 'tipo') return nomeDe(cfg?.tipos, v);
  if (campo === 'prioridade') return rotuloPrioridade(v);
  if (campo === 'classificacoes') return Array.isArray(v) && v.length ? v.map((t) => nomeDe(cfg?.classificacoes, t)).join(', ') : 'nenhuma';
  return String(v);
}

const ROTULO_EVENTO_OS = { gerada: 'Gerou uma OS', concluida: 'OS concluída', cancelada: 'OS cancelada' };

/** Evento -> { titulo, texto, nota }. `nota`: entrou depois de fechada. */
export function descreverEvento(ev, cfg) {
  const e = ev || {};
  switch (e.tipo) {
    case 'aberta': return { titulo: 'Abriu a ocorrência', texto: null, nota: false };
    case 'status': {
      const titulo = `${rotuloStatus(e.de)} → ${rotuloStatus(e.para)}`;
      const rotulo = e.para === 'encerrada' ? 'Solução: ' : e.para === 'cancelada' ? 'Motivo: ' : '';
      return { titulo, texto: e.texto ? `${rotulo}${e.texto}` : null, nota: false };
    }
    case 'responsavel':
      return { titulo: e.para ? `Responsável: ${e.texto || e.para}` : 'Tirou o responsável', texto: null, nota: false };
    case 'classificacao': {
      const campos = e.campos && typeof e.campos === 'object' ? e.campos : {};
      const linhas = Object.entries(campos).map(([c, m]) => `${campoRotulo[c] || c}: ${valorCampo(c, m?.de, cfg)} → ${valorCampo(c, m?.para, cfg)}`);
      return { titulo: 'Reclassificou', texto: linhas.join('\n') || null, nota: false };
    }
    case 'nota_interna': return { titulo: 'Nota interna (depois de fechada)', texto: e.texto || null, nota: true };
    case 'comentario': return { titulo: 'Comentário', texto: e.texto || null, nota: false };
    // Fatia E2: a OS desta ocorrencia mudou (gerada, concluida, cancelada).
    case 'os': return { titulo: ROTULO_EVENTO_OS[e.os_evento] || `OS: ${e.os_evento || 'mudou'}`, texto: e.texto || null, nota: false };
    default: return { titulo: e.tipo ? String(e.tipo) : 'Registro', texto: e.texto || null, nota: false };
  }
}

// ── abrir ──

export const DESCRICAO_MAX = 2000;
export const TEXTO_MAX = 2000;
export const ORIGEM_WHATSAPP = 'whatsapp';

/**
 * Corpo do POST /ocorrencias a partir do formulario. `vinculo` vem de onde a
 * folha abriu: { contrato_id?, cliente_id?, conversa_numero?, origem? }.
 * Campo vazio NAO vai (o servidor usa o padrao do tipo).
 */
export function corpoAbrir(form, vinculo = {}, chave) {
  const f = form || {};
  const corpo = { chave, tipo: f.tipo, descricao: String(f.descricao || '').trim() };
  const contrato = f.contrato_id || vinculo.contrato_id;
  if (contrato) corpo.contrato_id = String(contrato);
  else if (vinculo.cliente_id) corpo.cliente_id = String(vinculo.cliente_id);
  const nome = String(f.contato_nome || '').trim();
  const tel = String(f.contato_telefone || '').replace(/\D/g, '');
  if (nome || tel) corpo.contato = { nome: nome || null, telefone: tel || null };
  // A origem da conversa e fixa: e o que diz que a reclamacao chegou pelo WhatsApp.
  const origem = vinculo.origem || f.origem;
  if (origem) corpo.origem = origem;
  if (vinculo.conversa_numero) corpo.conversa_numero = String(vinculo.conversa_numero).replace(/\D/g, '');
  if (f.setor) corpo.setor = f.setor;
  if (f.prioridade) corpo.prioridade = f.prioridade;
  if (Array.isArray(f.classificacoes) && f.classificacoes.length) corpo.classificacoes = f.classificacoes.slice(0, 10);
  const obs = String(f.obs_interna || '').trim();
  if (obs) corpo.obs_interna = obs;
  return corpo;
}

/**
 * Erros do formulario de abrir antes de mandar: { campo: frase }. Com `cfg`,
 * confere tambem o setor: tipo sem setor padrao e setor em "Padrão do tipo"
 * daria 400 `cadastro_invalido` no servidor.
 */
export function errosAbrir(form, vinculo = {}, cfg = null) {
  const f = form || {};
  const e = {};
  if (!f.tipo) e.tipo = 'Escolha o tipo.';
  else if (cfg && !f.setor && !padraoDoTipo(cfg, f.tipo).setor) e.setor = 'Este tipo não tem setor padrão: escolha o setor.';
  if (!String(f.descricao || '').trim()) e.descricao = 'Escreva o que o cliente relatou.';
  const tel = String(f.contato_telefone || '').replace(/\D/g, '');
  if (tel && (tel.length < 10 || tel.length > 13)) e.contato_telefone = 'DDD + número (10 a 13 dígitos).';
  const temVinculo = f.contrato_id || vinculo.contrato_id || vinculo.cliente_id;
  if (!temVinculo && !String(f.contato_nome || '').trim() && !tel) e.contato_nome = 'Escolha o cliente ou escreva o nome/telefone de quem entrou em contato.';
  return e;
}

/** Padroes do tipo escolhido (setor e prioridade), para a folha mostrar. */
export function padraoDoTipo(cfg, tipoId) {
  const t = (cfg?.tipos || []).find((x) => x.id === tipoId);
  return { setor: t?.setor_padrao || '', prioridade: t?.prioridade_padrao || 'normal' };
}

/**
 * Origem de uma ocorrencia aberta pela conversa: 'whatsapp' se o cadastro a
 * oferece (ativa); desativada, nenhuma — a folha pergunta "Por onde chegou",
 * em vez de mandar uma origem que o servidor recusa (400 cadastro_invalido).
 */
export function origemDaConversa(cfg) {
  const ok = (Array.isArray(cfg?.origens) ? cfg.origens : []).some((o) => o?.id === ORIGEM_WHATSAPP && o.ativo !== false);
  return ok ? ORIGEM_WHATSAPP : '';
}

/**
 * Numero da conversa como telefone do contato: so se parecer telefone (10 a 13
 * digitos). O id interno do WhatsApp (@lid) e maior e nao e telefone: fica
 * vazio, e a ocorrencia guarda o numero da conversa mesmo assim.
 */
export function telefoneDaConversa(numero) {
  const d = String(numero || '').replace(/\D/g, '');
  return d.length >= 10 && d.length <= 13 ? d : '';
}

// ── erros do servidor ──

const FRASES = {
  versao: 'Alguém mudou esta ocorrência agora. Recarreguei: confira e tente de novo.',
  transicao_invalida: 'Essa mudança de status não vale mais: alguém mudou antes. Recarreguei.',
  ocorrencia_fechada: 'A ocorrência já foi encerrada ou cancelada: não muda mais.',
  responsavel_sem_acesso: 'Essa pessoa não gerencia ocorrências ou não vê o POP desta.',
  responsavel_invalido: 'Essa pessoa não existe ou está desativada.',
  chave_reusada: 'Este pedido já tinha sido gravado com outros dados.',
  sem_cliente: 'Escolha o cliente ou escreva o nome/telefone de quem entrou em contato.',
  pop_negado: 'Ocorrência sem contrato só pode ser aberta por quem vê todos os POPs. Escolha o cliente.',
  pop_desconhecido: 'O POP escolhido no topo não existe no servidor. Escolha "Todos".',
  nao_encontrado: 'Não achei isto no nosso cadastro (ou está fora do seu acesso).',
  contrato_nao_encontrado: 'Este contrato ainda não está no nosso cadastro.',
  cliente_nao_encontrado: 'Este cliente ainda não está no nosso cadastro.',
  contrato_de_outro_cliente: 'Este contrato é de outro cliente.',
  solucao_obrigatoria: 'Para encerrar, escreva a solução (o que resolveu).',
  motivo_obrigatorio: 'Para cancelar, escreva o motivo.',
  descricao_obrigatoria: 'Escreva o que o cliente relatou.',
  texto_obrigatorio: 'Escreva o comentário.',
  telefone_invalido: 'Telefone: DDD + número.',
  cadastro_invalido: 'Um item escolhido saiu do cadastro. Recarregue a tela e escolha de novo.',
  setor_em_uso: 'Este setor é o padrão de tipos ativos: troque o setor desses tipos antes.',
  setor_padrao_invalido: 'O setor padrão de um tipo ativo tem que ser um setor ativo.',
  item_removido: 'Item não se apaga (o histórico lê o nome): desmarque "Ativo".',
  itens_invalidos: 'Algum item está sem nome ou repetido.',
  sla_invalido: 'Prazo: horas inteiras de 1 a 1440.',
  atendimento_desligado: 'O atendimento novo foi desligado no servidor.',
};

/** Frase para a pessoa a partir do erro do `api` (status + corpo.codigo). */
export function textoErroAtd(err) {
  const codigo = err?.corpo?.codigo;
  if (codigo && FRASES[codigo]) {
    if (codigo === 'setor_em_uso' && Array.isArray(err.corpo.tipos) && err.corpo.tipos.length) {
      return `${FRASES[codigo]} Tipos: ${err.corpo.tipos.join(', ')}.`;
    }
    return FRASES[codigo];
  }
  if (err?.status === 403) return 'Isso não está no seu acesso.';
  return err?.message || 'Não deu certo. Tente de novo.';
}

/** 409 que pede reler a ocorrencia antes de qualquer outra coisa. */
export const pedeReler = (err) => err?.status === 409 && ['versao', 'transicao_invalida', 'ocorrencia_fechada'].includes(err?.corpo?.codigo);

/** Atendimento indisponivel (desligado 503, backend antigo 404). */
export const atendimentoIndisponivel = (err) => err?.status === 503 || err?.status === 404;

// ── configuracao (acesso total) ──

export const CADASTROS = [
  { valor: 'setores', rotulo: 'Setores' },
  { valor: 'tipos', rotulo: 'Tipos' },
  { valor: 'classificacoes', rotulo: 'Classificações' },
  { valor: 'origens', rotulo: 'Origens' },
  { valor: 'sla', rotulo: 'Prazos (SLA)' },
  { valor: 'checklists', rotulo: 'Checklists da OS' },
];

/** "Troca de ONT" -> "troca_de_ont", unico na lista (a-z, 0-9, _; ate 40). */
export function idDoNome(nome, existentes = []) {
  const base = String(nome || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'item';
  const usados = new Set(existentes);
  if (!usados.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const id = `${base}_${i}`;
    if (!usados.has(id)) return id;
  }
  return `${base}_${Date.now().toString(36)}`.slice(0, 40);
}

/** Lista editada -> corpo do PUT (sem campo de tela, sem espaco sobrando). */
export function itensParaSalvar(tipo, itens) {
  return (Array.isArray(itens) ? itens : []).map((x) => {
    const saida = { id: x.id, nome: String(x.nome || '').trim(), ativo: x.ativo !== false };
    if (tipo === 'tipos') {
      saida.setor_padrao = x.setor_padrao || null;
      saida.prioridade_padrao = PRIORIDADES.includes(x.prioridade_padrao) ? x.prioridade_padrao : 'normal';
    }
    return saida;
  });
}

/** Problemas da lista antes de salvar: frase ou null. */
export function problemaLista(tipo, itens, setores = []) {
  const lista = Array.isArray(itens) ? itens : [];
  if (!lista.length) return 'A lista precisa de pelo menos um item.';
  if (lista.some((x) => !String(x.nome || '').trim())) return 'Todo item precisa de nome.';
  if (tipo === 'tipos') {
    const ativos = new Set(setores.filter((s) => s.ativo !== false).map((s) => s.id));
    const ruim = lista.find((x) => x.ativo !== false && x.setor_padrao && !ativos.has(x.setor_padrao));
    if (ruim) return `O setor padrão de "${ruim.nome}" está inativo: escolha um setor ativo.`;
  }
  return null;
}

/** SLA digitado -> { valores } ou { erro }. Horas inteiras de 1 a 1440. */
export function lerSla(digitado) {
  const valores = {};
  for (const p of PRIORIDADES) {
    const n = Number(String(digitado?.[p] ?? '').trim());
    if (!(Number.isInteger(n) && n >= 1 && n <= 1440)) return { erro: `${rotuloPrioridade(p)}: horas inteiras de 1 a 1440.` };
    valores[p] = n;
  }
  return { valores };
}

/** Horas -> "4 h" / "5 dias" (ajuda a ler 120). */
export function fmtHoras(h) {
  const n = Number(h);
  if (!Number.isFinite(n) || n <= 0) return SEM_DADO;
  if (n % 24 === 0) return n === 24 ? '1 dia' : `${n / 24} dias`;
  return `${n} h`;
}
