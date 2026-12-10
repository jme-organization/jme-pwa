// src/utils/clientes.js — logica pura da tela Clientes (/painel/clientes).
//
// A URL e a fonte da verdade dos filtros (CONVENTIONS): a tela le daqui e
// escreve daqui, nunca guarda filtro em useState paralelo. O POP nao entra na
// URL: ele e o seletor do topo do Cockpit, que vale para o painel inteiro.
//
// Mesma regra do painel: sem dado vira "—", nunca zero nem palpite.
import { SEM_DADO, POP_TODOS, normalizarPop } from './painel';

export const FILTRO_STATUS = [
  { valor: '', rotulo: 'Todos' },
  { valor: 'ativo', rotulo: 'Ativos' },
  { valor: 'suspenso', rotulo: 'Suspensos' },
  { valor: 'cancelado', rotulo: 'Cancelados' },
  { valor: 'outros', rotulo: 'Outros' },
];

export const FILTRO_COBRANCA = [
  { valor: '', rotulo: 'Todos' },
  { valor: 'sim', rotulo: 'Cobrados' },
  { valor: 'nao', rotulo: 'Não cobrados' },
];

export const AGRUPAR = [
  { valor: '', rotulo: 'Nenhum' },
  { valor: 'rua', rotulo: 'Rua' },
  { valor: 'bairro', rotulo: 'Bairro' },
  { valor: 'pon', rotulo: 'PON' },
];

// Abas da ficha (arquitetura-visual 4.2). A primeira e a padrao e nao vai
// para a URL; as outras viram `?aba=<valor>`.
export const ABAS_FICHA = [
  { valor: 'resumo', rotulo: 'Resumo' },
  { valor: 'dados', rotulo: 'Dados' },
  { valor: 'contrato', rotulo: 'Contrato' },
  { valor: 'conexao', rotulo: 'Conexão' },
  { valor: 'onu', rotulo: 'ONU' },
  { valor: 'financeiro', rotulo: 'Financeiro' },
  // Ocorrencias do contrato (fatia E1): so com o atendimento novo ligado e `ocorrencia.ver`.
  { valor: 'atendimento', rotulo: 'Atendimento' },
  // So aparece para quem le a auditoria (FichaCliente filtra pelo perfil).
  { valor: 'historico', rotulo: 'Histórico' },
];
export const ABA_PADRAO = ABAS_FICHA[0].valor;

export const LIMITE_PAGINA = 50;

const valido = (lista, v) => (lista.some(o => o.valor === v) ? v : '');
const texto = (v) => (typeof v === 'string' ? v : '');

/** URLSearchParams (ou string) -> filtros normalizados. Valor desconhecido vira ''. */
export function lerFiltros(params) {
  const p = params instanceof URLSearchParams ? params : new URLSearchParams(params || '');
  const ficha = texto(p.get('ficha')).trim();
  return {
    busca: texto(p.get('busca')).trim(),
    status: valido(FILTRO_STATUS, texto(p.get('status')).toLowerCase()),
    cobrado: valido(FILTRO_COBRANCA, texto(p.get('cobrado')).toLowerCase()),
    agrupar: valido(AGRUPAR, texto(p.get('agrupar')).toLowerCase()),
    ficha,
    // aba so existe com ficha aberta; desconhecida cai na padrao
    aba: (ficha && valido(ABAS_FICHA, texto(p.get('aba')).toLowerCase())) || ABA_PADRAO,
  };
}

/**
 * Proxima tecla de uma lista de abas (setas, Home, End), com volta nas pontas.
 * Devolve o indice novo ou null se a tecla nao e de navegacao.
 */
export function indiceAbaPorTecla(tecla, atual, total) {
  if (!total) return null;
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return (atual + 1) % total;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return (atual - 1 + total) % total;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  return null;
}

/**
 * Aplica uma mudanca nos parametros atuais e devolve a querystring nova (sem "?").
 * Chave com valor vazio sai da URL; parametro que nao e desta tela fica.
 */
