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
//   'ligado' | 'desligado' | 'erro' (tenta de novo sozinho: 5 s, 10 s, 20 s...
//   ate 1 min, ao voltar o foco e quando o SSE reconecta) | 'carregando'.
//
// Uma leitura serve menu, Ctrl+K, a lista, a Minhas OS e a gaveta da
// ocorrencia: guardada 60 s POR SESSAO (chave = token + rota de sonda).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, getToken } from '../api/client';
import { aoReconectarSse } from './useSSEData';
import { esperaDaTentativa } from './useAtendimentoEstado';
import { classificarErroOs } from '../utils/os';

const VALIDADE_MS = 60 * 1000;
let memo = null; // { chave, quando, promessa }

export function lerEstadoOs(url, { agora = Date.now(), forcar = false } = {}) {
  const chave = `${getToken() || ''}|${url}`;
  if (!forcar && memo && memo.chave === chave && agora - memo.quando < VALIDADE_MS) return memo.promessa;
  const promessa = api.get(url)
    .then(() => 'ligado')
    .catch((e) => {
      const estado = classificarErroOs(e);
      if (estado === 'erro' && memo?.promessa === promessa) memo = null; // erro de rede nao fica guardado
      return estado;
    });
  memo = { chave, quando: agora, promessa };
  return promessa;
}

/** So para teste. */
export function esquecerEstadoOs() { memo = null; }

/**
 * { estado, tentar }. `url` = rota de sonda (`urlSondaOs(pode)`); null = a
 * pessoa nao tem nenhuma permissao de OS (nem pergunta: 'desligado').
 */
export function useOsEstado(url) {
  const [leitura, setLeitura] = useState({ chave: null, estado: 'carregando' });
  const [rodada, setRodada] = useState(0);
  const forcar = useRef(false);
  const falhas = useRef(0);
  const sessao = getToken() || '';
  const chave = url ? `${sessao}|${url}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    const comForca = forcar.current;
    forcar.current = false;
    lerEstadoOs(url, { forcar: comForca }).then((estado) => { if (vivo) setLeitura({ chave, estado }); });
    return () => { vivo = false; };
  }, [chave, url]);

  const tentar = useCallback(() => { forcar.current = true; setRodada((n) => n + 1); }, []);
  const reler = useCallback(() => setRodada((n) => n + 1), []);

  const atual = leitura.chave === chave;
  const comErro = Boolean(url && atual && leitura.estado === 'erro');
  useEffect(() => {
    if (!comErro) { if (atual) falhas.current = 0; return undefined; }
    falhas.current += 1;
    const timer = setTimeout(reler, esperaDaTentativa(falhas.current));
    const aoFoco = () => reler();
    window.addEventListener('focus', aoFoco);
    const parar = aoReconectarSse(reler);
    return () => { clearTimeout(timer); window.removeEventListener('focus', aoFoco); parar(); };
  }, [comErro, atual, chave, reler]);

  if (!url) return { estado: 'desligado', tentar };
  if (!atual) {
    // Releitura da mesma sessao: o que estava ligado fica ate a resposta nova chegar.
    const mesma = leitura.chave && leitura.chave.split('#')[0] === `${sessao}|${url}`;
    if (mesma && leitura.estado === 'ligado') return { estado: 'ligado', tentar };
    return { estado: 'carregando', tentar };
  }
  return { estado: leitura.estado, tentar };
}
