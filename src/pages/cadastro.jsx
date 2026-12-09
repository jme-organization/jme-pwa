// src/pages/cadastro.jsx — /painel/cadastro: "Pendencias do cadastro" (fatia A1).
//
// Tres filas do cadastro proprio: Divergencias (o SGP mudou algo de um contrato
// com cadastro nosso), Aplicar no SGP (o que alguem precisa fazer la) e
// Recolhimentos (equipamento a buscar). Cada aba aparece pela permissao que o
// backend pede para le-la; `?aba=` guarda a escolha (a URL e a verdade).
// Cadastro desligado (503) ou backend antigo (404): a tela diz isso e para.
// 403 no /estado (que aceita clientes.ver OU atendimento.ver) e outra coisa:
// o cadastro existe, mas nao esta no acesso desta pessoa.
import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiSettings } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useCadastroEstado } from '../hooks/useCadastroEstado';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { Spinner } from '../components/Spinner';
import { Divergencias } from '../components/cadastro/Divergencias';
import { AplicarSgp } from '../components/cadastro/AplicarSgp';
import { Recolhimentos } from '../components/cadastro/Recolhimentos';
import { abasCadastro } from '../utils/cadastro';
import { abasConfig } from './cadastroConfig';

const ID_ABAS = 'cad';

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

export function PageCadastro() {
  const pode = usePode();
  const eu = useEu();
  const cad = useCadastroEstado();
  const temConfig = abasConfig({ acessoTotal: Boolean(eu?.acesso_total), pode }).length > 0;
  const [params, setParams] = useSearchParams();
  const abas = abasCadastro(pode);
  const pedida = params.get('aba');
  const aba = abas.some((a) => a.valor === pedida) ? pedida : abas[0]?.valor;

  if (cad.estado === 'carregando') return <div className="page"><Spinner /></div>;
  if (cad.estado === 'desligado') {
    return <Vazio emoji="🗂️" titulo="O cadastro próprio ainda não está ligado." dica="Enquanto isso, o cadastro segue no SGP e a ficha mostra a cópia." />;
  }
  if (cad.estado === 'sem_acesso' || !abas.length) {
    return <Vazio emoji="🔒" titulo="As pendências do cadastro não estão no seu acesso." dica="Peça ao dono se precisar ver esta tela." />;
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
    <div className="page page-larga">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Pendências do cadastro</h1>
          <div className="page-sub">O que o SGP mudou, o que falta fazer lá e o equipamento a recolher.</div>
        </div>
        {temConfig && (
          <div className="page-acoes">
            <Link className="btn btn-fantasma ed-btn a5-voltar" to="/painel/cadastro/config"><FiSettings aria-hidden="true" /> Configurações</Link>
          </div>
        )}
      </div>

      <Abas
        rotulo="Pendências do cadastro"
        opcoes={abas}
        valor={aba}
        onEscolher={escolher}
        idBase={ID_ABAS}
        className="cli-abas-status mb-3"
        classeAba="cli-aba-st"
      />

      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, aba)}>
        {aba === 'divergencias' && <Divergencias />}
        {aba === 'aplicar' && <AplicarSgp />}
        {aba === 'recolhimentos' && <Recolhimentos />}
      </div>
    </div>
  );
}
