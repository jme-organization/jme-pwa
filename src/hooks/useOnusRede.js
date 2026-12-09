// src/hooks/useOnusRede.js — dados e operacoes das ONUs da tela Rede.
//
// Saiu da antiga tela /onus (pages/onus.jsx) quando a Rede virou tela unica
// (08/12/2026). Dois hooks:
//   - useListaOnus: a lista paginada no servidor (/api/fttx/onus?pagina=).
//   - useOperacoesOnu: status da integracao, reiniciar/desautorizar/autorizar e
//     o acompanhamento dos jobs (o resultado NAO vem na resposta do clique: o
//     SGP demora e responde 404 mesmo quando funcionou).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { novaChave, textoDoErro } from '../utils/acoesRede';
import { urlOnus } from '../utils/onus';

// Enquanto houver job em andamento, o painel pergunta como foi. Nao e polling
// do SGP: e do nosso backend, que ja tem a resposta guardada.
const PASSO_JOB_MS = 5000;
export const EM_ANDAMENTO = ['aceito', 'enviado'];

// Quantas vezes reler esperando os nomes dos clientes chegarem. Tem teto porque
// "carregando" nao significa so "ainda vem": se o SGP estiver recusando, o
// indice nunca monta e uma releitura a cada 8s viraria marretada eterna nele.
const MAX_ESPERAS_INDICE = 4;

/**
 * Lista paginada. `filtros` = { pagina, busca, sinal, ordem }. So a resposta do
 * pedido mais novo vale (filtro trocado rapido nao volta atras).
 */
export function useListaOnus(filtros, ligado = true) {
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState(null);
  const esperasIndice = useRef(0);
  const pedidoRef = useRef(0);
  const chave = urlOnus(filtros);
  const chaveRef = useRef(chave);
  chaveRef.current = chave;

  const carregar = useCallback(async (fresco = false) => {
    const pedido = ++pedidoRef.current;
    setAtualizando(true);
    setErro(null);
    try {
      // 30s: a primeira carga do dia inclui montar o indice de nomes no backend.
      const url = fresco ? `${chaveRef.current}&fresco=1` : chaveRef.current;
      const r = await api.get(url, 30000);
      if (pedido !== pedidoRef.current) return;
      // Backend antigo (sem `paginas`) devolve a lista inteira numa pagina so.
      setDados(r?.paginas ? r : { ...r, onus: r?.onus || [], pagina: 1, paginas: 1, total: r?.onus?.length ?? 0 });
    } catch (e) {
      if (pedido !== pedidoRef.current) return;
      setErro(e.message);
      setDados(atual => (atual ? { ...atual, onus: [], total: 0, paginas: 1 } : atual));
    } finally {
      if (pedido === pedidoRef.current) {
        setAtualizando(false);
        setCarregando(false);
      }
    }
  }, []);

  useEffect(() => { if (ligado) carregar(false); }, [carregar, chave, ligado]);

  // Os nomes chegam ~30s depois no primeiro acesso (o backend monta o indice
  // em segundo plano): uma releitura resolve, com teto.
  useEffect(() => {
    if (!dados?.resumo?.carregando) { esperasIndice.current = 0; return undefined; }
    if (esperasIndice.current >= MAX_ESPERAS_INDICE) return undefined;
    const t = setTimeout(() => { esperasIndice.current += 1; carregar(true); }, 8000);
    return () => clearTimeout(t);
  }, [dados, carregar]);

  return { dados, carregando, atualizando, erro, recarregar: carregar };
}

/**
 * Status da integracao + operacoes. `aoMudarLista` e chamado quando um job de
 * desautorizar termina confirmado (a ONU sai da lista).
 */
export function useOperacoesOnu(aoMudarLista) {
  const [status, setStatus] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [erro, setErro] = useState(null);
  const aoMudar = useRef(aoMudarLista);
  aoMudar.current = aoMudarLista;

  useEffect(() => {
    api.get('/api/fttx/status').then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    if (!jobs.some(j => EM_ANDAMENTO.includes(j.estado))) return undefined;
    const t = setInterval(async () => {
      const pendentes = jobs.filter(j => EM_ANDAMENTO.includes(j.estado));
      const novos = await Promise.all(pendentes.map(j =>
        api.get(`/api/fttx/job/${j.id}`).then(r => r.job).catch(() => null)
      ));
      setJobs(atual => atual.map(j => novos.find(n => n && n.id === j.id) || j));
      if (novos.some(n => n && n.estado === 'confirmado' && n.comando === 'desautorizar')) aoMudar.current?.();
    }, PASSO_JOB_MS);
    return () => clearInterval(t);
  }, [jobs]);

  const guardarJob = (job) => setJobs(atual => [job, ...atual.filter(j => j.id !== job.id)].slice(0, 10));

  // `motivo` vai sempre (obrigatorio no desautorizar no backend da fase D).
  // `chave` vem da confirmacao aberta: uma por abertura, reusada so no retry.
  const operar = async (comando, onu, confirmacao, motivo = '', chave = novaChave()) => {
    setErro(null);
    try {
      const r = await api.post('/api/fttx/operacao', {
        comando,
        onuId: onu.id,
        phyAddr: onu.phy_addr,
        confirmacao,
        motivo: String(motivo || '').trim(),
        chave,
      }, 30000);
      guardarJob(r.job);
      return { ok: true };
    } catch (e) {
      setErro(textoDoErro(e));
      return { ok: false, codigo: e?.corpo?.codigo || null };
    }
  };

  const autorizar = async (dados) => {
    setErro(null);
    try {
      const r = await api.post('/api/fttx/autorizar', { ...dados, chave: dados.chave || novaChave() }, 30000);
      guardarJob(r.job);
      return { ok: true };
    } catch (e) {
      setErro(textoDoErro(e));
      return { ok: false, codigo: e?.corpo?.codigo || null };
    }
  };

  return {
    status,
    escritaHabilitada: Boolean(status?.escritaHabilitada),
    jobs,
    ocupado: jobs.some(j => EM_ANDAMENTO.includes(j.estado)),
    erro,
    limparErro: () => setErro(null),
    operar,
    autorizar,
  };
}
