// src/utils/acesso.js — quem esta logado e o que pode fazer (funcoes puras).
//
// Esconder botao aqui e CONFORTO, nao seguranca: quem barra e o backend
// (config/permissoesRotas.js do jme-back), que responde 403. O painel so evita
// mostrar ao tecnico uma tela cheia de botao que ele nao pode apertar.
//
// O painel precisa funcionar com DOIS backends:
//   - o novo (Fase C): GET /api/auth/eu diz papeis, permissoes e flags;
//   - o antigo: nao tem /api/auth/eu (404). Ai quem entrou e o dono de sempre,
//     com a senha unica: acesso total, sem tela de Equipe (as rotas nao existem).

export const TODAS = '*';

// Quem entrou num backend sem /api/auth/eu. `backendAntigo` esconde o que
// depende das rotas novas (Equipe, Pedir permissao, Historico, Trocar senha).
export const EU_BACKEND_ANTIGO = Object.freeze({
  id: 'legado',
  nome: 'Administrador',
  papeis: ['dono'],
  acesso_total: true,
  dono: true,
  permissoes: [TODAS],
  limites: null,
  pops: [TODAS],
  trocar_senha: false,
  emergencia: false,
  legado: true,
  backendAntigo: true,
  flags: { permissoes_ativas: true, sse_publico: true, aceitar_token_legado: true },
});

const lista = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** Resposta do /api/auth/eu -> forma unica que o painel usa. Campo que falta ganha padrao seguro. */
export function normalizarEu(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;
  const emergencia = Boolean(bruto.emergencia);
  const legado = Boolean(bruto.legado);
  const permissoes = lista(bruto.permissoes);
  const acessoTotal = Boolean(bruto.acesso_total) || permissoes.includes(TODAS);
  const nomePadrao = emergencia ? 'Entrada de emergência' : legado ? 'Administrador' : (bruto.id || 'Usuário');
  return {
    id: bruto.id || null,
    nome: typeof bruto.nome === 'string' && bruto.nome.trim() ? bruto.nome.trim() : nomePadrao,
    papeis: lista(bruto.papeis),
    acesso_total: acessoTotal,
    dono: Boolean(bruto.dono),
    permissoes: acessoTotal ? [TODAS] : permissoes,
    limites: acessoTotal ? null : (bruto.limites && typeof bruto.limites === 'object' ? bruto.limites : {}),
    pops: lista(bruto.pops).length ? lista(bruto.pops) : [TODAS],
    trocar_senha: Boolean(bruto.trocar_senha),
    emergencia,
    legado,
    backendAntigo: false,
    flags: {
      permissoes_ativas: true,
      sse_publico: true,
      aceitar_token_legado: true,
      ...(bruto.flags && typeof bruto.flags === 'object' ? bruto.flags : {}),
    },
  };
}

/**
 * Pode `perm`? Aceita uma permissao ou uma lista (qualquer uma serve).
 * Com PERMISSOES_ATIVAS=false no servidor, so acesso total passa — igual ao backend.
 */
export function pode(eu, perm) {
  if (!eu) return false;
  if (eu.acesso_total) return true;
  if (eu.flags?.permissoes_ativas === false) return false;
  const tem = eu.permissoes || [];
  if (tem.includes(TODAS)) return true;
  if (Array.isArray(perm)) return perm.some((p) => tem.includes(p));
  return tem.includes(perm);
}

/** Pessoa com login (pode trocar senha, sair de todos, pedir permissao). */
export const ehPessoa = (eu) => Boolean(eu && !eu.emergencia && !eu.legado && !eu.backendAntigo);

// ── telas e permissoes ──
// Espelha a porta do backend so no que o MENU precisa: qual permissao abre a
// tela. Se divergir, o pior caso e um item visivel que responde 403 (o backend
// continua mandando) — nunca uma tela liberada que deveria estar fechada.
export const PERM_EQUIPE = ['usuarios.gerenciar', 'permissao.aprovar', 'auditoria.ver', 'auditoria.ver_tudo'];
export const PERM_AUDITORIA = ['auditoria.ver', 'auditoria.ver_tudo'];

