// src/hooks/useOsEstado.js — as ordens de servico (fatia E2) estao ligadas aqui?
//
// Nao ha rota de "config" da OS: a sonda e uma leitura barata que a pessoa ja
// pode fazer — a lista com 1 item (os.ver/os.despachar) ou a "Minhas OS"
// (so os.executar, o tecnico de campo). Com `OS_ENABLED` desligada o backend
// responde 404 `os_desligada` ANTES da porta de permissao, entao a resposta
// diz "desligado" para qualquer pessoa. Classificacao em utils/os.js
// (`classificarErroOs`). Independente do atendimento E1: o tecnico de campo
// nao le a config das ocorrencias e mesmo assim usa a Minhas OS.
//
//   'ligado' | 'desligado' | 'erro' | 'carregando'.
//
// UM fluxo so para o painel inteiro (menu, Ctrl+K, lista, Minhas OS, bloco da
// ocorrencia): a sonda mora num guardado de modulo por (sessao, rota), com no
// maximo UMA requisicao no ar, validade de 60 s e UM relogio de nova tentativa
// depois de erro (5 s, 10 s, 20 s... ate 1 min, contados juntos para todos os
// hooks montados). Voltar o foco para a janela e o SSE reconectar sondam de
// novo (respeitando os 60 s; com erro, na hora).
import { useCallback, useEffect, useState } from 'react';
import { api, getToken } from '../api/client';
import { aoReconectarSse } from './useSSEData';
import { esperaDaTentativa } from './useAtendimentoEstado';
import { classificarErroOs } from '../utils/os';

const VALIDADE_MS = 60 * 1000;
// chave -> { url, estado, quando, emVoo, falhas, timer }
const sondas = new Map();
const ouvintes = new Set();
let pararGlobais = null;

const avisarTodos = () => ouvintes.forEach((cb) => { try { cb(); } catch { /* um ouvinte nao derruba os outros */ } });

/** Sonda `chave` se precisar: guardado valido (e sem erro) nao pergunta de novo. */
function sondar(chave, url, { forcar = false, agora = Date.now() } = {}) {
  let s = sondas.get(chave);
  if (!s) { s = { url, estado: 'carregando', quando: 0, emVoo: null, falhas: 0, timer: null }; sondas.set(chave, s); }
  if (s.emVoo) return s.emVoo;
  const valido = s.estado !== 'carregando' && s.estado !== 'erro' && agora - s.quando < VALIDADE_MS;
  if (valido && !forcar) return Promise.resolve(s.estado);
  clearTimeout(s.timer);
  s.timer = null;
  s.emVoo = api.get(url)
    .then(() => 'ligado')
    .catch((e) => classificarErroOs(e))
    .then((estado) => {
      if (sondas.get(chave) !== s) return estado; // esquecido no meio (teste/sessao nova)
      s.emVoo = null;
      s.quando = Date.now();
      s.estado = estado;
      if (estado === 'erro') {
        s.falhas += 1;
        s.timer = setTimeout(() => { s.timer = null; sondar(chave, url, { forcar: true }); }, esperaDaTentativa(s.falhas));
      } else {
        s.falhas = 0;
      }
      avisarTodos();
      return estado;
    });
  return s.emVoo;
}

/** Foco na janela e SSE de volta: sonda tudo que esta em uso (erro na hora, o resto se venceu). */
function sondarTudo() {
  for (const [chave, s] of sondas) sondar(chave, s.url);
}

function ligarGlobais() {
  if (pararGlobais || typeof window === 'undefined') return;
  window.addEventListener('focus', sondarTudo);
  const pararSse = aoReconectarSse(sondarTudo);
  pararGlobais = () => { window.removeEventListener('focus', sondarTudo); pararSse(); pararGlobais = null; };
}

/** So para teste (e troca de sessao): esquece tudo, sem avisar ninguem. */
export function esquecerEstadoOs() {
  for (const s of sondas.values()) clearTimeout(s.timer);
  sondas.clear();
}

/**
 * { estado, tentar }. `url` = rota de sonda (`urlSondaOs(pode)`); null = a
 * pessoa nao tem nenhuma permissao de OS (nem pergunta: 'desligado').
 */
export function useOsEstado(url) {
  const chave = url ? `${getToken() || ''}|${url}` : null;
  const [, setVersao] = useState(0);

  useEffect(() => {
    if (!chave) return undefined;
    const cb = () => setVersao((n) => n + 1);
    ouvintes.add(cb);
    ligarGlobais();
    sondar(chave, url).then(cb);
    return () => {
      ouvintes.delete(cb);
      if (!ouvintes.size && pararGlobais) pararGlobais();
    };
  }, [chave, url]);

  const tentar = useCallback(() => { if (chave) sondar(chave, url, { forcar: true }); }, [chave, url]);

  if (!chave) return { estado: 'desligado', tentar };
  // Releitura (60 s vencidos, foco): o que ja estava decidido fica ate a resposta nova.
  const s = sondas.get(chave);
  return { estado: s ? s.estado : 'carregando', tentar };
}
