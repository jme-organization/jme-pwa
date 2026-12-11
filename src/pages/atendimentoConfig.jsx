// src/pages/atendimentoConfig.jsx — /painel/atendimento/config: cadastros do atendimento (fatia E1).
//
// Setores, tipos, classificacoes, origens e prazos (SLA) que a fila usa. So
// para quem tem `atendimento.configurar` (acesso total, nao pedivel); o resto
// le o aviso de acesso negado. `?cad=` guarda o cadastro escolhido (a URL e a
// verdade). Trocar de aba com rascunho nao salvo pergunta antes, como a gaveta.
// Desligado/backend antigo: a mesma tela da fila.
import React, { useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useAtendimentoEstado } from '../hooks/useAtendimentoEstado';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { ConfigAtendimento } from '../components/atendimento/ConfigAtendimento';
import { telaIndisponivel } from './atendimento';
import { CADASTROS } from '../utils/atendimento';

const ID_ABAS = 'atd-cfg';
const TEXTO_RASCUNHO = 'Tem uma mudança não salva neste cadastro. Trocar mesmo assim? O que foi editado se perde.';

export function PageAtendimentoConfig() {
  const eu = useEu();
  const pode = usePode();
  const atd = useAtendimentoEstado(!eu?.backendAntigo);
  const [params, setParams] = useSearchParams();
  const painel = useRef(null);
  const pedido = params.get('cad');
  const cadastro = CADASTROS.some((c) => c.valor === pedido) ? pedido : CADASTROS[0].valor;

  const indisponivel = telaIndisponivel({
    atd, semAcesso: !pode('atendimento.configurar'), tituloSemAcesso: 'Os cadastros do atendimento não estão no seu acesso.',
  });
  if (indisponivel) return indisponivel;

  const escolher = (v) => {
    if (v === cadastro) return;
    if (painel.current?.querySelector('[data-edicao-aberta]') && !window.confirm(TEXTO_RASCUNHO)) return;
    trocar(v);
  };
  const trocar = (v) => setParams((p) => { const n = new URLSearchParams(p); n.set('cad', v); return n; }, { replace: true });

  return (
    <div className="page a5-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Atendimento · Configurações</h1>
          <div className="page-sub">Os cadastros que a fila de ocorrências usa.</div>
        </div>
        {pode('ocorrencia.ver') && (
          <div className="page-acoes">
            <Link className="btn btn-fantasma ed-btn a5-voltar" to="/painel/atendimento"><FiArrowLeft aria-hidden="true" /> Ocorrências</Link>
          </div>
        )}
      </div>

      <Abas
        rotulo="Cadastros do atendimento"
        opcoes={CADASTROS}
        valor={cadastro}
        onEscolher={escolher}
        idBase={ID_ABAS}
        className="cli-abas-status mb-3"
        classeAba="cli-aba-st"
      />
      <div ref={painel} role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, cadastro)}>
        <ConfigAtendimento config={atd.config} cadastro={cadastro} />
      </div>
    </div>
  );
}