export const PERM_DA_ROTA = {
  '/': 'painel.ver',
  '/painel': 'painel.ver',
  '/painel/clientes': 'clientes.ver',
  // Wizard de cliente novo (fatia A2).
  '/painel/clientes/novo': 'cliente.cadastrar',
  '/painel/rede': 'rede.ver',
  '/painel/equipe': PERM_EQUIPE,
  // Divergencias e Aplicar no SGP pedem clientes.ver; Recolhimentos, atendimento.ver.
  '/painel/cadastro': ['clientes.ver', 'atendimento.ver'],
  // Lista negra, vencimentos e fidelidades ofertados (fatia A5).
  '/painel/cadastro/config': 'plano.editar',
  // Fila de ocorrencias (fatia E1); os cadastros dela sao so de acesso total.
  '/painel/atendimento': 'ocorrencia.ver',
  '/painel/atendimento/config': 'atendimento.configurar',
  // Ordens de servico (fatia E2): a lista e de quem ve ou despacha; a Minhas OS, de quem executa.
  '/painel/os': ['os.ver'],
  '/painel/minhas-os': 'os.executar',
  '/conversas': 'atendimento.ver',
  '/qr': 'bot.configurar',
  '/chamados': 'atendimento.ver',
  '/agendamentos': 'atendimento.ver',
  '/agenda': 'atendimento.ver',
  '/onus': 'rede.ver',
  '/cobranca': 'cobranca.ver',
  // Antigo Dashboard: quase todo financeiro.
  '/cobranca/resumo': 'financeiro.ver',
  '/inadimplentes': 'financeiro.ver',
  '/promessas': 'cobranca.ver',
  '/carne': 'financeiro.ver',
  '/planos': 'financeiro.ver',
  '/sgp': 'cobranca.ver',
  '/clientes': 'financeiro.ver',
  '/novos': 'atendimento.ver',
  '/boas-vindas': 'cobranca.ver',
  '/cancelamentos': 'atendimento.ver',
  '/logs': 'logs.ver',
};

/** A tela `rota` aparece no menu? Rota sem linha na tabela: so acesso total. */
export function podeVerRota(eu, rota) {
  if (!eu) return false;
  if (eu.acesso_total) return true;
  const perm = PERM_DA_ROTA[rota];
  return perm ? pode(eu, perm) : false;
}

// ── papel ──
// Rotulo com acento para o crachá; o catalogo do backend e a fonte quando
// existe (papel novo aparece pelo nome que ele mandar).
const ROTULO_PAPEL = {
  dono: 'Dono',
  administrador: 'Administrador',
  tecnico_interno: 'Técnico interno',
  tecnico_campo: 'Técnico de campo',
  socio_pop: 'Sócio',
  atendente: 'Atendente',
  recebedor: 'Recebedor',
  emergencia: 'Emergência',
};

export function rotuloPapel(id, catalogo) {
  if (ROTULO_PAPEL[id]) return ROTULO_PAPEL[id];
  const doCatalogo = catalogo?.papeis?.find((p) => p.id === id);
  return doCatalogo?.nome || id || 'Sem papel';
}

/**
 * Tom do crachá: a cor diz o TAMANHO do acesso, nao o papel (DESIGN.md,
 * "Acesso e equipe"). total | limitado | leitura | emergencia.
 */
export function tomPapel({ papeis = [], acesso_total: total, emergencia } = {}) {
  if (emergencia || papeis.includes('emergencia')) return 'emergencia';
  if (total || papeis.includes('dono') || papeis.includes('administrador')) return 'total';
  if (papeis.length && papeis.every((p) => p === 'socio_pop')) return 'leitura';
  return 'limitado';
}

/** Papel principal para exibir (o primeiro, com dono/administrador na frente). */
export function papelPrincipal(papeis = []) {
  for (const p of ['emergencia', 'dono', 'administrador']) if (papeis.includes(p)) return p;
  return papeis[0] || null;
}

// ── formulario de usuario ──
export const GRUPOS_PERMISSAO = [
  { id: 'leitura', rotulo: 'Ver' },
  { id: 'escrita', rotulo: 'Cadastro e atendimento' },
  { id: 'dinheiro', rotulo: 'Dinheiro' },
  { id: 'rede', rotulo: 'Rede' },
  { id: 'sistema', rotulo: 'Sistema' },
];

const ROTULO_LIMITE = {
  'baixar.retroativo_dias': 'Baixa retroativa: até quantos dias para trás',
  'desconto.max_pct': 'Desconto máximo (%)',
  'prorrogar.max_dias': 'Prorrogar: no máximo quantos dias',
  'prorrogar.max_vezes': 'Prorrogar: no máximo quantas vezes',
};
export const rotuloLimite = (chave) => ROTULO_LIMITE[chave] || chave;

