// src/pages/minhasOs.jsx — /painel/minhas-os: as OS do tecnico hoje, no celular.
//
// Uma coluna, um cartao por OS (`.a5-lista`/`.a5-item`), na ordem do trabalho:
// a que esta em execucao, a caminho, depois o horario do dia. Cada cartao tem o
// que o tecnico precisa sem abrir nada: cliente, janela, endereco com "Abrir no
// mapa" (link, sem API paga), "Ligar", o problema relatado, e os botoes grandes
// (48px, largura cheia, um por linha) do proximo passo. "Detalhes" abre a
// gaveta com a linha do tempo, comentario e o aviso ao cliente. Sem dinheiro.
// Nada aqui anima (botao de uso repetido). Atualiza pelo SSE (`os`), nunca por
// timer; a escrita troca o cartao na hora pela versao que o servidor devolveu.
// A OS concluida aqui fica na tela com a oferta de encerrar a ocorrencia ate a
// pessoa tocar em "Tirar da lista" ou passarem 5 min — a releitura do servidor
// (que ja nao a manda) nao some com ela.
import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useEu, usePode } from '../contexts/AuthContext';
import { useOsEstado } from '../hooks/useOsEstado';
import { useAoMudarRecurso } from '../hooks/useSSEData';
import { Spinner } from '../components/Spinner';
import { AcoesExecucaoOs } from '../components/os/AcoesExecucaoOs';
import { AvisoConcluida, DadosDaOs, GavetaOs } from '../components/os/GavetaOs';
import { useEscreverOs } from '../components/os/comum';
import { telaOsIndisponivel } from './os';
import { classePrioridade, rotuloPrioridade, trocarOcorrencia } from '../utils/atendimento';
import {
  CONCLUIDA_NA_TELA_MS, classeStatusOs, clienteDaOs, diaMes, escreverFiltrosOs, juntarConcluidas, rotuloAgenda, rotuloStatusOs, tecnicosConhecidos, textoErroOs, urlSondaOs,
} from '../utils/os';

const ESPERA_SSE_MS = 30000;

function useMinhas(ativo) {
  const [lido, setLido] = useState({ carregando: true, dados: null, erro: null });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    api.get('/api/atendimento/os/minhas')
      .then((r) => { if (vivo) setLido({ carregando: false, dados: r, erro: null }); })
      .catch((e) => { if (vivo) setLido((a) => ({ carregando: false, dados: a.dados, erro: e })); });
    return () => { vivo = false; };
  }, [ativo, rodada]);
  const reler = useCallback(() => setRodada((n) => n + 1), []);
  useAoMudarRecurso('os', reler, { debounceMs: ESPERA_SSE_MS, maxEsperaMs: ESPERA_SSE_MS, ativo });
  const trocar = useCallback((os) => {
    setLido((a) => (a.dados ? { ...a, dados: { ...a.dados, itens: trocarOcorrencia(a.dados.itens, os) } } : a));
  }, []);
  return { ...lido, reler, trocar };
}

function CartaoMinha({ os, hoje, podeEncerrar, resultado, onDetalhes, onMudou, onConcluida, onDispensar }) {
  const { escrever, ocupado } = useEscreverOs({ onMudou, reler: null });
  const titulo = `${clienteDaOs(os)} — ${rotuloAgenda(os.agenda, hoje)}`;
  return (
    <li className="a5-item" aria-label={titulo}>
      <div className="a5-item-cab">
        <div className="a5-item-texto">
          <span className="a5-item-titulo">{rotuloAgenda(os.agenda, hoje)}</span>
          <span className="a5-item-desc">{clienteDaOs(os)}</span>
        </div>
        <span className="a5-item-meta">
          <span className={classeStatusOs(os.status)}>{rotuloStatusOs(os.status)}</span>
          {os.atrasada && <span className="badge badge-st-cancelado">Atrasada</span>}
          {os.prioridade && os.prioridade !== 'normal' && <span className={classePrioridade(os.prioridade)}>{rotuloPrioridade(os.prioridade)}</span>}
        </span>
      </div>
      <span className="a5-item-meta"><span className="cli-mono">{os.numero || '—'}</span>{os.tecnico_nome && <span>Técnico: {os.tecnico_nome}</span>}</span>
      <DadosDaOs os={os} />
      <AvisoConcluida resultado={resultado} podeEncerrar={podeEncerrar} />
      <AcoesExecucaoOs os={os} escrever={escrever} ocupado={ocupado} fixa onConcluida={(r) => onConcluida(os, r)} onMudou={onMudou} />
      <div className="ed-pe">
        {resultado && <button type="button" className="btn btn-fantasma ed-btn" onClick={() => onDispensar(os.id)}>Tirar da lista</button>}
        <button type="button" className="btn btn-fantasma ed-btn" onClick={() => onDetalhes(os.id)}>Detalhes, comentário e aviso</button>
      </div>
    </li>
  );
}

