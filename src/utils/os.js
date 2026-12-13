// src/utils/os.js — ordens de servico (fatia E2), funcoes puras.
//
// O backend (jme-back services/atendimento/os.js) e a autoridade. O que se
// repete aqui e so o que ele nao manda pronto: os 7 status, quais transicoes
// existem (para nao desenhar botao que vai dar 409), os motivos e as janelas.
// Se divergir, o 409 `transicao_invalida`/`versao` relê a OS e a tela diz o
// porque — nunca age em cima do que adivinhou.
//
// Visual: nenhuma classe nova. Status usa a escala `.badge-st-*` (neutro em
// aberto, ambar no "pendente" = esperando) e o contorno tracejado de historia
// (`.badge-cmd--devolvido`) nos finais; atrasada pinta a faixa de 3px da lista
// (`.cli-st--cancelado`) e o texto diz sempre.
import { SEM_DADO, fmtQuando, textoErroAtd } from './atendimento';
import { textoItemComodato } from './cadastroA5';

export const STATUS_OS = ['aberta', 'agendada', 'a_caminho', 'em_execucao', 'pendente', 'concluida', 'cancelada'];
export const FINAIS_OS = ['concluida', 'cancelada'];
// Espelho de services/atendimento/os.js (TRANSICOES). agendada -> agendada = reagendar.
export const TRANSICOES_OS = {
  aberta: ['agendada', 'cancelada'],
  agendada: ['agendada', 'a_caminho', 'em_execucao', 'cancelada'],
  a_caminho: ['agendada', 'em_execucao', 'pendente', 'cancelada'],
  em_execucao: ['concluida', 'pendente', 'cancelada'],
  pendente: ['agendada', 'cancelada'],
  concluida: [],
  cancelada: [],
};
// Trocar equipe so antes de sair para o campo (ATRIBUIVEL do backend).
export const ATRIBUIVEL = ['aberta', 'agendada', 'pendente'];

const ROTULO_STATUS = {
  aberta: 'Aberta', agendada: 'Agendada', a_caminho: 'A caminho', em_execucao: 'Em execução',
  pendente: 'Pendente', concluida: 'Concluída', cancelada: 'Cancelada',
};
export const rotuloStatusOs = (s) => ROTULO_STATUS[s] || (s ? String(s) : SEM_DADO);
/** Badge do status: final = historia (tracejado); pendente = esperando (ambar); o resto neutro. */
export function classeStatusOs(s) {
  if (FINAIS_OS.includes(s)) return 'badge badge-cmd--devolvido';
  if (s === 'pendente') return 'badge badge-st-outros';
  return 'badge badge-st-sem';
}

export const MOTIVOS_OS = ['instalacao', 'reparo', 'troca_equipamento', 'mudanca_endereco', 'recolhimento', 'preventiva', 'outro'];
const ROTULO_MOTIVO = {
  instalacao: 'Instalação', reparo: 'Reparo', troca_equipamento: 'Troca de equipamento',
  mudanca_endereco: 'Mudança de endereço', recolhimento: 'Recolhimento', preventiva: 'Preventiva', outro: 'Outro',
};
export const rotuloMotivoOs = (m) => ROTULO_MOTIVO[m] || (m ? String(m) : SEM_DADO);

export const JANELAS = [
  { valor: 'manha', rotulo: 'Manhã' },
  { valor: 'tarde', rotulo: 'Tarde' },
  { valor: 'horario', rotulo: 'Horário' },
];

export const MOTIVOS_PENDENCIA = [
  { valor: 'cliente_ausente', rotulo: 'Cliente ausente' },
  { valor: 'falta_material', rotulo: 'Falta material' },
  { valor: 'outra_visita', rotulo: 'Precisa de outra visita' },
  { valor: 'outro', rotulo: 'Outro' },
];
export const rotuloPendencia = (m) => MOTIVOS_PENDENCIA.find((x) => x.valor === m)?.rotulo || (m ? String(m) : SEM_DADO);

const ROTULO_MODELO = { agendada: 'Visita agendada', a_caminho: 'Técnico a caminho', concluida: 'OS concluída', livre: 'Texto livre' };
export const rotuloModelo = (m) => ROTULO_MODELO[m] || String(m || '');
// Modelo pronto do status (o backend so aceita esse; 'livre' so para quem despacha).
const MODELO_DO_STATUS = { agendada: 'agendada', a_caminho: 'a_caminho', concluida: 'concluida' };
/** Primeiro modelo para abrir a previa, ou null (nenhum aviso possivel agora). */
export function modeloInicial(os, despacha) {
  return MODELO_DO_STATUS[os?.status] || (despacha ? 'livre' : null);
}
export const AVISO_MAX = 1000;

// ── datas (BRT: o painel e usado no Brasil, o navegador pode nao estar) ──