export const POPS_USUARIO = ['JME', 'OURO', 'MANO', 'ERI'];

export const LOGIN_VALIDO = /^[a-z0-9._-]{3,40}$/;

/** Permissoes do preset (papel limitado) no catalogo. */
export function permissoesDoPapel(catalogo, papelId) {
  const p = catalogo?.papeis?.find((x) => x.id === papelId);
  if (!p || p.acesso_total) return [];
  return lista(p.permissoes);
}

/** Papeis que o formulario oferece no "Acesso limitado" (sem os de acesso total). */
export const papeisLimitados = (catalogo) => (catalogo?.papeis || []).filter((p) => !p.acesso_total);

/** Marcadas x preset -> o que o backend guarda: extras (a mais) e negadas (a menos). */
export function ajustesDoPapel(base, marcadas) {
  const b = new Set(base);
  const m = new Set(marcadas);
  return {
    extras: [...m].filter((p) => !b.has(p)).sort(),
    negadas: [...b].filter((p) => !m.has(p)).sort(),
  };
}

/** Limites que fazem sentido mostrar: os que o backend conhece, de permissao marcada. */
export function limitesVisiveis(catalogo, marcadas) {
  const conhecidos = Object.keys(catalogo?.limites_padrao || {});
  const m = new Set(marcadas);
  return conhecidos.filter((chave) => m.has(chave.split('.')[0]));
}

/** Estado inicial do formulario (criar = usuario null). */
export function formInicial(usuario, catalogo) {
  const limitados = papeisLimitados(catalogo);
  if (!usuario) {
    const papel = limitados[0]?.id || '';
    return {
      login: '', nome: '', telefone: '',
      acessoTotal: false, papel,
      marcadas: permissoesDoPapel(catalogo, papel),
      todosPops: true, pops: [],
      limites: {},
      popRelatorio: '',
    };
  }
  const papeis = lista(usuario.papeis);
  const total = Boolean(usuario.acesso_total);
  // Exatamente um papel limitado do catalogo, senao nao adivinha: escolher
  // limitados[0] em silencio reescreveria o acesso da pessoa ao salvar.
  const casados = papeis.filter((p) => limitados.some((l) => l.id === p));
  const papel = casados.length === 1 ? casados[0] : (total ? limitados[0]?.id || '' : '');
  const papelForaCatalogo = !total && casados.length !== 1;
  const base = permissoesDoPapel(catalogo, papel);
  const marcadas = new Set(base);
  lista(usuario.extras).forEach((p) => marcadas.add(p));
  lista(usuario.negadas).forEach((p) => marcadas.delete(p));
  const pops = lista(usuario.pops);
  return {
    login: usuario.login || usuario.id || '',
    nome: usuario.nome || '',
    telefone: usuario.telefone || '',
    acessoTotal: total,
    papel,
    papelForaCatalogo,
    marcadas: [...marcadas].sort(),
    todosPops: !pops.length || pops.includes(TODAS),
    pops: pops.filter((p) => p !== TODAS),
    limites: usuario.limites && typeof usuario.limites === 'object' ? { ...usuario.limites } : {},
    popRelatorio: typeof usuario.pop_relatorio === 'string' ? usuario.pop_relatorio : '',
  };
}

/** Papel do socio: o unico que recebe o relatorio semanal das acoes de rede por POP. */
export const PAPEL_SOCIO = 'socio_pop';

/** Problema do formulario em portugues, ou null. */
export function validarForm(form, { criando }) {
  if (criando && !LOGIN_VALIDO.test(form.login || '')) {
    return 'Login: de 3 a 40 letras minúsculas, números, ponto, traço ou sublinhado.';
  }
  if (!String(form.nome || '').trim()) return 'Escreva o nome da pessoa.';
  if (!form.acessoTotal && !form.papelForaCatalogo) {
    if (!form.papel) return 'Escolha um papel para o acesso limitado.';
    if (!form.todosPops && !form.pops.length) return 'Marque pelo menos um POP, ou "Todos os POPs".';
    // Socio com todos os POPs e sem POP do relatorio nao recebe relatorio nenhum
    // (o backend so usa os POPs especificos): aqui a escolha e obrigatoria.
    if (form.papel === PAPEL_SOCIO && form.todosPops && !String(form.popRelatorio || '').trim()) {
      return 'Escolha o POP do relatório semanal: com "Todos os POPs" marcado, sem ele o sócio não recebe relatório.';
    }
    for (const [k, v] of Object.entries(form.limites || {})) {
      if (v === '' || v === null || v === undefined) continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 3650) return `${rotuloLimite(k)}: use um número de 0 a 3650.`;
    }
  }
  return null;
}

