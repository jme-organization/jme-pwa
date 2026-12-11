// src/pages/os.jsx — /painel/os: lista e agenda das ordens de servico (fatia E2).
//
// A OS nasce na ocorrencia (gaveta da ocorrencia, "Gerar OS"); aqui se
// despacha: filtra, ve a agenda da semana por tecnico, abre a gaveta `?os=<id>`
// para agendar, trocar equipe, cancelar e avisar o cliente. Filtros na URL (a
// URL e a verdade), POP do seletor do topo. OS desligada no servidor
// (404 `os_desligada`) ou backend antigo: a tela diz e para — as ocorrencias
// seguem funcionando. Sem `os.ver`: acesso negado, nunca tela em branco.
import React, { useCallback } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useEu, usePode } from '../contexts/AuthContext';
import { useOsEstado } from '../hooks/useOsEstado';
import { useListaOs } from '../hooks/useListaOs';
import { usePessoasOs } from '../hooks/useOs';
import { Spinner } from '../components/Spinner';
import { ListaOs } from '../components/os/ListaOs';
import { GavetaOs } from '../components/os/GavetaOs';
import { Vazio } from './atendimento';
import { consultaDaListaOs, escreverFiltrosOs, lerFiltrosOs, tecnicosConhecidos, urlSondaOs } from '../utils/os';

/** As telas de "nao da para usar aqui", iguais na lista e na Minhas OS. */
export function telaOsIndisponivel({ estado, tentar, semAcesso, tituloSemAcesso }) {
  if (estado === 'carregando') return <div className="page"><Spinner /></div>;
  if (estado === 'desligado') {
    return <Vazio emoji="🧰" titulo="As ordens de serviço ainda não estão ligadas." dica="As ocorrências seguem funcionando normalmente." />;
  }
  if (semAcesso) return <Vazio emoji="🔒" titulo={tituloSemAcesso} dica="Peça ao dono se precisar ver esta tela." />;
  if (estado === 'erro') {
    return (
      <div className="page a5-pagina">
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui falar com as ordens de serviço agora.</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={tentar}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  return null;
}

export function PageOs() {
  const eu = useEu();
  const pode = usePode();
  const estado = useOsEstado(eu?.backendAntigo ? null : urlSondaOs(pode));
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { pop = 'Todos' } = useOutletContext() || {};
  const filtros = lerFiltrosOs(params);
  const ve = pode('os.ver');
  const ligado = estado.estado === 'ligado';
  const lista = useListaOs(consultaDaListaOs(filtros, { pop, euId: eu?.id }), { ativo: ligado && ve });
  const pessoas = usePessoasOs(ligado && ve && pode('usuarios.gerenciar'));
  const tecnicos = tecnicosConhecidos({ pessoas, itens: lista.itens, eu, euExecuta: pode('os.executar') });

  const filtrar = useCallback((mudanca) => {
    setParams((p) => escreverFiltrosOs(p, mudanca), { replace: true, state: location.state });
  }, [setParams, location.state]);
  // Abrir empilha (o "voltar" do celular fecha a gaveta); fechar volta se fomos nos que empilhamos.
  const abrir = useCallback((id) => {
    setParams((p) => escreverFiltrosOs(p, { os: id }), { state: { osDoApp: true } });
  }, [setParams]);
  const fechar = useCallback(() => {
    if (location.state?.osDoApp) navigate(-1);
    else setParams((p) => escreverFiltrosOs(p, { os: '' }), { replace: true });
  }, [location.state, navigate, setParams]);

  const indisponivel = telaOsIndisponivel({ ...estado, semAcesso: !ve, tituloSemAcesso: 'A lista de OS não está no seu acesso.' });
  if (indisponivel) return indisponivel;

  return (
    <div className="page page-larga a5-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Ordens de serviço</h1>
          <div className="page-sub">Quem vai, quando e o que aconteceu em cada visita.</div>
        </div>
        <div className="page-acoes">
          {pode('os.executar') && <Link className="btn btn-fantasma ed-btn" to="/painel/minhas-os">Minhas OS</Link>}
          {pode('ocorrencia.ver') && <Link className="btn btn-fantasma ed-btn" to="/painel/atendimento">Ocorrências</Link>}
        </div>
      </div>

      <ListaOs filtros={filtros} pop={pop} eu={eu} tecnicos={tecnicos} aberta={filtros.os} onFiltrar={filtrar} onAbrir={abrir} lista={lista} />

      {filtros.os && (
        <GavetaOs id={filtros.os} eu={eu} pode={pode} pessoas={tecnicos} onFechar={fechar} onMudou={lista.trocar} />
      )}
    </div>
  );
}
