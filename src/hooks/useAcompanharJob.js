// src/hooks/useAcompanharJob.js — segue um job de rede ate o estado final.
//
// A resposta do clique e 202 com o job em 'aceito': quem prova se funcionou e o
// backend, conferindo no SGP/OLT. Aqui so se pergunta a ele de 3 em 3 s, e so
// com a aba visivel (celular no bolso nao fica batendo no servidor). Para no
// estado final, em 404, depois de 5 falhas seguidas, ou em ~10 min.
//
// Quem usa monta com `key={job.id}`: um job por montagem, sem reset de estado.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { ehFinal } from '../utils/acoesRede';

export const PASSO_JOB_MS = 3000;
const MAX_FALHAS = 5;
const MAX_CONSULTAS = 200;

const visivel = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/**
 * inicial: o job do 202. base: '/api/rede/job/' ou '/api/fttx/job/'.
 * aoTerminar(job): uma vez, no estado final.
 * Devolve { job, segundos } (segundos desde a montagem, atualizado a cada consulta).
 */
export function useAcompanharJob(inicial, base, aoTerminar, passoMs = PASSO_JOB_MS) {
  const [estado, setEstado] = useState({ job: inicial || null, segundos: 0 });
  const fim = useRef(aoTerminar);
  const primeiro = useRef(inicial);
  useEffect(() => { fim.current = aoTerminar; }, [aoTerminar]);

  const id = inicial?.id;
  useEffect(() => {
    const job0 = primeiro.current;
    if (!id || !job0) return undefined;
    if (ehFinal(job0.estado)) { fim.current?.(job0); return undefined; }

    const inicio = Date.now();
    let vivo = true;
    let timer = null;
    let ocupado = false;
    let falhas = 0;
    let consultas = 0;

    const segundos = () => Math.round((Date.now() - inicio) / 1000);
    const terminar = (job) => {
      vivo = false;
      setEstado({ job, segundos: segundos() });
      fim.current?.(job);
    };
    const agendar = () => { if (vivo) timer = setTimeout(rodar, passoMs); };

    async function rodar() {
      timer = null;
      if (!vivo || !visivel()) return; // escondida: o visibilitychange retoma
      ocupado = true;
      consultas += 1;
      try {
        const r = await api.get(`${base}${encodeURIComponent(id)}`);
        if (!vivo) return;
        falhas = 0;
        const job = r?.job;
        if (job && ehFinal(job.estado)) { terminar(job); return; }
        setEstado({ job: job || job0, segundos: segundos() });
      } catch (e) {
        if (!vivo) return;
        falhas += 1;
        if (e?.status === 404 || falhas >= MAX_FALHAS) { terminar({ ...job0, estado: 'sem_resposta', mensagem: null }); return; }
      } finally {
        ocupado = false;
      }
      if (consultas >= MAX_CONSULTAS) { terminar({ ...job0, estado: 'sem_resposta', mensagem: null }); return; }
      agendar();
    }

    const aoMudarVisibilidade = () => { if (vivo && visivel() && !timer && !ocupado) rodar(); };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    agendar();
    return () => {
      vivo = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [id, base, passoMs]);

  return estado;
}