/**
 * Corpo do POST/PUT /api/usuarios. Acesso total manda so `acesso_total:true`
 * (o backend vira administrador e zera ajustes); limitado manda o preset e os
 * ajustes completos — PUT substitui, nao soma.
 */
export function montarCorpoUsuario(form, catalogo, { criando }) {
  const corpo = {};
  if (criando) corpo.login = String(form.login || '').trim().toLowerCase();
  corpo.nome = String(form.nome || '').trim();
  const tel = String(form.telefone || '').replace(/\D/g, '');
  corpo.telefone = tel || null;
  if (form.acessoTotal) {
    corpo.acesso_total = true;
    return corpo;
  }
  // Papel atual fora do catalogo: so nome e telefone, o resto fica como esta.
  if (form.papelForaCatalogo && !criando) return corpo;
  const { extras, negadas } = ajustesDoPapel(permissoesDoPapel(catalogo, form.papel), form.marcadas);
  const visiveis = new Set(limitesVisiveis(catalogo, form.marcadas));
  const limites = {};
  for (const [k, v] of Object.entries(form.limites || {})) {
    if (!visiveis.has(k) || v === '' || v === null || v === undefined) continue;
    limites[k] = Number(v);
  }
  const final = {
    ...corpo,
    acesso_total: false,
    papel: form.papel,
    extras,
    negadas,
    pops: form.todosPops ? [TODAS] : [...form.pops],
    limites,
  };
  // So o socio recebe o relatorio semanal; vazio = os POPs marcados acima.
  // Backend antigo ignora o campo.
  if (form.papel === PAPEL_SOCIO) final.pop_relatorio = String(form.popRelatorio || '').trim() || null;
  return final;
}

// ── pedido de permissao ──

/** Descricao da permissao pelo catalogo, com a primeira letra minuscula (vai no meio da frase). */
export function descricaoPermissao(id, catalogo) {
  const d = catalogo?.permissoes?.find((p) => p.id === id)?.descricao;
  if (!d) return id ? `"${id}"` : 'esta ação';
  return d.charAt(0).toLowerCase() + d.slice(1);
}

/** O que o 403 precisa_permissao/sem_permissao disse, em frase. */
export function lerRecusa(corpo, catalogo) {
  if (!corpo || typeof corpo !== 'object') return null;
  if (corpo.codigo !== 'precisa_permissao' && corpo.codigo !== 'sem_permissao') return null;
  const lim = corpo.limite && typeof corpo.limite === 'object' ? corpo.limite : null;
  return {
    permissao: corpo.permissao || null,
    alvo: corpo.alvo ?? null,
    parametros: corpo.parametros && typeof corpo.parametros === 'object' ? corpo.parametros : {},
    pedivel: corpo.codigo === 'precisa_permissao' && corpo.pedido_possivel !== false,
    frase: `Você não tem permissão para ${descricaoPermissao(corpo.permissao, catalogo)}.`,
    limite: lim ? `${rotuloLimite(lim.chave)}: o seu limite é ${lim.maximo ?? 0}, a ação pediu ${lim.pedido ?? '—'}.` : null,
  };
}

export const MOTIVO_MIN = 5;

/** Corpo do POST /api/permissoes/pedidos (manda de volta o que veio na recusa). */
export function corpoPedido(recusa, motivo) {
  const corpo = { permissao: recusa.permissao, motivo: String(motivo || '').trim() };
  if (recusa.alvo !== null && recusa.alvo !== undefined) corpo.alvo = recusa.alvo;
  if (recusa.parametros && Object.keys(recusa.parametros).length) corpo.parametros = recusa.parametros;
  return corpo;
}

// Teto da aprovacao com prazo (backend, revisao de seguranca da fase C):
// 7 dias quando o pedido tem alvo; SEM alvo vale para qualquer cliente/ONU,
// entao o teto cai para 24 h.
export const VALIDADE_MAX_DIAS = 7;
export const VALIDADE_SEM_ALVO_MS = 24 * 3600000;

export const pedidoSemAlvo = (pedido) => pedido?.alvo === null || pedido?.alvo === undefined || pedido?.alvo === '';

