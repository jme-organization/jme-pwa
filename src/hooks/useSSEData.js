// src/hooks/useSSEData.js — uma unica conexao SSE para o painel inteiro.
//
// O backend manda dois tipos de evento no MESMO stream (/api/status-stream):
//   - evento sem nome  -> status do bot (online, botAtivo, situacaoRede, qrTs)
//   - evento "update"  -> "o recurso X mudou, rebusque"
// Antes o App.jsx abria uma EventSource so pro status e este hook abria outra
// pros recursos: duas conexoes por aba. Como o servidor corta em 3 conexoes por
// IP (sseService.maxPorIp), duas abas abertas ja levavam 429 e o painel parava
// de atualizar sozinho. Agora e uma conexao so, compartilhada.
import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api/client';

const API = import.meta.env.VITE_API_URL || '';
const DELAY_INICIAL = 5000;
const DELAY_MAX = 60000;
// Teto de espera do debounce: rajada continua nao pode adiar a rebusca pra sempre.
const MAX_WAIT_MS = 15000;

let _es = null;
let _timerReconexao = null;
let _delay = DELAY_INICIAL;
let _jaAbriu = false;            // true depois da 1a abertura: as proximas sao reconexao
const _porRecurso = new Map();   // recurso -> Set<callback>
const _deStatus = new Set();     // callback(status)
const _aoReconectar = new Set(); // callback() — so ouve, nao abre conexao

// Ticket do SSE (Fase C do backend). Com SSE_PUBLICO=false o stream so abre com
// `?t=<ticket>`: o EventSource nao manda header Authorization, entao o token
// nao chega la. O ticket vale 60s e uma vez so — por isso cada (re)conexao
// pede um novo. Quem liga e o AuthContext, lendo `flags.sse_publico` do
// /api/auth/eu; backend antigo ou SSE publico seguem o caminho de sempre.
let _comTicket = false;
let _pedindoTicket = false;

export function definirTicketSse(ligado) {
  _comTicket = Boolean(ligado);
}

function temAssinante() {
  if (_deStatus.size > 0) return true;
  for (const cbs of _porRecurso.values()) if (cbs.size > 0) return true;
  return false;
}

function agendarReconexao() {
  if (_timerReconexao || !temAssinante()) return;
  _timerReconexao = setTimeout(() => {
    _timerReconexao = null;
    _delay = Math.min(_delay * 2, DELAY_MAX);
    conectar();
  }, _delay);
}

function conectar() {
  if (_es || _pedindoTicket || !temAssinante()) return;
  if (!_comTicket) { abrir(API + '/api/status-stream'); return; }

  _pedindoTicket = true;
  api.post('/api/auth/ticket-sse')
    .then((r) => {
      _pedindoTicket = false;
      if (_es || !temAssinante()) return;
      if (!r?.ticket) throw new Error('sem ticket');
      abrir(`${API}/api/status-stream?t=${encodeURIComponent(r.ticket)}`);
    })
    .catch(() => {
      _pedindoTicket = false;
      agendarReconexao();
    });
}

function abrir(url) {
  _es = new EventSource(url);

  _es.addEventListener('open', () => {
    _delay = DELAY_INICIAL;
    // Reconexao: eventos emitidos enquanto o stream estava fora se perderam.
    // Rebusca uma vez cada tela assinante (callback unico, mesmo em varios recursos).
    if (_jaAbriu) {
      const unicos = new Set();
      _porRecurso.forEach(cbs => cbs.forEach(cb => unicos.add(cb)));
      unicos.forEach(cb => { try { cb(); } catch (_) { /* uma tela nao derruba as outras */ } });
      _aoReconectar.forEach(cb => { try { cb(); } catch { /* idem */ } });
    }
    _jaAbriu = true;
  });

  // status do bot
  _es.onmessage = (e) => {
    try {
      const status = JSON.parse(e.data);
      _deStatus.forEach(cb => cb(status));
    } catch (_) { /* pacote parcial: ignora */ }
  };

  // "recurso mudou"
  _es.addEventListener('update', (e) => {
    try {
      const { recurso } = JSON.parse(e.data);
      _porRecurso.get(recurso)?.forEach(cb => cb());
    } catch (_) { /* idem */ }
  });

  // Com ticket, a reconexao passa por conectar() e pede ticket novo (o usado
  // nao vale de novo).
  _es.onerror = () => {
    fecharConexao();
    agendarReconexao();
  };
}

function fecharConexao() {
  if (!_es) return;
  try { _es.close(); } catch (_) { /* ja fechada */ }
  _es = null;
}

function revisar() {
  if (temAssinante()) {
    conectar();
  } else {
    if (_timerReconexao) { clearTimeout(_timerReconexao); _timerReconexao = null; }
    fecharConexao();
    _jaAbriu = false;
  }
}

function assinarRecurso(recurso, cb) {
  if (!_porRecurso.has(recurso)) _porRecurso.set(recurso, new Set());
  _porRecurso.get(recurso).add(cb);
  revisar();
  return () => {
    const cbs = _porRecurso.get(recurso);
    cbs?.delete(cb);
    if (cbs && cbs.size === 0) _porRecurso.delete(recurso);
    revisar();
  };
}

function assinarStatus(cb) {
  _deStatus.add(cb);
  revisar();
  return () => { _deStatus.delete(cb); revisar(); };
}

