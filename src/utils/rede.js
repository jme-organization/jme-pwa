// src/utils/rede.js — logica pura da rede ao vivo (Fase B do backend):
// online quase ao vivo, quedas, ONUs criticas e saude da coleta.
//
// Mesma regra de ouro do painel: numero sem dado e null e vira "—", nunca
// zero. Com a coleta desligada no backend (REDE_ONLINE_ENABLED) os campos
// simplesmente nao vem — e tudo aqui devolve o "sem dado" de antes.
import { SEM_DADO, POP_TODOS, MAX_PENDENCIAS, chavePop, normalizarPop, horaDaFoto } from './painel';

const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const plural = (n, um, varios) => (n === 1 ? um : varios);

export const AUTO_REFRESH_MS = 5 * 60 * 1000;

// Balde da serie e de 5 min. Mais de 7,5 min entre dois pontos = rodada que
// falhou: o grafico mostra buraco, nunca liga os pontos por cima (nem poe 0).
export const BURACO_MS = 7.5 * 60 * 1000;

// Teto de linhas mostradas por vez nas listas da tela Rede (as respostas ja
// vem capadas pelo backend; aqui e so para nao despejar 1000 linhas).
export const LIMITE_LISTA = 50;

/** "2026-12-06" do dia de hoje no horario de Brasilia. */
export function hojeBRT(agora = new Date()) {
  return agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}

/** "14:35" no horario de Brasilia; sem data valida, null. */
export function horaBRT(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
}