/**
 * Validade da aprovacao. Modos: 'uma_vez' | 'ate' (fim do dia escolhido, BRT)
 * | '24h' (agora + 24 h, o unico prazo para pedido sem alvo).
 * Devolve { valor } ou { erro }.
 */
export function validadeAprovacao(modo, dia, agora = Date.now(), { semAlvo = false } = {}) {
  if (modo === 'uma_vez') return { valor: 'uma_vez' };
  // um minuto de folga: o relogio do servidor confere depois do clique
  if (modo === '24h') return { valor: new Date(agora + VALIDADE_SEM_ALVO_MS - 60000).toISOString() };
  if (semAlvo) return { erro: 'Pedido sem alvo vale no máximo 24 horas.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia || '')) return { erro: 'Escolha até que dia vale.' };
  const ate = Date.parse(`${dia}T23:59:59-03:00`);
  if (!Number.isFinite(ate) || ate <= agora) return { erro: 'A data precisa ser depois de agora.' };
  if (ate - agora > VALIDADE_MAX_DIAS * 86400000) return { erro: `No máximo ${VALIDADE_MAX_DIAS} dias.` };
  return { valor: new Date(ate).toISOString() };
}

/** Ultimo dia que o <input type="date"> oferece (BRT), respeitando o teto de 7 dias. */
export function diaMaximoValidade(agora = Date.now()) {
  // fim do dia D precisa caber em agora + 7 d: D = dia(agora + 7 d) - 1 quando passa
  const brt = (t) => new Date(t - 3 * 3600000).toISOString().slice(0, 10);
  let d = brt(agora + VALIDADE_MAX_DIAS * 86400000);
  if (Date.parse(`${d}T23:59:59-03:00`) - agora > VALIDADE_MAX_DIAS * 86400000) {
    d = brt(Date.parse(`${d}T12:00:00-03:00`) - 86400000);
  }
  return d;
}

/** "sem alvo = qualquer" (o backend manda em `alcance`) ou o alvo em texto. */
export function textoAlcance(pedido) {
  if (typeof pedido?.alcance === 'string' && pedido.alcance.trim()) return pedido.alcance;
  return pedidoSemAlvo(pedido) ? 'sem alvo = qualquer' : textoAlvo(pedido.alvo);
}

/** Parametros do pedido em texto ("retroativo_dias: 5"). */
export const textoParametros = (p) => (p && typeof p === 'object'
  ? Object.entries(p).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ')
  : '');

export const ROTULO_STATUS_PEDIDO = {
  pendente: 'Esperando',
  aprovado: 'Aprovado',
  em_uso: 'Em uso agora',
  negado: 'Negado',
  usado: 'Usado',
  expirado: 'Expirou',
};

// ── auditoria ──

/** Data/hora curta em BRT ("06/12 14:35"). Sem data valida: '—'. */
export function fmtQuando(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t - 3 * 3600000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Alvo do registro em texto ("cliente_id 77 · onu 12"). */
export function textoAlvo(alvo) {
  if (alvo === null || alvo === undefined || alvo === '') return '';
  if (typeof alvo !== 'object') return String(alvo);
  return Object.entries(alvo)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`)
    .join(' · ');
}

/** Tom do resultado: ok | negado | falhou | neutro. */
export function tomResultado(reg) {
  const s = Number(reg?.status_http);
  if (reg?.fase === 'negado' || reg?.resultado === 'recusado' || reg?.resultado === 'negado' || s === 403) return 'negado';
  if (s >= 400 || reg?.resultado === 'erro' || reg?.resultado === 'falhou') return 'falhou';
  if (s >= 200 && s < 300) return 'ok';
  if (reg?.resultado === 'ok') return 'ok';
  return 'neutro';
}

export const FILTROS_AUDITORIA = [
  { valor: 'usuario_id', rotulo: 'Pessoa' },
  { valor: 'pop', rotulo: 'POP' },
  { valor: 'acao', rotulo: 'Ação' },
];

/** URL da auditoria com UM filtro (o backend recusa mais de um) e o cursor. */
export function urlAuditoria({ filtro, valor, cursor, limite = 50 } = {}) {
  const q = new URLSearchParams();
  const v = String(valor || '').trim();
  if (filtro && v) q.set(filtro, v);
  q.set('limite', String(limite));
  if (cursor) q.set('cursor', cursor);
  return `/api/auditoria?${q.toString()}`;
}