// Status do bot em tempo real. O polling de 30s continua como rede de seguranca
// (/api/status nao toca o Firestore: le variavel em memoria, custo zero).
export function useStatusBot() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let vivo = true;

    const buscar = async () => {
      try {
        const r = await fetch(API + '/api/status');
        if (r.ok && vivo) setStatus(await r.json());
      } catch (_) { /* offline: mantem o ultimo status conhecido */ }
    };

    buscar();
    const timer = setInterval(buscar, 30000);
    const cancelar = assinarStatus(s => { if (vivo) setStatus(s); });

    return () => { vivo = false; clearInterval(timer); cancelar(); };
  }, []);

  return status;
}

// Avisa quando o stream volta depois de cair (o servidor estava fora). Nao
// conta como assinante: nao abre conexao sozinho, so pega carona na que existe.
export function aoReconectarSse(cb) {
  _aoReconectar.add(cb);
  return () => { _aoReconectar.delete(cb); };
}

// "O recurso X mudou": chama `aoMudar` com debounce (trailing, com teto
// `maxEsperaMs` desde o 1o evento da rajada). Para telas que nao cabem no
// useSSEData — lista com cursor (a fila de ocorrencias), gaveta que rele um
// registro. Tambem dispara na reconexao do stream (eventos perdidos enquanto
// estava fora), pelo mesmo caminho do useSSEData.
export function useAoMudarRecurso(recurso, aoMudar, { debounceMs = 0, maxEsperaMs = MAX_WAIT_MS, ativo = true } = {}) {
  const cbRef = useRef(aoMudar);
  useEffect(() => { cbRef.current = aoMudar; }, [aoMudar]);
  useEffect(() => {
    if (!ativo || !recurso) return undefined;
    let timer = null;
    let inicio = 0;
    const disparar = () => { timer = null; inicio = 0; cbRef.current?.(); };
    const aoEvento = debounceMs > 0
      ? () => {
        const agora = Date.now();
        if (!inicio) inicio = agora;
        clearTimeout(timer);
        timer = setTimeout(disparar, Math.min(debounceMs, Math.max(0, maxEsperaMs - (agora - inicio))));
      }
      : disparar;
    const cancelar = assinarRecurso(recurso, aoEvento);
    return () => { clearTimeout(timer); cancelar(); };
  }, [recurso, debounceMs, maxEsperaMs, ativo]);
}

// `recurso` aceita um nome ou uma lista deles: ha telas (a de alertas, por
// exemplo) cujo conteudo muda quando QUALQUER um de varios recursos muda, e o
// backend nunca emite um evento proprio pra elas.
//
// Opcoes:
//  - `debounceMs`: rebusca disparada por SSE espera esse tempo sem evento novo
//    (trailing). Uma rajada de eventos (baixa em lote, mensagens chegando) vira
//    UMA requisicao, em vez de uma por evento. A carga inicial nao espera.
//  - `intervaloMs`: rede de seguranca pra escrita que o backend nao anuncia por
//    SSE (rebusca periodica, alem dos eventos).
//  - `intervaloSoVisivel`: o intervalo so rebusca com a aba visivel; escondida,
//    quem avisa e o SSE (e a reconexao rebusca).
export function useSSEData(url, recurso, { debounceMs = 0, intervaloMs = 0, intervaloSoVisivel = false } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const montadoRef = useRef(true);
  const loadRef = useRef(null);

  const load = useCallback(async () => {
    if (!montadoRef.current) return;
    try {
      setLoading(true);
      const json = await api.get(url);
      if (montadoRef.current) {
        setData(json);
        setError(null);
      }
    } catch (e) {
      if (montadoRef.current) setError(e.message);
    } finally {
      if (montadoRef.current) setLoading(false);
    }
  }, [url]);

  loadRef.current = load;
  const loadEstavel = useCallback(() => loadRef.current?.(), []);

  // Array vira string estavel pra nao reassinar a cada render.
  const chaveRecurso = Array.isArray(recurso) ? recurso.join(',') : (recurso || '');

  useEffect(() => {
    montadoRef.current = true;
    loadEstavel();
    let timerEvento = null;
    let inicioRajada = 0;   // quando chegou o 1o evento da rajada atual
    const disparar = () => { timerEvento = null; inicioRajada = 0; loadEstavel(); };
    const aoEvento = debounceMs > 0
      ? () => {
        const agora = Date.now();
        if (!inicioRajada) inicioRajada = agora;
        clearTimeout(timerEvento);
        // maxWait: espera o debounce, mas nunca alem de MAX_WAIT_MS desde o 1o evento.
        const restante = Math.max(0, MAX_WAIT_MS - (agora - inicioRajada));
        timerEvento = setTimeout(disparar, Math.min(debounceMs, restante));
      }
      : loadEstavel;
    const cancelamentos = chaveRecurso
      ? chaveRecurso.split(',').map(r => assinarRecurso(r, aoEvento))
      : [];
    const aoIntervalo = () => {
      if (intervaloSoVisivel && document.visibilityState !== 'visible') return;
      loadEstavel();
    };
    const timerIntervalo = intervaloMs > 0 ? setInterval(aoIntervalo, intervaloMs) : null;
    return () => {
      montadoRef.current = false;
      clearTimeout(timerEvento);
      if (timerIntervalo) clearInterval(timerIntervalo);
      cancelamentos.forEach(cancelar => cancelar());
    };
    // `url` entra aqui de proposito: tela que troca a URL (filtro na query)
    // precisa rebuscar, e o loadEstavel sozinho nunca muda.
  }, [url, chaveRecurso, loadEstavel, debounceMs, intervaloMs, intervaloSoVisivel]);

  return { data, loading, error, refetch: load };
}