export function PageMinhasOs() {
  const eu = useEu();
  const pode = usePode();
  const estado = useOsEstado(eu?.backendAntigo ? null : urlSondaOs(pode));
  const executa = pode('os.executar');
  const ligado = estado.estado === 'ligado';
  const minhas = useMinhas(ligado && executa);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const aberta = params.get('os') || '';
  // Concluidas aqui: [{ os, resultado, ate }] (some ao dispensar ou em 5 min).
  const [concluidas, setConcluidas] = useState([]);
  const registrarConcluida = useCallback((os, r) => {
    setConcluidas((l) => [...l.filter((c) => c.os.id !== os.id), { os: { ...os, ...(r?.os || {}) }, resultado: r, ate: Date.now() + CONCLUIDA_NA_TELA_MS }]);
  }, []);
  const [dispensadas, setDispensadas] = useState(() => new Set());
  const dispensar = useCallback((id) => {
    setConcluidas((l) => l.filter((c) => c.os.id !== id));
    setDispensadas((d) => new Set(d).add(id));
  }, []);
  useEffect(() => {
    if (!concluidas.length) return undefined;
    const proxima = Math.min(...concluidas.map((c) => c.ate));
    const timer = setTimeout(() => setConcluidas((l) => l.filter((c) => c.ate > Date.now())), Math.max(0, proxima - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [concluidas]);

  const abrir = useCallback((id) => setParams((p) => escreverFiltrosOs(p, { os: id }), { state: { osDoApp: true } }), [setParams]);
  const fechar = useCallback(() => {
    if (location.state?.osDoApp) navigate(-1);
    else setParams((p) => escreverFiltrosOs(p, { os: '' }), { replace: true });
  }, [location.state, navigate, setParams]);

  const indisponivel = telaOsIndisponivel({ ...estado, semAcesso: !executa, tituloSemAcesso: 'A Minhas OS é de quem executa ordens de serviço.' });
  if (indisponivel) return indisponivel;

  const hoje = minhas.dados?.hoje;
  const itens = juntarConcluidas(minhas.dados?.itens, concluidas, Date.now(), dispensadas);
  const abertas = itens.filter((o) => o.em_aberto !== false && !concluidas.some((c) => c.os.id === o.id));
  const resultadoDe = (id) => concluidas.find((c) => c.os.id === id)?.resultado || null;
  return (
    <div className="page a5-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Minhas OS</h1>
          <div className="page-sub">
            {hoje ? `Hoje, ${diaMes(hoje)}` : 'Hoje'}{minhas.dados ? ` · ${abertas.length} ${abertas.length === 1 ? 'visita' : 'visitas'}` : ''}
          </div>
        </div>
      </div>

      {minhas.carregando && <Spinner />}
      {!minhas.carregando && minhas.erro && (
        <div className="aviso aviso-erro mb-2" role="alert">
          <span className="aviso-corpo">Não consegui ler suas OS. {textoErroOs(minhas.erro)}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={minhas.reler}>Tentar de novo</button>
        </div>
      )}
      {!minhas.carregando && minhas.dados && itens.length === 0 && (
        <div className="vazio">
          <div className="vazio-emoji">✅</div>
          <div>Nenhuma OS para você hoje.</div>
          <div className="vazio-dica">Quando o escritório agendar uma visita sua, ela aparece aqui.</div>
        </div>
      )}
      {itens.length > 0 && (
        <ul className="a5-lista" aria-label="Minhas OS, na ordem do trabalho">
          {itens.map((os) => (
            <CartaoMinha key={os.id} os={os} hoje={hoje} podeEncerrar={pode('ocorrencia.gerenciar')} resultado={resultadoDe(os.id)}
              onDetalhes={abrir} onMudou={minhas.trocar} onConcluida={registrarConcluida} onDispensar={dispensar} />
          ))}
        </ul>
      )}
      {minhas.dados?.cortado && <p className="cli-nota">Mostrando as 100 primeiras. Conclua algumas para ver o resto.</p>}

      {aberta && <GavetaOs id={aberta} eu={eu} pode={pode} pessoas={tecnicosConhecidos({ itens, eu, euExecuta: executa })} onFechar={fechar} onMudou={minhas.trocar} />}
    </div>
  );
}