export function escreverFiltros(params, mudanca) {
  const p = new URLSearchParams(params instanceof URLSearchParams ? params.toString() : (params || ''));
  Object.entries(mudanca || {}).forEach(([k, v]) => {
    const s = v === null || v === undefined ? '' : String(v).trim();
    if (s) p.set(k, s); else p.delete(k);
  });
  return p.toString();
}

function querystring(pares) {
  const p = new URLSearchParams();
  Object.entries(pares).forEach(([k, v]) => {
    if (v !== null && v !== undefined && String(v).trim() !== '') p.set(k, String(v).trim());
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

const popDaApi = (pop) => (normalizarPop(pop) === POP_TODOS ? '' : pop);

export function urlLista({ pop, busca, status, cobrado, cursor, limite = LIMITE_PAGINA } = {}) {
  return `/api/gestao/clientes${querystring({ pop: popDaApi(pop), busca, status, cobrado, cursor, limite })}`;
}

export function urlContagem(pop) {
  return `/api/gestao/clientes/contagem${querystring({ pop: popDaApi(pop) })}`;
}

export function urlAgrupar({ por, pop, status } = {}) {
  if (!valido(AGRUPAR, por)) return null;
  return `/api/gestao/clientes/agrupar${querystring({ por, pop: popDaApi(pop), status })}`;
}

export function urlFicha(id) {
  return id ? `/api/gestao/cliente/${encodeURIComponent(id)}` : null;
}

// Contagem de cada chip. A contagem e do POP inteiro (o backend nao cruza com
// busca nem com o outro filtro); sem resposta, "—".
export function contagemChips(contagem) {
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const ps = contagem?.por_status || {};
  return {
    status: {
      '': n(contagem?.total),
      ativo: n(ps.ativo),
      suspenso: n(ps.suspenso),
      cancelado: n(ps.cancelado),
      outros: n(ps.outros),
    },
    cobrado: {
      '': n(contagem?.total),
      sim: n(contagem?.cobrados),
      nao: n(contagem?.nao_cobrados),
    },
  };
}

// ─────────────────────────────────────────────────────
// Status do contrato
// ─────────────────────────────────────────────────────

// Mesmos 4 baldes do backend (services/gestao/clientes.js, classificarStatus):
// o filtro "Outros" do servidor e a cor daqui precisam concordar.
export function baldeStatus(status) {
  const n = String(status ?? '').trim().toLowerCase();
  if (n === 'ativo' || n === '1') return 'ativo';
  if (n === 'suspenso') return 'suspenso';
  if (n === 'cancelado') return 'cancelado';
  return 'outros';
}

// Cor do status (DESIGN.md, "Cores de estado do cliente"): ativo teal (nem
// verde-dinheiro nem azul-online), suspenso laranja, cancelado vermelho
// ("perdido"), outros ambar ("esperando"), sem status cinza.
const SEM_STATUS = 'sem';
const vazio = (v) => v === null || v === undefined || String(v).trim() === '';

/** Balde para a cor: os 4 do backend, mais "sem" quando o SGP nao mandou nada. */
export function baldeCor(status) {
  return vazio(status) ? SEM_STATUS : baldeStatus(status);
}

/** Classe do badge de status. */
export function classeStatus(status) {
  return `badge-st-${baldeCor(status)}`;
}

/** Classe da faixa lateral de 3px na linha/cartao (mesma cor do badge). */
export function faixaStatus(status) {
  return `cli-st--${baldeCor(status)}`;
}

export function badgeStatus(status) {
  if (vazio(status)) return { classe: classeStatus(status), rotulo: 'Sem status' };
  const balde = baldeStatus(status);
  const cru = String(status).trim();
  const rotulo = balde === 'ativo' ? 'Ativo' : cru.charAt(0).toUpperCase() + cru.slice(1).toLowerCase();
  return { classe: classeStatus(status), rotulo };
}

const ORDEM_BALDES = ['ativo', 'suspenso', 'cancelado', 'outros', SEM_STATUS];
const NOME_BALDE = {
  ativo: ['ativo', 'ativos'],
  suspenso: ['suspenso', 'suspensos'],
  cancelado: ['cancelado', 'cancelados'],
  outros: ['outro', 'outros'],
  [SEM_STATUS]: ['sem status', 'sem status'],
};

/**
 * Quantos de cada status numa lista (cabecalho do grupo). So baldes com gente,
 * na ordem fixa da escala. `parcial` = a lista e so um pedaco do total.
 */
export function resumoStatus(clientes, total) {
  const lista = Array.isArray(clientes) ? clientes : [];
  const conta = {};
  lista.forEach((c) => { const b = baldeCor(c?.status); conta[b] = (conta[b] || 0) + 1; });
  const itens = ORDEM_BALDES
    .filter(b => conta[b])
    .map(b => ({ balde: b, n: conta[b], rotulo: NOME_BALDE[b][conta[b] === 1 ? 0 : 1] }));
  return { itens, parcial: Number.isFinite(total) && total > lista.length };
}

/**
 * Estado de conexao do cliente: Online azul, Offline vermelho, Sem dado cinza.
 * O dado e da copia de sessoes (ate 24h), nao tempo real.
 */
export function estadoConexao(conexao) {
  if (!conexao?.disponivel || typeof conexao.conectado !== 'boolean') {
    return { tom: 'sem', rotulo: 'Sem dado' };
  }
  return conexao.conectado ? { tom: 'on', rotulo: 'Online' } : { tom: 'off', rotulo: 'Offline' };
}

/**
 * Ultima queda, quando o backend mandar `conexao.ultima_queda` (ainda nao manda).
 * Aceita data solta (ISO/epoch) ou objeto { em|quando|data, motivo }. Sem nada, null.
 */
export function lerUltimaQueda(conexao) {
  const q = conexao?.ultima_queda;
  if (q === null || q === undefined || q === '') return null;
  const quando = typeof q === 'object' ? (q.em ?? q.quando ?? q.data ?? null) : q;
  const motivo = typeof q === 'object' && typeof q.motivo === 'string' && q.motivo.trim() ? q.motivo.trim() : null;
  const d = quando === null || quando === undefined || quando === '' ? null : new Date(quando);
  const valida = d && !Number.isNaN(d.getTime());
  if (!valida && !motivo) return null;
  return { quando: valida ? d.toISOString() : null, motivo };
}

// ─────────────────────────────────────────────────────
// Endereco, ONU, grupos
// ─────────────────────────────────────────────────────

const limpo = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** "Rua X, 120 – Bairro". Sem nada, "—". */
export function fmtEndereco(endereco) {
  if (!endereco || typeof endereco !== 'object') return SEM_DADO;
  const rua = limpo(endereco.logradouro);
  const numero = limpo(endereco.numero);
  const bairro = limpo(endereco.bairro);
  const primeira = [rua, numero].filter(Boolean).join(', ');
  const tudo = [primeira, bairro].filter(Boolean).join(' – ');
  return tudo || SEM_DADO;
}

/** "OLT-1 / 0 / 3" curto: olt/slot/pon. Sem ONU, "—". */
export function fmtOnu(onu) {
  if (!onu || typeof onu !== 'object') return SEM_DADO;
  const partes = [onu.olt, onu.slot, onu.pon].map(limpo).filter(Boolean);
  return partes.length ? partes.join('/') : SEM_DADO;
}

const SEM_GRUPO = {
  rua: 'Sem rua no cadastro',
  bairro: 'Sem bairro no cadastro',
  pon: 'Sem ONU casada pelo login',
};

export function rotuloGrupo(chave, por) {
  if (!chave || chave === 'sem_dado') return SEM_GRUPO[por] || 'Sem dado';
  return String(chave);
}

/**
 * Grupos prontos para a tela: maior primeiro (o backend ja ordena, mas a tela
 * nao depende disso), o "sem dado" sempre por ultimo — ele nao e um lugar da
 * rede, e no topo esconderia a rua que caiu.
 */
export function prepararGrupos(grupos, por) {
  const lista = (Array.isArray(grupos) ? grupos : []).filter(g => g && typeof g === 'object');
  return lista
    .map(g => ({
      ...g,
      semDado: !g.chave || g.chave === 'sem_dado',
      rotulo: rotuloGrupo(g.chave, por),
      total: Number.isFinite(g.total) ? g.total : (g.clientes || []).length,
      clientes: Array.isArray(g.clientes) ? g.clientes : [],
    }))
    .sort((a, b) => (a.semDado - b.semDado) || (b.total - a.total) || a.rotulo.localeCompare(b.rotulo));
}

/** Junta a pagina nova na lista, sem repetir id (o cursor pode reentregar a borda). */
export function juntarPaginas(anterior, nova) {
  const vistos = new Set((anterior || []).map(c => c.id));
  return [...(anterior || []), ...(nova || []).filter(c => c && !vistos.has(c.id))];
}

// ─────────────────────────────────────────────────────
// Ficha
// ─────────────────────────────────────────────────────

const MOTIVOS = {
  olt_desligada: 'Leitura da OLT desligada no painel.',
  olt_sem_configuracao: 'OLT sem configuração no servidor.',
  olt_indisponivel: 'A OLT não respondeu agora.',
  onu_nao_encontrada_na_olt: 'A OLT não achou esta ONU pelo serial.',
  onu_nao_encontrada: 'Nenhuma ONU no SGP com o login deste contrato.',
  onu_ambigua: 'Mais de uma ONU no SGP com este login.',
  serial_invalido: 'Serial da ONU inválido no SGP.',
  sgp_desligado: 'Integração com o SGP desligada.',
  sgp_indisponivel: 'O SGP não respondeu agora.',
  sem_cpf: 'Cliente sem CPF no cadastro: o SGP não lista boletos sem ele.',
  sem_login: 'Contrato sem login PPPoE.',
  sem_dado_de_sessao: 'A cópia ainda não gravou as sessões.',
  // Ficha de contrato que so existe no nosso cadastro (fatia A2/A3): sem copia do SGP.
  cadastro_proprio: 'Contrato do nosso cadastro: o SGP ainda não tem este dado.',
  copia_indisponivel: 'Não consegui ler a cópia agora.',
};

export function textoMotivo(motivo) {
  return MOTIVOS[motivo] || (motivo ? `Indisponível (${motivo}).` : 'Indisponível.');
}

const HOJE = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Badge do boleto: pago (verde), vencido (vermelho), a vencer (ambar), resto neutro. */
export function statusTitulo(titulo, hoje = HOJE()) {
  const s = String(titulo?.status ?? '').trim().toLowerCase();
  if (s === 'pago') return { classe: 'badge-pago', rotulo: 'Pago' };
  if (s === 'aberto') {
    const venc = String(titulo?.dataVencimento ?? '');
    return venc && venc <= hoje
      ? { classe: 'badge-vencida', rotulo: 'Vencido' }
      : { classe: 'badge-pendente', rotulo: 'A vencer' };
  }
  if (s === 'cancelado') return { classe: 'badge-st-cancelado', rotulo: 'Cancelado' };
  return { classe: 'badge-neutro', rotulo: s ? s.charAt(0).toUpperCase() + s.slice(1) : SEM_DADO };
}

/**
 * O boleto que importa no Resumo: o aberto de vencimento mais antigo (um
 * vencido vem antes do que ainda vai vencer). Sem aberto, null.
 */
export function proximoBoleto(financeiro) {
  if (!financeiro?.disponivel || !Array.isArray(financeiro.titulos)) return null;
  const abertos = financeiro.titulos
    .filter(t => String(t?.status ?? '').trim().toLowerCase() === 'aberto')
    .sort((a, b) => String(a.dataVencimento ?? '9999').localeCompare(String(b.dataVencimento ?? '9999')));
  return abertos[0] || null;
}

export function valorTitulo(titulo) {
  const v = Number(titulo?.valorCorrigido || titulo?.valor);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function linkTitulo(titulo) {
  const l = titulo?.link_cobranca || titulo?.link;
  return typeof l === 'string' && /^https?:\/\//i.test(l) ? l : null;
}

/** "2026-12-10" -> "10/12/2026". Formato desconhecido volta como veio; vazio, "—". */
export function fmtDiaIso(valor) {
  const s = limpo(valor);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s || SEM_DADO;
}

/**
 * Campos de um objeto que a ficha ainda nao mostrou: so valor simples (texto,
 * numero, booleano) ou lista de simples. Objeto aninhado fica de fora — vira
 * secao propria quando alguem precisar dele.
 */
export function camposExtras(obj, jaMostrados = []) {
  if (!obj || typeof obj !== 'object') return [];
  const fora = new Set(jaMostrados);
  const simples = (v) => ['string', 'number', 'boolean'].includes(typeof v);
  return Object.entries(obj)
    .filter(([k]) => !fora.has(k) && !k.startsWith('_'))
    .map(([k, v]) => {
      if (simples(v)) return [k, typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v)];
      if (Array.isArray(v) && v.length && v.every(simples)) return [k, v.join(', ')];
      return null;
    })
    .filter(par => par && par[1].trim() !== '')
    .sort((a, b) => a[0].localeCompare(b[0]));
}

/** Rotulo legivel de uma chave crua do SGP: "data_cadastro" -> "Data cadastro". */
export function rotuloCampo(chave) {
  const s = String(chave || '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

// O primeiro telefone que o cadastro do SGP tiver, em qualquer dos nomes que ele usa.
export function telefonesDe(cliente) {
  if (!cliente || typeof cliente !== 'object') return [];
  const lista = [];
  ['telefones', 'contatos', 'celulares'].forEach((k) => {
    const v = cliente[k];
    if (Array.isArray(v)) v.forEach(x => lista.push(typeof x === 'object' && x ? (x.numero || x.contato || x.telefone) : x));
  });
  ['celular', 'telefone', 'telefone_celular', 'fone'].forEach(k => lista.push(cliente[k]));
  const vistos = new Set();
  return lista
    .map(limpo)
    .filter(t => t && /\d{8,}/.test(t.replace(/\D/g, '')) && !vistos.has(t) && vistos.add(t));
}

const soDigitos = (v) => limpo(v).replace(/\D/g, '');
const normal = (v) => limpo(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

/**
 * Quem, na lista antiga (os ~70 cobrados, `/clientes`), e este cliente.
 *
 * O cadastro do painel e a copia do SGP nao guardam o id um do outro, entao o
 * elo e o CPF (prova mais forte) ou o nome exato — e so quando ha UM candidato.
 * Dois com o mesmo nome e nenhum CPF batendo: devolve null e a tela abre a
 * lista, em vez de escolher um cliente que pode ser outro.
 */
export function escolherNaCobranca(resultados, { nome, cpf } = {}) {
  const lista = (Array.isArray(resultados) ? resultados : []).filter(r => r && r.id && r.base_id !== undefined && r.base_id !== null);
  const doc = soDigitos(cpf);
  if (doc.length >= 11) {
    const porCpf = lista.filter(r => soDigitos(r.cpf) === doc);
    if (porCpf.length === 1) return porCpf[0];
    if (porCpf.length > 1) return null;
  }
  const alvo = normal(nome);
  if (!alvo) return null;
  // Nome igual com CPF diferente e outra pessoa: so vale nome quando os dois
  // lados nao tem CPF.
  const porNome = lista.filter(r => normal(r.nome) === alvo && !(soDigitos(r.cpf) && soDigitos(r.cpf) !== doc)
    && !(doc && soDigitos(r.cpf) !== doc));
  return porNome.length === 1 ? porNome[0] : null;
}

export function caminhoCobranca(escolhido) {
  return escolhido ? `/clientes?base=${encodeURIComponent(escolhido.base_id)}&cliente=${encodeURIComponent(escolhido.id)}` : '/clientes';
}