/** "12 min", "1h 05min", "2 dias". Sem numero, "—". */
export function fmtDuracao(min) {
  if (!ehNumero(min) || min < 0) return SEM_DADO;
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}h ${String(r).padStart(2, '0')}min` : `${h}h`;
  }
  const d = Math.floor(m / (24 * 60));
  return `${d} ${plural(d, 'dia', 'dias')}`;
}

// ─────────────────────────────────────────────────────
// Online: ao vivo x foto da copia
// ─────────────────────────────────────────────────────

/**
 * De onde vem o numero de online. `ao_vivo` (coleta de 5 em 5 min, foto com
 * menos de 15 min) diz "ao vivo · HH:MM"; `copia` diz "foto das HH:MM".
 * Sem `online_origem` (coleta desligada): o texto antigo, pela `sessoes_em`.
 */
export function origemOnline(metricas) {
  const origem = metricas?.online_origem;
  if (origem === 'ao_vivo') {
    const hora = horaDaFoto(metricas.online_em);
    return { aoVivo: true, texto: hora ? `ao vivo · ${hora}` : 'ao vivo' };
  }
  const hora = horaDaFoto(origem === 'copia' ? metricas.online_em : metricas?.sessoes_em);
  return { aoVivo: false, texto: hora ? `foto das ${hora}` : null };
}

/**
 * Total de um campo da rede (quedas_hoje, onus_criticas). Com "Todos" usa o
 * total do backend (que inclui o que nao casou com POP); com um POP, o do POP.
 * Campo ausente = null ("—").
 */
export function totalRede(metricas, campo, pop) {
  if (!metricas || typeof metricas !== 'object') return null;
  if (normalizarPop(pop) === POP_TODOS) return ehNumero(metricas[campo]) ? metricas[campo] : null;
  if (!ehNumero(metricas[campo])) return null;
  const alvo = String(pop).toUpperCase();
  const p = (Array.isArray(metricas.pops) ? metricas.pops : []).find(x => chavePop(x?.nome) === alvo);
  return p && ehNumero(p[campo]) ? p[campo] : null;
}

// ─────────────────────────────────────────────────────
// Serie online 24h
// ─────────────────────────────────────────────────────

function valorDoPonto(ponto, pop) {
  if (normalizarPop(pop) === POP_TODOS) return ehNumero(ponto?.total) ? ponto.total : null;
  const alvo = String(pop).toUpperCase();
  const entrada = Object.entries(ponto?.por_pop || {}).find(([nome]) => chavePop(nome) === alvo);
  return entrada && ehNumero(entrada[1]) ? entrada[1] : null;
}

/**
 * Serie do backend -> pontos do grafico `{ t, v }` (t em ms). Entre dois
 * baldes separados por mais de BURACO_MS entra um ponto `v:null` — o Recharts
 * corta a linha ali. Ponto sem `em` valido sai.
 */
export function pontosSerie(serie, pop = POP_TODOS) {
  const lista = (Array.isArray(serie) ? serie : [])
    .map(p => ({ t: Date.parse(p?.em), v: valorDoPonto(p, pop) }))
    .filter(p => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  const saida = [];
  lista.forEach((p, i) => {
    const anterior = lista[i - 1];
    if (anterior && p.t - anterior.t > BURACO_MS) saida.push({ t: anterior.t + 1, v: null });
    saida.push(p);
  });
  return saida;
}

/** Ultimo valor numerico da serie (o "agora" do grafico), ou null. */
export function ultimoValor(pontos) {
  for (let i = (pontos || []).length - 1; i >= 0; i--) if (ehNumero(pontos[i].v)) return pontos[i].v;
  return null;
}

/** Nomes de POP que aparecem na serie, na ordem do seletor (JME, OURO, MANO, ERI). */
export function popsDaSerie(serie) {
  const nomes = new Set();
  (Array.isArray(serie) ? serie : []).forEach(p => Object.keys(p?.por_pop || {}).forEach(n => nomes.add(chavePop(n))));
  const ordem = ['JME', 'OURO', 'MANO', 'ERI'];
  return [...nomes].filter(Boolean).sort((a, b) => {
    const ia = ordem.indexOf(a); const ib = ordem.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

/**
 * Tabela da serie (a versao acessivel do grafico): uma linha por hora, com o
 * ultimo balde de cada hora. Colunas = total + cada POP.
 */
export function tabelaSerie(serie) {
  const pops = popsDaSerie(serie);
  const porHora = new Map();
  (Array.isArray(serie) ? serie : []).forEach((p) => {
    const t = Date.parse(p?.em);
    if (!Number.isFinite(t)) return;
    const chave = Math.floor(t / 3600000);
    const atual = porHora.get(chave);
    if (!atual || t > atual.t) porHora.set(chave, { t, p });
  });
  const linhas = [...porHora.values()].sort((a, b) => b.t - a.t).map(({ t, p }) => ({
    t,
    hora: horaBRT(new Date(t).toISOString()),
    total: ehNumero(p.total) ? p.total : null,
    pops: pops.map(n => valorDoPonto(p, n)),
  }));
  return { pops, linhas };
}

// ─────────────────────────────────────────────────────
// Quedas
// ─────────────────────────────────────────────────────

/**
 * Filtra a resposta de /rede/quedas por POP no cliente. O backend compara o
 * nome inteiro ("JME-PE"), o seletor diz "JME": por isso o filtro e aqui, e
 * os grupos sao recontados so com os eventos que sobraram.
 */
export function filtrarQuedas(quedas, pop) {
  if (!quedas || typeof quedas !== 'object' || !Array.isArray(quedas.grupos)) return null;
  if (normalizarPop(pop) === POP_TODOS) return quedas;
  const alvo = String(pop).toUpperCase();
  const grupos = quedas.grupos
    .map((g) => {
      const eventos = (g.eventos || []).filter(e => chavePop(e?.pop) === alvo);
      return {
        ...g,
        eventos,
        total: eventos.length,
        abertos: eventos.filter(e => !e.voltou_em).length,
        em_massa: eventos.filter(e => e.em_massa).length,
      };
    })
    .filter(g => g.total > 0);
  const todos = grupos.flatMap(g => g.eventos);
  return {
    ...quedas,
    grupos,
    total: todos.length,
    abertos: todos.filter(e => !e.voltou_em).length,
    em_massa: todos.filter(e => e.em_massa).length,
  };
}

const SEM_GRUPO = { pon: 'Sem PON conhecida', rua: 'Sem rua no cadastro', pop: 'Sem POP conhecido' };

export function rotuloGrupoQueda(chave, por) {
  if (!chave || chave === 'sem_dado') return SEM_GRUPO[por] || 'Sem dado';
  return por === 'pon' ? `PON ${chave}` : String(chave);
}

/** Grupo com queda em massa ainda aberta (ninguem voltou de todo). */
export function massaAberta(grupo) {
  const abertosEmMassa = (grupo?.eventos || []).filter(e => e?.em_massa && !e.voltou_em).length;
  return abertosEmMassa > 0 ? abertosEmMassa : 0;
}

/**
 * "Precisa de voce": cada grupo com queda em massa aberta vira uma tarefa que
 * leva a lista de clientes agrupada por PON. Vem antes de tudo: e cliente sem
 * internet agora. Sem dado (coleta desligada), nenhum item.
 */
export function pendenciasQuedas(quedas, pop) {
  const filtrado = filtrarQuedas(quedas, pop);
  if (!filtrado) return [];
  const por = filtrado.por || 'pon';
  return filtrado.grupos
    .map(g => ({ g, n: massaAberta(g) }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map(({ g, n }) => {
      const pops = [...new Set(g.eventos.filter(e => e?.em_massa && !e.voltou_em).map(e => chavePop(e.pop)).filter(Boolean))];
      const onde = rotuloGrupoQueda(g.chave, por);
      return {
        id: `queda-massa-${g.chave}`,
        tom: 'erro',
        tipo: 'queda',
        texto: `Queda em massa: ${n} ${plural(n, 'cliente caído', 'clientes caídos')} na ${onde}${pops.length ? ` (${pops.join(', ')})` : ''}`,
        destino: '/painel/clientes?agrupar=pon',
        botao: 'Ver clientes por PON',
      };
    });
}

/** Junta as quedas na frente das outras pendencias, no teto de 6. */
export function juntarPendencias(quedas, outras) {
  return [...(quedas || []), ...(outras || [])].slice(0, MAX_PENDENCIAS);
}

// ─────────────────────────────────────────────────────
// ONUs criticas e sinal
// ─────────────────────────────────────────────────────

// Cor pelo `nivel` que o backend calculou (critico abaixo de -27 dBm), nao
// pela faixa da lista (que tambem passou a -27 em 08/12): a cor tem que concordar com o numero
// de criticas que o proprio backend contou. Degradou e atencao sao ambar.
const NIVEL = {
  critico: { classe: 'sinal-critico', rotulo: 'Crítico' },
  degradou: { classe: 'sinal-atencao', rotulo: 'Piorou' },
  atencao: { classe: 'sinal-atencao', rotulo: 'Atenção' },
  ok: { classe: 'sinal-ok', rotulo: 'Normal' },
  sem_sinal: { classe: 'sinal-sem', rotulo: 'Sem leitura' },
};

export function nivelSinal(nivel) {
  return NIVEL[nivel] || NIVEL.sem_sinal;
}

/** "-19.9 dBm"; sem numero, "—" (zero seria sinal otimo, o contrario do que houve). */
export function fmtDbm(v) {
  return ehNumero(v) ? `${v.toFixed(1)} dBm` : SEM_DADO;
}

/** Pontos do historico de sinal da ficha, `{ t, v, nivel, rotulo }`, do mais velho pro mais novo. */
export function pontosSinal(sinal) {
  if (!sinal?.disponivel || !Array.isArray(sinal.pontos)) return [];
  return sinal.pontos
    .map(p => ({ t: Date.parse(p?.em), v: ehNumero(p?.rx) ? p.rx : null, tx: ehNumero(p?.tx) ? p.tx : null, nivel: p?.nivel || 'sem_sinal' }))
    .filter(p => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
}

const MOTIVO_SINAL = {
  sem_login: 'Contrato sem login PPPoE: não dá para achar a ONU nas coletas.',
  sem_onu: 'Nenhuma ONU deste cliente nas coletas de sinal.',
};

export function textoMotivoSinal(motivo) {
  return MOTIVO_SINAL[motivo] || 'Sem histórico de sinal ainda.';
}

// ─────────────────────────────────────────────────────
// Clientes agrupados e ficha
// ─────────────────────────────────────────────────────

/**
 * Online / caidos agora de um grupo de clientes. Sem dado (coleta desligada
 * ou foto com mais de 15 min) devolve null: a tela segue dizendo "sem dado".
 */
export function onlineDoGrupo(grupo) {
  if (!ehNumero(grupo?.online)) return null;
  return {
    online: grupo.online,
    caidos: ehNumero(grupo.caidos_agora) ? grupo.caidos_agora : 0,
    hora: horaDaFoto(grupo.online_em),
  };
}

/** Hora em que o cliente foi visto pela ultima vez, so com o dado ao vivo. */
export function vistoEm(conexao) {
  if (conexao?.origem !== 'ao_vivo' || !conexao.visto_em) return null;
  return horaDaFoto(conexao.visto_em);
}

// ─────────────────────────────────────────────────────
// Tela Rede (tela unica, 08/12/2026): numeros do topo, selo, fora agora
// ─────────────────────────────────────────────────────

/**
 * Online agora pelo POP do topo, de /api/gestao/metricas. "Todos" usa o total
 * do backend (inclui login sem contrato); um POP, o do POP. Sem dado, null.
 */
export function onlineAgora(metricas, pop) {
  if (!metricas || typeof metricas !== 'object') return null;
  if (normalizarPop(pop) === POP_TODOS) {
    const total = metricas.totais?.online;
    return ehNumero(total) ? total : null;
  }
  const alvo = String(pop).toUpperCase();
  const p = (Array.isArray(metricas.pops) ? metricas.pops : []).find(x => chavePop(x?.nome) === alvo);
  return p && ehNumero(p.online) ? p.online : null;
}

/**
 * O selo discreto do topo ("dados de 14:35"), no lugar da antiga aba "Estado
 * da coleta". Em linguagem de dono: o que importa e se o numero e de agora.
 * `tom`: 'ok' (em dia), 'alerta' (atrasado), 'neutro' (coleta desligada).
 */
export function seloColeta(estado) {
  if (!estado || typeof estado !== 'object') return null;
  if (!estado.habilitado) {
    return { tom: 'neutro', texto: 'Leitura ao vivo desligada', dica: 'Os números são da cópia da madrugada (03:30).' };
  }
  const hora = horaDaFoto(estado.ultima_ok_em || estado.lido_em);
  if (estado.fresco) return { tom: 'ok', texto: hora ? `dados de ${hora}` : 'dados de agora', dica: 'Lido de 5 em 5 minutos.' };
  return {
    tom: 'alerta',
    texto: hora ? `dados atrasados · última leitura às ${hora}` : 'dados atrasados',
    dica: 'O sistema não conseguiu ler a rede nos últimos 15 minutos. Queda nova não aparece enquanto isso.',
  };
}

// O aviso da central e conferido a cada minuto no backend: leitura com mais de
// 3 min e velha demais para afirmar que a central caiu agora.
export const CENTRAL_FRESCA_MS = 3 * 60 * 1000;

/**
 * Central sem resposta: so quando o backend manda `central: { ok:false, desde,
 * atualizado_em }`, com a coleta ligada (`habilitado !== false`) e a leitura
 * recente (< 3 min). Sem o campo, com ok, ou com leitura velha: null — a faixa
 * nao aparece (faixa vermelha parada ali mentiria sobre agora).
 */
export function centralFora(estado, agora = Date.now()) {
  const c = estado?.central;
  if (!c || typeof c !== 'object' || c.ok !== false) return null;
  if (estado.habilitado === false) return null;
  const visto = Date.parse(c.atualizado_em ?? estado.atualizado_em);
  if (!Number.isFinite(visto) || agora - visto >= CENTRAL_FRESCA_MS || visto - agora > CENTRAL_FRESCA_MS) return null;
  return { desde: horaDaFoto(c.desde) };
}

/**
 * "Fora agora" nao pode sumir a meia-noite. O backend novo devolve as quedas
 * ABERTAS de qualquer dia em `/rede/quedas?abertas=1` (com `abertas: true`).
 * Backend antigo ignora o parametro e manda so o dia de hoje: ai a tela le
 * hoje e ontem e junta aqui so as sem `voltou_em`, por PON, sem repetir evento.
 */
/**
 * Resposta de `?abertas=1` que o backend marcou `obsoleto: true` (origem
 * 'espelho_velho': a coleta parou e ele devolveu a ultima foto). A tela nao
 * trata isso como ao vivo: devolve `{ hora }` pro aviso "dados velhos (de
 * HH:MM)". Sem a marca, null.
 */
export function quedasObsoletas(resposta) {
  if (!resposta || resposta.obsoleto !== true) return null;
  const em = resposta.lido_em ?? resposta.atualizado_em ?? resposta.ultima_ok_em ?? resposta.gerado_em ?? null;
  return { hora: horaDaFoto(em) };
}

export const URL_QUEDAS_ABERTAS = '/api/gestao/rede/quedas?abertas=1';

export function juntarQuedasAbertas(...respostas) {
  const porChave = new Map();
  const vistos = new Set();
  respostas.forEach((r) => {
    (Array.isArray(r?.grupos) ? r.grupos : []).forEach((g) => {
      const chave = g?.chave || 'sem_dado';
      const alvo = porChave.get(chave) || { chave, eventos: [] };
      if (!alvo.rua_provavel && g.rua_provavel) alvo.rua_provavel = g.rua_provavel;
      (g.eventos || []).forEach((e) => {
        if (!e || e.voltou_em) return;
        const id = e.id || `${e.login}_${e.caiu_em}`;
        if (vistos.has(id)) return;
        vistos.add(id);
        alvo.eventos.push(e);
      });
      porChave.set(chave, alvo);
    });
  });
  const grupos = [...porChave.values()]
    .map(g => ({ ...g, total: g.eventos.length, abertos: g.eventos.length, em_massa: g.eventos.filter(e => e.em_massa).length }))
    .filter(g => g.total > 0);
  const total = grupos.reduce((n, g) => n + g.total, 0);
  return { por: 'pon', abertas: true, grupos, total, abertos: total, em_massa: grupos.reduce((n, g) => n + g.em_massa, 0) };
}

const minutosDesde = (iso, agora) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, (agora - t) / 60000) : null;
};

/** Clientes fora agora (quedas abertas), do mais antigo fora pro mais novo. */
export function eventosForaAgora(quedas, agora = Date.now()) {
  const grupos = Array.isArray(quedas?.grupos) ? quedas.grupos : [];
  return grupos
    .flatMap(g => (g.eventos || []).filter(e => e && !e.voltou_em))
    .map(e => ({ ...e, foraMin: minutosDesde(e.caiu_em, agora) }))
    .sort((a, b) => (b.foraMin ?? -1) - (a.foraMin ?? -1));
}

/** POP que mais aparece numa lista de eventos ("OURO"), ou null. */
function popDaMaioria(eventos) {
  const conta = new Map();
  eventos.forEach((e) => { const p = chavePop(e.pop); if (p) conta.set(p, (conta.get(p) || 0) + 1); });
  let melhor = null;
  conta.forEach((n, p) => { if (!melhor || n > melhor.n) melhor = { p, n }; });
  return melhor ? melhor.p : null;
}

/**
 * "Fora agora" agrupado por PON: so quedas ABERTAS. Cada grupo:
 * `{ chave, rotulo, pop, total, foraMin, ruaProvavel, emMassa, eventos }`,
 * do grupo com mais gente fora pro menor. `rua_provavel` so vem do backend novo.
 */
export function gruposForaAgora(quedas, agora = Date.now()) {
  const grupos = Array.isArray(quedas?.grupos) ? quedas.grupos : [];
  return grupos
    .map((g) => {
      const eventos = (g.eventos || []).filter(e => e && !e.voltou_em)
        .map(e => ({ ...e, foraMin: minutosDesde(e.caiu_em, agora) }))
        .sort((a, b) => (b.foraMin ?? -1) - (a.foraMin ?? -1));
      const tempos = eventos.map(e => e.foraMin).filter(ehNumero);
      return {
        chave: g.chave,
        rotulo: rotuloGrupoQueda(g.chave, 'pon'),
        pop: popDaMaioria(eventos),
        total: eventos.length,
        foraMin: tempos.length ? Math.max(...tempos) : null,
        ruaProvavel: typeof g.rua_provavel === 'string' && g.rua_provavel.trim() ? g.rua_provavel.trim() : null,
        emMassa: eventos.some(e => e.em_massa),
        eventos,
      };
    })
    .filter(g => g.total > 0)
    .sort((a, b) => b.total - a.total || (b.foraMin ?? -1) - (a.foraMin ?? -1));
}

/** "fora há 12 min"; sem hora, "fora agora". */
export function textoForaHa(min) {
  return ehNumero(min) ? `fora há ${fmtDuracao(min)}` : 'fora agora';
}

// ─────────────────────────────────────────────────────
// Tela Rede: URL e links
// ─────────────────────────────────────────────────────

// Sinal na lista: `critico` e o "Sinal ruim" (abaixo de -27 dBm, a mesma regua
// das coletas do backend). Os valores sao os que /api/fttx/onus aceita.
export const SINAIS_REDE = [
  { valor: '', rotulo: 'Todos' },
  { valor: 'ok', rotulo: 'Bom' },
  { valor: 'atencao', rotulo: 'Atenção' },
  { valor: 'critico', rotulo: 'Ruim' },
  { valor: 'sem', rotulo: 'Sem leitura' },
];

export const GAVETAS_REDE = ['quedas', 'autorizar', 'operacoes'];

export const POR_QUEDAS = [
  { valor: 'pon', rotulo: 'PON' },
  { valor: 'rua', rotulo: 'Rua' },
  { valor: 'pop', rotulo: 'POP' },
];

const DIA_OK = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A URL da tela unica -> filtros validos:
 * `?busca=&sinal=&fora=1&pagina=` (lista), `?onu=<id>` (gaveta da ONU),
 * `?gaveta=quedas|autorizar|operacoes` (+ `dia`, `por` das quedas de outros dias).
 */
export function lerFiltrosRede(params, agora = new Date()) {
  const p = params instanceof URLSearchParams ? params : new URLSearchParams(params || '');
  const sinal = SINAIS_REDE.some(s => s.valor && s.valor === p.get('sinal')) ? p.get('sinal') : '';
  const fora = !sinal && p.get('fora') === '1';
  const pagina = Number.parseInt(p.get('pagina'), 10);
  const por = POR_QUEDAS.some(o => o.valor === p.get('por')) ? p.get('por') : 'pon';
  const hoje = hojeBRT(agora);
  const pedido = String(p.get('dia') || '');
  const dia = DIA_OK.test(pedido) && pedido <= hoje ? pedido : hoje;
  const gaveta = GAVETAS_REDE.includes(p.get('gaveta')) ? p.get('gaveta') : '';
  return {
    busca: String(p.get('busca') || '').slice(0, 80),
    sinal,
    fora,
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    onu: String(p.get('onu') || ''),
    gaveta,
    por,
    dia,
    hoje,
    ehHoje: dia === hoje,
  };
}

/**
 * Compatibilidade com a tela de abas (`?aba=quedas|onus|olt|coleta`): devolve
 * a query nova (sem `aba`) ou null quando nao ha nada a trocar. ONUs criticas
 * vira o filtro "Sinal ruim"; quedas de outro dia abre a gaveta das quedas.
 */
export function compatAbaRede(params) {
  const p = new URLSearchParams(params instanceof URLSearchParams ? params.toString() : (params || ''));
  if (!p.has('aba')) return null;
  const aba = p.get('aba');
  p.delete('aba');
  if (aba === 'onus') p.set('sinal', 'critico');
  if (aba === 'quedas' && (p.has('dia') || p.has('por'))) p.set('gaveta', 'quedas');
  return p.toString();
}

/** Ordem da lista: com filtro de sinal ruim/atencao, pior primeiro; senao, ultimas cadastradas. */
export function ordemDaLista(sinal) {
  return sinal === 'critico' || sinal === 'atencao' ? 'sinal' : 'recentes';
}

/**
 * Situacao de uma linha da lista, em palavra de dono. "Fora agora" so com a
 * queda aberta na coleta; sem coleta (ou sem login) nao se afirma nada.
 */
export function situacaoOnu(onu, foraPorLogin, coletaLigada) {
  const login = String(onu?.login || '').trim().toLowerCase();
  const evento = login ? foraPorLogin?.get(login) : null;
  if (evento) return { tom: 'fora', texto: textoForaHa(evento.foraMin) };
  if (!coletaLigada || !login) return { tom: 'sem', texto: SEM_DADO };
  return { tom: 'ok', texto: 'Normal' };
}

/** Mapa login (minusculo) -> evento aberto, para a coluna Situacao. */
export function mapaForaPorLogin(eventos) {
  const m = new Map();
  (eventos || []).forEach((e) => { const l = String(e?.login || '').trim().toLowerCase(); if (l && !m.has(l)) m.set(l, e); });
  return m;
}

export function urlQuedas({ dia, por } = {}) {
  const q = new URLSearchParams();
  if (dia) q.set('dia', dia);
  if (por) q.set('por', por);
  const s = q.toString();
  return `/api/gestao/rede/quedas${s ? `?${s}` : ''}`;
}

/** Link da ficha do cliente pelo id do contrato, abrindo direto numa aba. */
export function linkFicha(contratoId, aba = 'conexao') {
  if (!contratoId) return null;
  return `/painel/clientes?ficha=${encodeURIComponent(contratoId)}&aba=${aba}`;
}

/**
 * Acha o contrato de um login na resposta da busca de clientes. So devolve o
 * id quando ha UM contrato com aquele login exato — na duvida, null (a tela
 * cai na lista filtrada; nunca abre a ficha do cliente errado).
 */
export function contratoDoLogin(resposta, login) {
  const alvo = String(login || '').trim().toLowerCase();
  if (!alvo) return null;
  const lista = Array.isArray(resposta?.clientes) ? resposta.clientes : [];
  const iguais = lista.filter(c => String(c?.login || '').trim().toLowerCase() === alvo);
  return iguais.length === 1 && iguais[0].id ? iguais[0].id : null;
}

/**
 * Ultima queda no formato da coleta ao vivo: `{ caiu_em, voltou_em,
 * duracao_min, em_massa }`. Outro formato (ou nada) devolve null — quem chama
 * cai no leitor antigo (`lerUltimaQueda`).
 */
export function quedaDaColeta(conexao) {
  const q = conexao?.ultima_queda;
  if (!q || typeof q !== 'object' || !q.caiu_em) return null;
  const caiu = Date.parse(q.caiu_em);
  if (!Number.isFinite(caiu)) return null;
  const voltou = q.voltou_em && Number.isFinite(Date.parse(q.voltou_em)) ? q.voltou_em : null;
  return {
    caiu: q.caiu_em,
    voltou,
    duracaoMin: ehNumero(q.duracao_min) ? q.duracao_min : null,
    emMassa: q.em_massa === true,
  };
}

/** A coleta respondeu e nao achou queda nenhuma deste cliente (`ultima_queda: null`). */
export function semQuedaRegistrada(conexao) {
  return Boolean(conexao && Object.prototype.hasOwnProperty.call(conexao, 'ultima_queda') && conexao.ultima_queda === null
    && (conexao.origem === 'ao_vivo' || conexao.origem === 'copia'));
}