const HORA = 60 * 60 * 1000;
const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;
export const ehData = (s) => DATA_OK.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
/** Dia de hoje em BRT (UTC-3), AAAA-MM-DD. */
export const hojeBrt = (ms = Date.now()) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);
/** AAAA-MM-DD + n dias. */
export function somarDias(data, n) {
  const t = Date.parse(`${data}T00:00:00Z`);
  if (!Number.isFinite(t)) return data;
  return new Date(t + n * 24 * HORA).toISOString().slice(0, 10);
}
/** "2026-12-07" -> "07/12". */
export const diaMes = (s) => (ehData(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : SEM_DADO);
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** "2026-12-07" -> "seg 07/12". */
export const diaSemana = (s) => (ehData(s) ? `${DIAS_SEMANA[new Date(`${s}T12:00:00Z`).getUTCDay()]} ${diaMes(s)}` : SEM_DADO);

/** "manhã" | "tarde" | "às 14:30". */
export function textoJanela(ag) {
  if (!ag) return '';
  if (ag.janela === 'horario') return ag.hora ? `às ${ag.hora}` : 'horário';
  if (ag.janela === 'manha') return 'manhã';
  if (ag.janela === 'tarde') return 'tarde';
  return '';
}

/** "Hoje, manhã" · "Amanhã, às 14:30" · "07/12, tarde" · "Sem agenda". */
export function rotuloAgenda(ag, hoje = hojeBrt()) {
  if (!ag || !ag.data) return 'Sem agenda';
  const dia = ag.data === hoje ? 'Hoje' : ag.data === somarDias(hoje, 1) ? 'Amanhã' : diaMes(ag.data);
  const j = textoJanela(ag);
  return j ? `${dia}, ${j}` : dia;
}

/** Chave de ordem dentro do dia (a mesma do backend): manha 08:00, tarde 13:00, horario a hora. */
export const ordemNoDia = (ag) => `${ag?.data ?? '9999-99-99'} ${ag?.janela === 'horario' ? (ag.hora || '00:00') : ag?.janela === 'tarde' ? '13:00' : '08:00'}`;

const PESO_CAMPO = { em_execucao: 0, a_caminho: 1, agendada: 2 };
/** Minhas OS na ordem do trabalho: a que esta rodando, a caminho, depois o horario. */
export function ordenarMinhas(itens) {
  return [...(Array.isArray(itens) ? itens : [])].sort((a, b) => (PESO_CAMPO[a.status] ?? 3) - (PESO_CAMPO[b.status] ?? 3)
    || ordemNoDia(a.agenda).localeCompare(ordemNoDia(b.agenda))
    || String(a.id).localeCompare(String(b.id)));
}

/** Quanto a OS concluida fica na Minhas OS com a oferta de encerrar (ou ate a pessoa dispensar). */
export const CONCLUIDA_NA_TELA_MS = 5 * 60 * 1000;
/**
 * Minhas OS = o que o servidor mandou + as concluidas aqui nos ultimos 5 min
 * (o servidor tira a OS fechada da lista; o cartao com a oferta fica). Vencida
 * sai; a do servidor com o mesmo id da lugar a guardada.
 */
export function juntarConcluidas(itens, concluidas, agora = Date.now(), dispensadas = new Set()) {
  const vivas = (Array.isArray(concluidas) ? concluidas : []).filter((c) => c?.os?.id && c.ate > agora);
  const ids = new Set(vivas.map((c) => c.os.id));
  // Dispensada sai na hora, mesmo antes da releitura (o servidor ja nao manda OS fechada).
  const doServidor = (Array.isArray(itens) ? itens : []).filter((o) => !ids.has(o.id) && !dispensadas.has(o.id));
  return ordenarMinhas([...doServidor, ...vivas.map((c) => c.os)]);
}

// ── o que cada um pode fazer ──

const destinos = (s) => TRANSICOES_OS[s] || [];
/** Botoes de quem executa, na ordem do trabalho. */
export function acoesExecucao(os) {
  const d = destinos(os?.status);
  const saida = [];
  if (d.includes('a_caminho')) saida.push('a_caminho');
  if (d.includes('em_execucao')) saida.push('checkin');
  if (d.includes('concluida')) saida.push('concluir');
  if (d.includes('pendente')) saida.push('pendente');
  return saida;
}
/** Botoes de quem despacha. */
export function acoesDespacho(os) {
  const s = os?.status;
  const saida = [];
  if (destinos(s).includes('agendada')) saida.push(s === 'aberta' ? 'agendar' : 'reagendar');
  if (ATRIBUIVEL.includes(s)) saida.push('atribuir');
  if (destinos(s).includes('cancelada')) saida.push('cancelar');
  return saida;
}
/** A pessoa esta na equipe da OS (tecnico ou auxiliar)? */
export const ehMembro = (os, euId) => Boolean(euId) && Array.isArray(os?.equipe) && os.equipe.includes(String(euId));
/** Check-out com GPS: so concluir e pendente saindo da execucao (o servidor ignora o resto). */
export const pedeGps = (acao, status) => acao === 'checkin' || acao === 'concluir' || (acao === 'pendente' && status === 'em_execucao');

// ── filtros da lista (a URL e a verdade) ──

export const ABAS_STATUS_OS = [
  { valor: 'em_aberto', rotulo: 'Em aberto' },
  { valor: 'aberta', rotulo: 'Sem agenda' },
  { valor: 'agendada', rotulo: 'Agendadas' },
  { valor: 'a_caminho', rotulo: 'A caminho' },
  { valor: 'em_execucao', rotulo: 'Em execução' },
  { valor: 'pendente', rotulo: 'Pendentes' },
  { valor: 'concluida', rotulo: 'Concluídas' },
  { valor: 'cancelada', rotulo: 'Canceladas' },
  { valor: 'todas', rotulo: 'Todas' },
];
const STATUS_FILTRO = ABAS_STATUS_OS.map((a) => a.valor);
const ID_OK = /^[A-Za-z0-9_.-]{1,100}$/;
const idOuVazio = (v) => (typeof v === 'string' && ID_OK.test(v) ? v : '');
export const TEC_EU = 'eu';
export const VISOES = [{ valor: 'lista', rotulo: 'Lista' }, { valor: 'agenda', rotulo: 'Agenda' }];
export const DIAS_AGENDA = 7;

/** URLSearchParams -> filtros (valor desconhecido cai no padrao). */
export function lerFiltrosOs(params, hoje = hojeBrt()) {
  const p = params || new URLSearchParams();
  const status = p.get('status');
  const motivo = p.get('motivo');
  const dia = p.get('dia');
  return {
    status: STATUS_FILTRO.includes(status) ? status : 'em_aberto',
    motivo: MOTIVOS_OS.includes(motivo) ? motivo : '',
    tec: idOuVazio(p.get('tec') || ''),
    visao: p.get('visao') === 'agenda' ? 'agenda' : 'lista',
    dia: ehData(dia) ? dia : hoje,
    os: idOuVazio(p.get('os') || ''),
  };
}

/** Aplica `mudanca` nos params (valor vazio ou padrao sai da URL). */
export function escreverFiltrosOs(params, mudanca) {
  const n = new URLSearchParams(params);
  for (const [k, v] of Object.entries(mudanca)) {
    const padrao = (k === 'status' && v === 'em_aberto') || (k === 'visao' && v === 'lista');
    if (!v || padrao) n.delete(k);
    else n.set(k, String(v));
  }
  return n;
}

export const temFiltroExtraOs = (f) => Boolean(f?.motivo || f?.tec);
export const LIMITE_OS = 50;
const POP_TODOS = 'Todos';

/** Filtros da URL -> consulta do GET (`tec=eu` vira o id de quem pede; agenda = 7 dias). */
export function consultaDaListaOs(f, { pop = '', euId = '' } = {}) {
  const tecnico = f?.tec === TEC_EU ? (euId ? String(euId) : '') : (f?.tec || '');
  const base = { status: f?.status, motivo: f?.motivo, tecnico, pop };
  if (f?.visao === 'agenda') return { ...base, de: f.dia, ate: somarDias(f.dia, DIAS_AGENDA - 1) };
  return base;
}

/** GET /api/atendimento/os. Paginada no servidor: `cursor` = `proximo`. */
export function urlListaOs({ status = 'em_aberto', motivo = '', tecnico = '', pop = '', de = '', ate = '', ocorrencia = '', cursor = '', limite = LIMITE_OS } = {}) {
  const q = new URLSearchParams();
  if (status && status !== 'todas') q.set('status', status);
  if (motivo) q.set('motivo', motivo);
  if (tecnico) q.set('tecnico_id', tecnico);
  if (ocorrencia) q.set('ocorrencia_id', ocorrencia);
  if (de && ate) { q.set('de', de); q.set('ate', ate); }
  if (pop && pop !== POP_TODOS) q.set('pop', pop);
  if (cursor) q.set('cursor', cursor);
  q.set('limite', String(limite));
  return `/api/atendimento/os?${q.toString()}`;
}

/**
 * Agenda: dias de `de` a `de + n - 1`, cada um com as OS agrupadas por tecnico
 * (sem tecnico por ultimo), na ordem da janela. Dia sem OS aparece vazio: a
 * pessoa ve que o dia esta livre, nao que faltou dado.
 */
export function montarAgenda(itens, de, n = DIAS_AGENDA) {
  const dias = Array.from({ length: n }, (_, i) => somarDias(de, i));
  const porDia = new Map(dias.map((d) => [d, []]));
  for (const os of Array.isArray(itens) ? itens : []) {
    const d = os?.agenda?.data || os?.agenda_data;
    if (porDia.has(d)) porDia.get(d).push(os);
  }
  return dias.map((data) => {
    const grupos = new Map();
    for (const os of [...porDia.get(data)].sort((a, b) => ordemNoDia(a.agenda).localeCompare(ordemNoDia(b.agenda)))) {
      const chave = os.tecnico_id || '';
      if (!grupos.has(chave)) grupos.set(chave, { tecnico_id: chave || null, nome: os.tecnico_nome || (chave ? chave : 'Sem técnico'), itens: [] });
      grupos.get(chave).itens.push(os);
    }
    const tecnicos = [...grupos.values()].sort((a, b) => (!a.tecnico_id) - (!b.tecnico_id) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { data, total: porDia.get(data).length, tecnicos };
  });
}

// ── equipe ──

/**
 * Tecnicos que a tela conhece quando o backend nao tem `GET /os/tecnicos`
 * (versao antiga): os que ja aparecem nas OS carregadas e a propria pessoa, se executa.
 */
export function tecnicosConhecidos({ pessoas = null, itens = [], eu = null, euExecuta = false } = {}) {
  if (Array.isArray(pessoas)) return pessoas;
  const mapa = new Map();
  if (eu?.id && euExecuta) mapa.set(String(eu.id), eu.nome || String(eu.id));
  for (const os of Array.isArray(itens) ? itens : []) {
    if (os?.tecnico_id && !mapa.has(os.tecnico_id)) mapa.set(os.tecnico_id, os.tecnico_nome || os.tecnico_id);
    (os?.auxiliares || []).forEach((id, i) => { if (id && !mapa.has(id)) mapa.set(id, os.auxiliares_nomes?.[i] || id); });
  }
  return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Nome de cada pessoa da equipe gravada na OS (id -> nome). */
export function nomesDaEquipe(os) {
  const m = new Map();
  if (os?.tecnico_id) m.set(os.tecnico_id, os.tecnico_nome || os.tecnico_id);
  (os?.auxiliares || []).forEach((id, i) => m.set(id, os.auxiliares_nomes?.[i] || id));
  return m;
}

export const MAX_AUXILIARES = 3;

/** Equipe escolhida -> { tecnico_id, auxiliares } (auxiliar repetido ou igual ao tecnico sai). */
export function corpoEquipe({ tecnico = '', auxiliares = [] } = {}) {
  if (!tecnico) return { tecnico_id: null, auxiliares: [] };
  const aux = [...new Set((auxiliares || []).filter((a) => a && a !== tecnico))].slice(0, MAX_AUXILIARES);
  return { tecnico_id: tecnico, auxiliares: aux };
}

// ── formularios ──

/** Erros da agenda escolhida: { campo: frase }. `exigeTecnico`: agendar sem tecnico da 400/409. */
export function errosAgenda(f, { hoje = hojeBrt(), exigeTecnico = true, temEquipe = false } = {}) {
  const e = {};
  if (!ehData(f?.data)) e.data = 'Escolha o dia.';
  else if (f.data < hoje) e.data = 'Esse dia já passou.';
  else if (f.data > somarDias(hoje, 180)) e.data = 'Agenda até 180 dias para frente.';
  if (!JANELAS.some((j) => j.valor === f?.janela)) e.janela = 'Escolha manhã, tarde ou horário.';
  else if (f.janela === 'horario' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(f.hora || ''))) e.hora = 'Escreva a hora (HH:MM).';
  if (exigeTecnico && !f?.tecnico && !temEquipe) e.tecnico = 'Para agendar, escolha o técnico.';
  return e;
}

/** Corpo do POST /ocorrencias/:id/os. Campo vazio NAO vai (o servidor usa o da ocorrencia). */
export function corpoGerarOs(f, chave) {
  const corpo = { chave, motivo: f?.motivo };
  if (f?.prioridade) corpo.prioridade = f.prioridade;
  const desc = String(f?.descricao || '').trim();
  if (desc) corpo.descricao = desc;
  if (f?.tecnico) Object.assign(corpo, corpoEquipe({ tecnico: f.tecnico, auxiliares: f.auxiliares }));
  if (f?.agendar) {
    corpo.data = f.data;
    corpo.janela = f.janela;
    if (f.janela === 'horario') corpo.hora = f.hora;
  }
  return corpo;
}

/** Corpo dos atalhos E4 (POST /recolhimentos/:id/os ou /contratos/:id/instalacao): sem `motivo`. */
export function corpoGerarAtalhoOs(f, chave) {
  const corpo = {};
  if (chave) corpo.chave = chave;
  if (f?.prioridade) corpo.prioridade = f.prioridade;
  const desc = String(f?.descricao || '').trim();
  if (desc) corpo.descricao = desc;
  if (f?.tecnico) Object.assign(corpo, corpoEquipe({ tecnico: f.tecnico, auxiliares: f.auxiliares }));
  if (f?.agendar) {
    corpo.data = f.data;
    corpo.janela = f.janela;
    if (f.janela === 'horario') corpo.hora = f.hora;
  }
  return corpo;
}

/** Erros dos atalhos E4 (so valida agenda quando marcada). */
export function errosGerarAtalhoOs(f, { hoje = hojeBrt() } = {}) {
  return f?.agendar ? errosAgenda(f, { hoje, exigeTecnico: true }) : {};
}

/** Erros do formulario de gerar OS antes de mandar. */
export function errosGerarOs(f, { hoje = hojeBrt() } = {}) {
  const e = {};
  if (!MOTIVOS_OS.includes(f?.motivo)) e.motivo = 'Escolha o motivo da visita.';
  if (f?.agendar) Object.assign(e, errosAgenda(f, { hoje, exigeTecnico: true }));
  return e;
}

/** Corpo do POST /agendar: equipe so vai se a pessoa trocou (senao fica a da OS). */
export function corpoAgendar(f, versao) {
  const corpo = { versao, data: f.data, janela: f.janela };
  if (f.janela === 'horario') corpo.hora = f.hora;
  if (f.tecnico) Object.assign(corpo, corpoEquipe({ tecnico: f.tecnico, auxiliares: f.auxiliares }));
  return corpo;
}

// ── sobreposicao (aviso, nunca bloqueio) ──

/** Linhas do aviso de sobreposicao: "Ana já tem 2 OS em 07/12 de manhã: OS-…, mais 1 de outro POP." */
export function linhasSobreposicao(lista, nomes = new Map()) {
  return (Array.isArray(lista) ? lista : []).filter((s) => s && s.total > 0).map((s) => {
    const quem = nomes.get(s.usuario_id) || s.usuario_id || 'Alguém da equipe';
    const faixa = s.faixa === 'manha' ? 'de manhã' : s.faixa === 'tarde' ? 'à tarde' : '';
    const numeros = (s.os || []).map((o) => o.numero).filter(Boolean);
    const ocultas = Number(s.ocultas) || 0;
    let texto = `${quem} já tem ${s.total} OS em ${diaMes(s.data)}${faixa ? ` ${faixa}` : ''}`;
    if (numeros.length) texto += `: ${numeros.join(', ')}`;
    if (ocultas) texto += `${numeros.length ? ', mais' : ':'} ${ocultas} de outro POP`;
    return `${texto}.`;
  });
}

// ── localizacao (so no toque de check-in/check-out; negar nao trava) ──

const MOTIVO_GPS = { 1: 'localização negada', 2: 'sem sinal de GPS', 3: 'GPS demorou' };

export const TETO_PEDIDO_GPS_MS = 30000;
let jaPediuGps = false;
/** So para teste. */
export function esquecerPedidoGps() { jaPediuGps = false; }

/** A pessoa ainda vai ver o pedido de permissao? true/false; sem a API, a primeira vez na sessao. */
async function vaiPerguntar(permissions) {
  try {
    if (permissions && typeof permissions.query === 'function') {
      const r = await permissions.query({ name: 'geolocation' });
      if (r?.state) return r.state === 'prompt';
    }
  } catch { /* navegador sem a consulta: cai na regra da sessao */ }
  return !jaPediuGps;
}

/**
 * Pede a localizacao UMA vez. Nunca rejeita: devolve { geo } ou
 * { motivo_sem_gps } (negou, sem sinal, demorou, navegador sem GPS) — a OS
 * segue com `sem_gps:true`. Teto proprio de tempo: ha navegador que nunca chama
 * o callback de erro quando a pessoa fecha o pedido sem responder. Quando o
 * navegador vai mostrar o pedido de permissao, o teto e de 30 s: o tecnico
 * precisa de tempo para ler e tocar em "Permitir".
 */
export async function pedirLocalizacao({ geolocation = globalThis.navigator?.geolocation, timeoutMs = 10000, permissions = globalThis.navigator?.permissions } = {}) {
  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') return { motivo_sem_gps: 'navegador sem GPS' };
  const teto = (await vaiPerguntar(permissions)) ? Math.max(TETO_PEDIDO_GPS_MS, timeoutMs) : timeoutMs;
  jaPediuGps = true;
  return new Promise((resolve) => {
    let feito = false;
    const fim = (r) => { if (!feito) { feito = true; clearTimeout(timer); resolve(r); } };
    const timer = setTimeout(() => fim({ motivo_sem_gps: 'GPS demorou' }), teto + 1000);
    try {
      geolocation.getCurrentPosition(
        (p) => {
          const lat = Number(p?.coords?.latitude);
          const lng = Number(p?.coords?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) { fim({ motivo_sem_gps: 'sem sinal de GPS' }); return; }
          const prec = Number(p.coords.accuracy);
          const geo = { lat, lng };
          if (Number.isFinite(prec) && prec >= 0) geo.precisao_m = Math.min(100000, Math.round(prec));
          fim({ geo });
        },
        (e) => fim({ motivo_sem_gps: MOTIVO_GPS[e?.code] || 'sem localização' }),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
      );
    } catch {
      fim({ motivo_sem_gps: 'sem localização' });
    }
  });
}

// ── rascunho no aparelho (sinal ruim nao perde o digitado) ──

const PREFIXO_RASCUNHO = 'jme_os_rascunho:';
const chaveRascunho = (osId, campo) => `${PREFIXO_RASCUNHO}${osId}:${campo}`;
export function lerRascunho(osId, campo, armazem = globalThis.localStorage) {
  try { return armazem?.getItem(chaveRascunho(osId, campo)) || ''; } catch { return ''; }
}
export function gravarRascunho(osId, campo, texto, armazem = globalThis.localStorage) {
  try {
    if (String(texto || '').trim()) armazem?.setItem(chaveRascunho(osId, campo), String(texto));
    else armazem?.removeItem(chaveRascunho(osId, campo));
  } catch { /* modo anonimo / cheio: segue sem rascunho */ }
}
export const apagarRascunho = (osId, campo, armazem) => gravarRascunho(osId, campo, '', armazem);

// ── leitura ──

/** Link do mapa (sem API paga): o endereco em texto no Google Maps. */
export function linkMapa(enderecoTexto) {
  const t = String(enderecoTexto || '').trim();
  if (!t || t === SEM_DADO) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t)}`;
}
/** tel: so com 10 a 13 digitos. */
export function linkTelefone(tel) {
  const d = String(tel || '').replace(/\D/g, '');
  if (d.length < 10 || d.length > 13) return null;
  // 12+ digitos ja trazem o pais (55 + DDD + numero); 10-11 e DDD + numero (um DDD 55 nao vira pais).
  return `tel:+${d.length >= 12 ? d : `55${d}`}`;
}
/** Quem e o cliente da OS em uma linha. */
export function clienteDaOs(os) {
  if (!os) return SEM_DADO;
  return os.cliente_nome || os.contato?.nome || (os.contrato_id ? `Contrato ${os.contrato_id}` : 'Sem identificação');
}
/** Link da OS na lista (status "todas": a fechada tambem abre). */
export const linkOs = (id) => `/painel/os?status=todas&os=${encodeURIComponent(id)}`;

const ROTULO_ACAO_REDE = {
  derrubar_sessao: 'Derrubar sessão',
  trocar_mac: 'Trocar MAC',
  limpar_mac: 'Limpar MAC',
  reset_onu: 'Reiniciar ONU',
  desautorizar: 'Desautorizar ONU',
  autorizar_onu: 'Autorizar ONU',
};
export const rotuloAcaoRedeOs = (a) => ROTULO_ACAO_REDE[a] || (a ? String(a) : 'Ação de rede');

/** Duracao em segundos -> "45 s" | "20 min" | "2.5 h". */
export function duracaoQuedaOs(s) {
  if (s === null || s === undefined || !Number.isFinite(Number(s))) return null;
  const n = Math.max(0, Number(s));
  if (n < 60) return `${Math.round(n)} s`;
  if (n < 3600) return `${Math.round(n / 60)} min`;
  return `${(n / 3600).toFixed(1).replace('.', ',')} h`;
}

/** Evento da linha do tempo -> { titulo, texto, nota }. */
export function descreverEventoOs(ev) {
  const e = ev || {};
  switch (e.tipo) {
    case 'criada': return { titulo: 'Gerou a OS', texto: null, nota: false };
    case 'agendada':
    case 'reagendada': {
      const titulo = `${e.tipo === 'agendada' ? 'Agendou' : 'Reagendou'}: ${rotuloAgenda(e.agenda)}`;
      const antes = e.agenda_antes?.data ? `Antes: ${rotuloAgenda(e.agenda_antes)}` : null;
      return { titulo, texto: antes, nota: false };
    }
    case 'atribuicao': return { titulo: e.texto ? `Equipe: ${e.texto}` : 'Tirou o técnico', texto: null, nota: false };
    case 'a_caminho': return { titulo: 'Saiu a caminho', texto: null, nota: false };
    case 'checkin': return { titulo: 'Chegou (check-in)', texto: e.sem_gps ? 'Sem localização' : null, nota: false };
    case 'pendente': return { titulo: `Pendente: ${rotuloPendencia(e.motivo)}`, texto: e.texto || null, nota: false };
    case 'concluida': {
      const dev = Array.isArray(e.recolhimento?.comodato_devolvidos) ? e.recolhimento.comodato_devolvidos.length : 0;
      const partes = [
        e.texto ? `Serviço: ${e.texto}` : null,
        recebidoEmTexto(e.recebido_por) ? `Recebido por: ${recebidoEmTexto(e.recebido_por)}` : null,
        Array.isArray(e.fotos_dispensadas) && e.fotos_dispensadas.length ? `Sem ${e.fotos_dispensadas.length === 1 ? '1 foto obrigatória' : `${e.fotos_dispensadas.length} fotos obrigatórias`} (armazenamento fora do ar)` : null,
        e.recolhimento?.estado === 'concluido'
          ? `Recolhimento concluído${dev ? ` (${dev === 1 ? '1 equipamento devolvido' : `${dev} equipamentos devolvidos`})` : ''}`
          : null,
      ].filter(Boolean);
      return { titulo: 'Concluiu', texto: partes.length ? partes.join(' · ') : null, nota: false };
    }
    case 'checklist': return { titulo: 'Preencheu o checklist', texto: null, nota: false };
    case 'foto': return { titulo: 'Enviou uma foto', texto: e.texto || null, nota: false };
    case 'foto_removida': return { titulo: 'Tirou uma foto', texto: e.texto ? `Motivo: ${e.texto}` : null, nota: false };
    case 'fotos_revisadas': return { titulo: 'Marcou fotos como revisadas', texto: e.texto || null, nota: false };
    case 'diagnostico': {
      const estado = e.online === true ? 'Online' : e.online === false ? 'Offline' : null;
      const partes = [e.texto || null, e.causa ? `código: ${e.causa}` : null].filter(Boolean);
      return { titulo: estado ? `Diagnóstico da ONU (${estado})` : 'Diagnóstico da ONU', texto: partes.length ? partes.join(' · ') : null, nota: false };
    }
    case 'comodato': {
      const itens = (Array.isArray(e.itens) ? e.itens : []).map((i) => textoItemComodato(i)).filter(Boolean);
      return { titulo: 'Comodato registrado', texto: itens.length ? itens.join(', ') : null, nota: false };
    }
    case 'job_rede': {
      const alvo = e.alvo && typeof e.alvo === 'object' ? e.alvo : {};
      const partes = [
        alvo.login ? `login ${alvo.login}` : null,
        alvo.serial ? `serial ${alvo.serial}` : null,
        e.job_id ? `job ${e.job_id}` : null,
      ].filter(Boolean);
      return { titulo: `Ação de rede: ${rotuloAcaoRedeOs(e.acao)}`, texto: partes.length ? partes.join(' · ') : null, nota: false };
    }
    case 'cancelada': return { titulo: 'Cancelou', texto: e.texto ? `Motivo: ${e.texto}` : null, nota: false };
    case 'comentario': return { titulo: 'Comentário', texto: e.texto || null, nota: false };
    case 'nota_interna': return { titulo: 'Nota interna (depois de fechada)', texto: e.texto || null, nota: true };
    case 'aviso': {
      const estado = e.estado === 'enviado' ? 'enviado' : e.estado === 'falhou' ? 'não saiu' : 'enviando';
      return { titulo: `Aviso ao cliente (${rotuloModelo(e.modelo)}) — ${estado}`, texto: e.texto || null, nota: false };
    }
    case 'migrada': return { titulo: 'Veio da agenda antiga', texto: null, nota: false };
    default: return { titulo: e.tipo ? String(e.tipo) : 'Registro', texto: e.texto || null, nota: false };
  }
}

/** "Maria (mãe)" do `recebido_por` (texto ou { nome, parentesco }). */
export function recebidoEmTexto(rp) {
  if (!rp) return null;
  if (typeof rp === 'string') return rp.trim() || null;
  if (!rp.nome) return null;
  return rp.parentesco ? `${rp.nome} (${rp.parentesco})` : rp.nome;
}

/** OS concluida com foto obrigatoria dispensada: o despacho revisa. */
export const precisaRevisar = (os) => Boolean(os?.fotos_dispensadas?.revisar);

/** "Concluída sem 2 fotos obrigatórias: <motivo>" (o que o despacho le). */
export function textoDispensa(fd) {
  if (!fd) return null;
  const n = Array.isArray(fd.itens) ? fd.itens.length : 0;
  const quantas = n === 1 ? '1 foto obrigatória' : `${n || 'as'} fotos obrigatórias`;
  const causa = fd.causa === 'nao_configurado' ? 'armazenamento de fotos não configurado' : 'armazenamento de fotos falhou na visita';
  return `Concluída sem ${quantas} (${causa}).${fd.motivo ? ` Justificativa do técnico: ${fd.motivo}` : ''}`;
}

/** "Revisada por Ana em 10/12 15:00 — conferido." */
export function textoRevisaoFotos(fd) {
  if (!fd || fd.revisar !== false) return null;
  const partes = [
    fd.revisada_por?.nome ? `por ${fd.revisada_por.nome}` : null,
    fd.revisada_em ? `em ${fmtQuando(fd.revisada_em)}` : null,
  ].filter(Boolean);
  const cab = partes.length ? `Revisada ${partes.join(' ')}` : 'Revisada';
  return fd.revisada_nota ? `${cab} — ${fd.revisada_nota}` : `${cab}.`;
}

/** "Check-in 07/12 14:30 (sem localização)". */
export function textoToque(t) {
  if (!t?.em) return null;
  return `${fmtQuando(t.em)}${t.sem_gps ? ` (sem localização${t.motivo_sem_gps ? `: ${t.motivo_sem_gps}` : ''})` : ''}`;
}

// ── erros do servidor ──

const FRASES = {
  versao: 'Alguém mudou esta OS agora. Recarreguei: confira e tente de novo.',
  transicao_invalida: 'Essa mudança não vale mais para esta OS: alguém mudou antes. Recarreguei.',
  os_fechada: 'A OS já foi concluída ou cancelada: não muda mais.',
  os_em_campo: 'A OS já saiu para o campo: a equipe não troca mais.',
  sem_tecnico: 'OS agendada precisa de técnico: escolha o técnico, reagende ou cancele.',
  agenda_sem_tecnico: 'Para agendar, escolha o técnico.',
  equipe_invalida: 'Confira a equipe: técnico primeiro, até 3 auxiliares, sem repetir ninguém.',
  equipe_sem_acesso: 'Alguém da equipe não executa OS ou não vê o POP desta.',
  data_passada: 'Esse dia já passou.',
  data_longe: 'Agenda até 180 dias para frente.',
  data_invalida: 'Escolha o dia.',
  janela_invalida: 'Escolha manhã, tarde ou horário.',
  hora_invalida: 'Escreva a hora (HH:MM).',
  motivo_invalido: 'Escolha o motivo.',
  ocorrencia_fechada: 'A ocorrência já foi encerrada ou cancelada: não gera OS.',
  ocorrencia_sem_contrato: 'A OS precisa do contrato (endereço e POP): ligue a ocorrência a um contrato antes.',
  contrato_nao_encontrado: 'O contrato desta ocorrência não existe mais no cadastro.',
  servico_de_outro_contrato: 'Este serviço não é do contrato da ocorrência.',
  motivo_obrigatorio: 'Para cancelar, escreva o motivo (pelo menos 3 letras).',
  texto_obrigatorio: 'Escreva o texto.',
  texto_longo: `O texto passou de ${AVISO_MAX} letras.`,
  modelo_fora_do_status: 'Esse modelo de aviso não vale para o status atual da OS. Recarreguei os modelos.',
  modelo_invalido: 'Modelo de aviso desconhecido.',
  sem_telefone: 'Esta OS não tem telefone do cliente (nem no contato, nem no cadastro).',
  avisos_demais: 'Já foram 5 avisos nesta OS na última hora. Espere um pouco.',
  aviso_em_andamento: 'Este aviso já está sendo enviado. Espere um instante.',
  aviso_nao_enviado: 'O aviso não saiu. Confira o WhatsApp do bot e toque de novo: não vai duplicado.',
  chave_reusada: 'Este pedido já tinha sido gravado com outros dados.',
  pops_demais: 'Seu acesso tem POPs demais para listar tudo junto: escolha um POP no topo.',
  os_desligada: 'As ordens de serviço foram desligadas no servidor.',
  geo_invalida: 'A localização veio estranha. Tente de novo.',
  nao_encontrado: 'Esta OS não existe ou está fora do seu acesso.',
  checklist_incompleto: 'Falta preencher itens obrigatórios do checklist. O que você preencheu continua aqui.',
  checklist_invalido: 'Um item do checklist veio com valor errado. Confira e toque de novo.',
  recebido_por_invalido: 'Confira o nome de quem recebeu (2 letras ou mais).',
  os_fora_de_execucao: 'A OS não está em execução: faça o check-in antes.',
  arquivo_grande: 'Foto maior que 5 MB.',
  tipo_arquivo: 'Só JPG ou PNG.',
  fotos_demais: 'Esta OS já tem o máximo de fotos.',
  arquivo_incompleto: 'A foto chegou cortada. Envie de novo.',
  armazenamento_indisponivel: 'O armazenamento de fotos está fora do ar.',
  armazenamento_falhou: 'O armazenamento de fotos falhou. Tente de novo.',
  // fatia E4
  sem_fotos_dispensadas: 'Esta OS não teve fotos dispensadas.',
  ja_revisada: 'As fotos dispensadas desta OS já foram revisadas.',
  nota_invalida: 'Nota inválida (até 500 letras).',
  comodato_fora_do_motivo: 'Equipamento em comodato no concluir só vale para instalação ou troca de equipamento.',
  comodato_invalido: 'Confira os dados do equipamento em comodato (tipo, serial ou MAC, sem repetir).',
  sem_recolhimento: 'Devolver comodato por aqui só vale em OS gerada de um recolhimento.',
  comodato_devolvido_invalido: 'Escolha corretamente os equipamentos devolvidos.',
  comodato_de_outro_recolhimento: 'Um dos equipamentos escolhidos não pertence a este recolhimento.',
  recolhimento_fechado: 'Este recolhimento já foi fechado: não dá para devolver comodato por aqui (devolva na ficha do contrato).',
  recolhimento_com_os: 'Este recolhimento já tem OS de retirada em aberto.',
  instalacao_ja_aberta: 'Este contrato já tem OS de instalação em aberto.',
  contrato_sem_instalacao: 'Este contrato não recebe instalação no status atual.',
};

/** Frase para a pessoa a partir do erro do `api` (status + corpo.codigo). */
export function textoErroOs(err) {
  const codigo = err?.corpo?.codigo;
  if (codigo && FRASES[codigo]) return FRASES[codigo];
  return textoErroAtd(err);
}

/** 409 que pede reler a OS antes de qualquer outra coisa. */
export const pedeRelerOs = (err) => err?.status === 409 && ['versao', 'transicao_invalida', 'os_fechada', 'os_em_campo', 'ja_revisada'].includes(err?.corpo?.codigo);

/**
 * Conflito numa folha (o texto digitado fica): a frase diz o que mudou e se a
 * acao ainda vale. `atual` = a OS que o 409 `versao` devolveu (ou a relida).
 */
export function textoConflitoOs(atual, acao) {
  if (!atual) return FRASES.versao;
  const quem = atual.status ? `agora está "${rotuloStatusOs(atual.status)}"` : 'mudou';
  const versao = Number.isInteger(atual.versao) ? ` (versão ${atual.versao})` : '';
  const vale = acaoValeAinda(atual, acao);
  return vale
    ? `A OS mudou enquanto você escrevia: ${quem}${versao}. Seu texto continua aqui: confira e toque de novo.`
    : `A OS mudou enquanto você escrevia: ${quem}${versao}, e isto não vale mais para ela. Seu texto continua aqui.`;
}

// Status em que cada acao deixa a OS. Agendar/atribuir nao entram: reagendar
// para "agendada" de novo nao prova que a MINHA agenda foi a gravada.
const STATUS_DA_ACAO = { a_caminho: 'a_caminho', checkin: 'em_execucao', concluir: 'concluida', pendente: 'pendente', cancelar: 'cancelada' };
/**
 * 409 de versao em que a OS ja esta no status que a acao pedia (o toque
 * anterior gravou e a resposta se perdeu, ou outra pessoa fez o mesmo): e
 * sucesso, nao conflito.
 */
export const conflitoJaFeito = (atual, acao) => {
  if (acao === 'revisar_fotos') return Boolean(atual?.fotos_dispensadas && atual.fotos_dispensadas.revisar === false);
  return Boolean(atual?.status && STATUS_DA_ACAO[acao] && atual.status === STATUS_DA_ACAO[acao]);
};

/** A acao da folha ainda vale para a OS neste status? */
export function acaoValeAinda(os, acao) {
  if (acao === 'revisar_fotos') return precisaRevisar(os);
  if (['a_caminho', 'checkin', 'concluir', 'pendente'].includes(acao)) return acoesExecucao(os).includes(acao);
  if (acao === 'agendar' || acao === 'reagendar') return acoesDespacho(os).some((a) => a === 'agendar' || a === 'reagendar');
  if (acao === 'atribuir' || acao === 'cancelar') return acoesDespacho(os).includes(acao);
  return false;
}

/**
 * O GET de sonda respondeu erro: as OS existem aqui?
 *   'desligado' — 404 (OS_ENABLED desligada = `os_desligada`, ou backend sem a
 *                 rota), 503 (atendimento novo desligado) ou 403 `sem_permissao`
 *                 sem permissao nomeada (backend antigo com a porta: rota sem linha);
 *   'ligado'    — 400 (a rota existe e recusou o filtro, ex.: `pops_demais`) ou
 *                 403 com permissao nomeada (existe; falta a permissao daquela rota);
 *   'erro'      — rede/servidor: tenta de novo.
 */
export function classificarErroOs(e) {
  const s = e?.status;
  if (s === 404 || s === 503) return 'desligado';
  if (s === 403) return e?.corpo?.codigo === 'sem_permissao' && !e?.corpo?.permissao ? 'desligado' : 'ligado';
  if (s === 400) return 'ligado';
  return 'erro';
}

/** Rota de sonda pela permissao: a lista (1 item) ou a "Minhas OS". Sem nenhuma das tres: nao pergunta. */
export function urlSondaOs(pode) {
  if (pode('os.ver') || pode('os.despachar')) return '/api/atendimento/os?limite=1';
  if (pode('os.executar')) return '/api/atendimento/os/minhas';
  return null;
}
