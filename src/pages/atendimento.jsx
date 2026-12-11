// src/pages/atendimento.jsx — /painel/atendimento: fila de ocorrencias (fatia E1).
//
// Toda reclamacao vira ocorrencia com protocolo. Esta tela e a fila: filtros na
// URL (a URL e a verdade), POP do seletor do topo, gaveta `?oc=<id>`.
//
// Atendimento desligado (503) ou backend antigo (404): a tela diz isso e para;
// os chamados antigos (/chamados) continuam sendo o caminho. Sem
// `ocorrencia.ver` (ou 403 na config): aviso de acesso negado, nunca tela em
// branco. Os cadastros (setores, tipos, prazos) ficam em
// /painel/atendimento/config, so para acesso total.
import React, { useCallback } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { FiSettings } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useAtendimentoEstado } from '../hooks/useAtendimentoEstado';
import { useFilaOcorrencias } from '../hooks/useFilaOcorrencias';
import { Spinner } from '../components/Spinner';
import { FilaOcorrencias } from '../components/atendimento/FilaOcorrencias';
import { GavetaOcorrencia } from '../components/atendimento/GavetaOcorrencia';
import { BotaoAbrirOcorrencia } from '../components/atendimento/BotaoAbrirOcorrencia';
import { usePessoasAtendimento } from '../components/atendimento/AcoesOcorrencia';
import { consultaDaFila, escreverFiltrosFila, lerFiltrosFila } from '../utils/atendimento';

export function Vazio({ emoji, titulo, dica }) {
  return (
    <div className="page">
      <div className="vazio">
        <div className="vazio-emoji">{emoji}</div>
        <div>{titulo}</div>
        <div className="vazio-dica">{dica}</div>
      </div>
    </div>
  );
}

/** As tres telas de "nao da para usar aqui", iguais na fila e na configuracao. */
export function telaIndisponivel({ atd, semAcesso, tituloSemAcesso }) {
  if (atd.estado === 'carregando') return <div className="page"><Spinner /></div>;
  if (atd.estado === 'desligado') {
    return <Vazio emoji="📋" titulo="O atendimento novo ainda não está ligado." dica="Enquanto isso, os chamados seguem na tela Chamados." />;
  }
  if (atd.estado === 'sem_acesso' || semAcesso) {
    return <Vazio emoji="🔒" titulo={tituloSemAcesso} dica="Peça ao dono se precisar ver esta tela." />;
  }
  if (atd.estado === 'erro') {
    return (
      <div className="page a5-pagina">
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui falar com o atendimento agora.</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={atd.tentar}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  return null;
}

export function PageAtendimento() {
  const eu = useEu();
  const pode = usePode();
  const atd = useAtendimentoEstado(!eu?.backendAntigo);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { pop = 'Todos' } = useOutletContext() || {};
  const filtros = lerFiltrosFila(params);
  const veFila = pode('ocorrencia.ver');
  const ligado = atd.estado === 'ligado';
  const fila = useFilaOcorrencias(consultaDaFila(filtros, { pop, euId: eu?.id }), { ativo: ligado && veFila });
  const pessoas = usePessoasAtendimento(ligado && veFila && pode('usuarios.gerenciar'));

  const filtrar = useCallback((mudanca) => {
    setParams((p) => escreverFiltrosFila(p, mudanca), { replace: true, state: location.state });
  }, [setParams, location.state]);
  // Abrir empilha (o "voltar" do celular fecha a gaveta); fechar volta se fomos nos que empilhamos.
  const abrir = useCallback((id) => {
    setParams((p) => escreverFiltrosFila(p, { oc: id }), { state: { ocDoApp: true } });
  }, [setParams]);
  const fechar = useCallback(() => {
    if (location.state?.ocDoApp) navigate(-1);
    else setParams((p) => escreverFiltrosFila(p, { oc: '' }), { replace: true });
  }, [location.state, navigate, setParams]);

  const indisponivel = telaIndisponivel({ atd, semAcesso: !veFila, tituloSemAcesso: 'A fila de ocorrências não está no seu acesso.' });
  if (indisponivel) return indisponivel;

  return (
    <div className="page page-larga a5-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Ocorrências</h1>
          <div className="page-sub">Cada reclamação com protocolo, prazo e quem está cuidando.</div>
        </div>
        <div className="page-acoes">
          {pode('atendimento.configurar') && (
            <Link className="btn btn-fantasma ed-btn" to="/painel/atendimento/config"><FiSettings aria-hidden="true" /> Configurações</Link>
          )}
          <BotaoAbrirOcorrencia fixa className="btn btn-primario ed-btn" onCriada={fila.recarregar} />
        </div>
      </div>

      <FilaOcorrencias
        config={atd.config}
        filtros={filtros}
        pop={pop}
        eu={eu}
        pessoas={pessoas}
        aberta={filtros.oc}
        onFiltrar={filtrar}
        onAbrir={abrir}
        fila={fila}
      />

      {filtros.oc && (
        <GavetaOcorrencia id={filtros.oc} config={atd.config} eu={eu} pode={pode} onFechar={fechar} onMudou={fila.trocar} />
      )}
    </div>
  );
}
