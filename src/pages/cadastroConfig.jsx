// src/pages/cadastroConfig.jsx — /painel/cadastro/config: "Cadastro · Configurações" (fatia A5).
//
// Tres abas, cada uma pela permissao que o backend pede para escrever nela:
//   Lista negra    so acesso total (o handler exige, alem de cliente.remover)
//   Vencimentos    plano.editar
//   Fidelidades    plano.editar
// `?aba=` guarda a escolha (a URL e a verdade). Cadastro desligado (503) ou backend
// antigo (404): a tela diz isso e para.
import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useCadastroEstado } from '../hooks/useCadastroEstado';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { Spinner } from '../components/Spinner';
import { ListaNegra } from '../components/cadastroA5/ListaNegra';
import { Vencimentos, Fidelidades } from '../components/cadastroA5/Ofertados';
import { PERM_OFERTADOS, PERM_FINANCEIRO_VER } from '../utils/cadastroA5';

const ID_ABAS = 'cadcfg';

/** Abas que a pessoa ve (conforto: quem barra e o backend). */
export function abasConfig({ acessoTotal = false, pode = () => false } = {}) {
  const abas = [];
  if (acessoTotal) abas.push({ valor: 'lista-negra', rotulo: 'Lista negra' });
  if (acessoTotal || pode(PERM_OFERTADOS)) {
    abas.push({ valor: 'vencimentos', rotulo: 'Vencimentos' });
    abas.push({ valor: 'fidelidades', rotulo: 'Fidelidades' });
  }
  return abas;
}

function Vazio({ emoji, titulo, dica }) {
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

export function PageCadastroConfig() {
  const eu = useEu();
  const pode = usePode();
  const cad = useCadastroEstado(!eu?.backendAntigo);
  const [params, setParams] = useSearchParams();
  const acessoTotal = Boolean(eu?.acesso_total);
  const abas = abasConfig({ acessoTotal, pode });
  const pedida = params.get('aba');
  const aba = abas.some((a) => a.valor === pedida) ? pedida : abas[0]?.valor;

  if (cad.estado === 'carregando') return <div className="page"><Spinner /></div>;
  if (cad.estado === 'desligado') {
    return <Vazio emoji="🗂️" titulo="O cadastro próprio ainda não está ligado." dica="Enquanto isso, o cadastro segue no SGP." />;
  }
  if (cad.estado === 'sem_acesso' || !abas.length) {
    return <Vazio emoji="🔒" titulo="As configurações do cadastro não estão no seu acesso." dica="Lista negra é do dono e do administrador; vencimentos e fidelidades pedem “editar planos”." />;
  }
  if (cad.estado === 'erro') {
    return (
      <div className="page">
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui falar com o cadastro agora.</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={cad.tentar}>Tentar de novo</button>
        </div>
      </div>
    );
  }

  const escolher = (v) => setParams((p) => { const n = new URLSearchParams(p); n.set('aba', v); return n; }, { replace: true });

  return (
    <div className="page a5-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Cadastro · Configurações</h1>
          <div className="page-sub">Quem não pode ganhar cadastro, e os dias e fidelidades que o cadastro novo oferece.</div>
        </div>
        <div className="page-acoes">
          <Link className="btn btn-fantasma ed-btn a5-voltar" to="/painel/cadastro"><FiArrowLeft aria-hidden="true" /> Pendências do cadastro</Link>
        </div>
      </div>

      <Abas
        rotulo="Configurações do cadastro" opcoes={abas} valor={aba} onEscolher={escolher}
        idBase={ID_ABAS} className="cli-abas-status mb-3" classeAba="cli-aba-st"
      />

      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, aba)}>
        {aba === 'lista-negra' && <ListaNegra />}
        {aba === 'vencimentos' && <Vencimentos podeEditar={acessoTotal || pode(PERM_OFERTADOS)} />}
        {aba === 'fidelidades' && <Fidelidades podeEditar={acessoTotal || pode(PERM_OFERTADOS)} comMulta={pode(PERM_FINANCEIRO_VER)} />}
      </div>
    </div>
  );
}
