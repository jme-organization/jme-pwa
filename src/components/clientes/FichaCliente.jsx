// src/components/clientes/FichaCliente.jsx — gaveta lateral "Ficha", so leitura.
//
// Aberta por `?ficha=<id>` na URL (a URL e a verdade: voltar fecha, link abre).
// Cabecalho fixo + abas (arquitetura-visual 4.2): `?aba=<x>`, Resumo e a padrao.
// Escrita na ficha pelo bloco "Conexao agora" (fase D, acoes do tecnico) e pelo
// "Nosso cadastro" da aba Contrato (cadastro proprio, A1): os dois somem com o
// backend antigo. Edicao por bloco (A3): Dados, Contrato e Conexao ganham os
// blocos editaveis do nosso registro (components/edicao), e anotacao com
// alerta vira faixa no topo da ficha, em qualquer aba. Aba Atendimento (E1):
// as ocorrencias do contrato, so com o atendimento novo ligado.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiX, FiArrowRight, FiUserX } from 'react-icons/fi';
import { api } from '../../api/client';
import { useLeitura } from '../../hooks/useLeitura';
import { Spinner } from '../Spinner';
import { SEM_DADO } from '../../utils/painel';
import { urlFicha, escolherNaCobranca, caminhoCobranca, ABAS_FICHA, ABA_PADRAO } from '../../utils/clientes';
import { BadgeStatus, Cobranca, EstadoConexao } from './ListaClientes';
import { Abas, idAba, idPainel } from './Abas';
import { RegistrosAuditoria } from '../equipe/RegistrosAuditoria';
import { ConexaoAgora } from '../acoes/ConexaoAgora';
import { BloqueioConexao } from '../acoes/BloqueioConexao';
import { useEu, usePode } from '../../contexts/AuthContext';
import { useCadastroFicha, useAnotacoes } from '../../hooks/useCadastroFicha';
import { AlertaAnotacoes } from '../edicao/Anotacoes';
import { AbaDadosEdicao, AbaContratoEdicao, AbaConexaoEdicao, ehCadastroProprio } from '../edicao/AbasEdicao';
import { pode, PERM_AUDITORIA } from '../../utils/acesso';
import { AbaResumo, SecaoOnu, SecaoBoletos } from './FichaSecoes';
import { MenuFicha, FolhaRemover } from '../cadastroA5/RemoverCliente';
import { avisar } from '../../utils/toast';
import { useAtendimentoEstado } from '../../hooks/useAtendimentoEstado';
import { OcorrenciasDaFicha } from '../atendimento/OcorrenciasDaFicha';

const ID_ABAS_FICHA = 'cli-ficha';

// Edicao aberta (A3): formulario de bloco aberto ou anotacao com texto marcam
// `data-edicao-aberta`. Fechar a ficha (Escape, X, veu) perderia o digitado:
// pergunta antes; sem marca, fecha direto.
const TEXTO_EDICAO_ABERTA = 'Tem uma edição aberta e não salva nesta ficha. Fechar mesmo assim? O que foi digitado se perde.';
export function podeFecharFicha(aside) {
  if (!aside?.querySelector('[data-edicao-aberta]')) return true;
  return window.confirm(TEXTO_EDICAO_ABERTA);
}

// A ficha chama o SGP ao vivo (boletos) e a OLT: 10s do cliente padrao e pouco.
const TIMEOUT_FICHA_MS = 30000;

// O cadastro antigo (os cobrados) e a copia do SGP nao guardam o id um do
// outro: acha pelo CPF/nome na busca do painel e, sem certeza, abre a lista.
function AbrirNaCobranca({ ficha }) {
  const navigate = useNavigate();
  const [procurando, setProcurando] = useState(false);
  const nome = ficha.cliente?.nome || '';

  const abrir = async () => {
    setProcurando(true);
    let escolhido = null;
    try {
      if (nome.trim().length >= 2) {
        const r = await api.get(`/api/clientes/busca-global?q=${encodeURIComponent(nome.trim())}`);
        escolhido = escolherNaCobranca(r, { nome, cpf: ficha.cliente?.cpfcnpj });
      }
    } catch { /* sem a busca, cai na lista dos cobrados */ }
    setProcurando(false);
    navigate(caminhoCobranca(escolhido));
  };

  return (
    <button type="button" className="btn btn-info cli-ficha-acao" onClick={abrir} disabled={procurando}>
      {procurando ? 'Procurando…' : 'Abrir na cobrança'} <FiArrowRight aria-hidden="true" />
    </button>
  );
}

// Cabecalho fixo: o que se olha antes de escolher aba. Cor so no status e no
// ponto da conexao; POP, plano e login em texto.
function CabecalhoFicha({ ficha }) {
  const c = ficha.contrato || {};
  return (
    <>
      <span className="cli-ficha-sub">
        <BadgeStatus status={c.status} />
        <EstadoConexao conexao={ficha.conexao} comVisto />
        {ficha.cobrado_pelo_painel && <Cobranca cobrado />}
      </span>
      <dl className="cli-ficha-meta">
        <div><dt>POP</dt><dd>{c.pop || SEM_DADO}</dd></div>
        <div><dt>Plano</dt><dd>{c.plano || SEM_DADO}</dd></div>
        <div><dt>Login</dt><dd className="cli-mono">{c.login || SEM_DADO}</dd></div>
      </dl>
    </>
  );
}

// Abas que so mostram a copia do SGP (boletos, ONU na OLT): somem na ficha de
// contrato que so existe no nosso cadastro (o SGP ainda nao o conhece).
const ABAS_SO_SGP = ['onu', 'financeiro'];

function ConteudoAba({ aba, ficha, id, edicao, atendimento }) {
  switch (aba) {
    case 'dados': return <AbaDadosEdicao ficha={ficha} {...edicao} />;
    // Nosso registro (A1 status + A3 blocos) por cima; some com o backend antigo
    // ou com o cadastro desligado, e a aba fica so com a copia do SGP.
    case 'contrato': return <AbaContratoEdicao ficha={ficha} {...edicao} />;
    case 'conexao': return <AbaConexaoEdicao ficha={ficha} {...edicao} />;
    case 'onu': return <SecaoOnu ficha={ficha} id={id} />;
    case 'financeiro': return <SecaoBoletos financeiro={ficha.financeiro} />;
    case 'atendimento': {
      const nosso = edicao.cad?.estado === 'ok' ? edicao.cad.contrato : null;
      return (
        <OcorrenciasDaFicha
          key={id}
          contratoId={ficha.contrato?.id ?? id}
          noCadastro={Boolean(nosso?.id)}
          foraDoCadastro={edicao.cad?.estado === 'sumiu'}
          nomeCliente={edicao.cad?.cliente?.nome || ficha.cliente?.nome || ''}
          config={atendimento.config}
        />
      );
    }
    case 'historico':
      return (
        <RegistrosAuditoria
          url={`/api/auditoria/cliente/${encodeURIComponent(id)}?limite=30`}
          vazio={{ titulo: 'Nenhuma ação registrada neste cliente.', dica: 'Baixa, edição e operação de rede feitas pelo painel aparecem aqui.' }}
        />
      );
    default: {
      const contratoId = ficha.contrato?.id ?? null;
      return (
        <>
          {contratoId !== null && <ConexaoAgora key={contratoId} contratoId={String(contratoId)} />}
          {contratoId !== null && <BloqueioConexao key={`bloq-${contratoId}`} contratoId={String(contratoId)} />}
          <AbaResumo ficha={ficha} acao={ficha.cobrado_pelo_painel ? <AbrirNaCobranca ficha={ficha} /> : null} />
        </>
      );
    }
  }
}

export function FichaCliente({ id, aba = ABA_PADRAO, onAba = () => {}, onFechar }) {
  const { data, error, loading, refetch } = useLeitura(urlFicha(id), TIMEOUT_FICHA_MS);
  const fechar = useRef(null);
  const aside = useRef(null);
  const corpo = useRef(null);
  const aoFechar = useRef(onFechar);
  aoFechar.current = onFechar;

  // Foco: guarda quem tinha o foco ao abrir, devolve ao fechar.
  useEffect(() => {
    const anterior = document.activeElement;
    return () => { if (anterior && typeof anterior.focus === 'function') anterior.focus(); };
  }, []);

  // So puxa o foco para o X quando muda o cliente.
  useEffect(() => { fechar.current?.focus(); }, [id]);

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') { if (podeFecharFicha(aside.current)) aoFechar.current(); return; }
      if (e.key !== 'Tab' || !aside.current) return;
      const itens = [...aside.current.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter(el => el.getAttribute('tabindex') !== '-1'); // aba nao escolhida sai do Tab
      if (!itens.length) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      const ativo = document.activeElement;
      if (!aside.current.contains(ativo)) { e.preventDefault(); primeiro.focus(); }
      else if (e.shiftKey && ativo === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && ativo === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  // Troca de aba volta o conteudo para o topo (cada aba e uma leitura nova).
  useEffect(() => { if (corpo.current) corpo.current.scrollTop = 0; }, [aba]);

  // Historico vem da auditoria: so para quem a le (e so no backend novo).
  const eu = useEu();
  const podeFn = usePode();
  const verHistorico = Boolean(eu && !eu.backendAntigo && pode(eu, PERM_AUDITORIA));
  // Aba Atendimento (E1): desligado (503), backend antigo (404) ou sem acesso, a aba nao existe.
  const atendimento = useAtendimentoEstado(!eu?.backendAntigo);
  const verAtendimento = atendimento.estado === 'ligado' && podeFn('ocorrencia.ver');

  // O nosso registro por tras da ficha (A3): uma leitura para todas as abas.
  const contratoId = data?.contrato?.id ?? null;
  const cad = useCadastroFicha(contratoId !== null ? String(contratoId) : null, Boolean(data) && !eu?.backendAntigo);
  const anot = useAnotacoes(cad.estado === 'ok' ? (cad.cliente?.id ?? cad.contrato?.cliente_id ?? null) : null);
  // A1 (status) e A3 (blocos) gravam no mesmo contrato: um avisa o outro para reler a versao.
  const [rodadaA1, setRodadaA1] = useState(0);
  const recarregarCad = cad.recarregar;
  const onMudouA1 = useCallback(() => recarregarCad(), [recarregarCad]);
  const onMudouA3 = useCallback(() => setRodadaA1((n) => n + 1), []);
  // Fatia A5: "Remover cliente" no menu do cabecalho (so acesso total, registro nosso).
  const [removendo, setRemovendo] = useState(false);
  const [remocao, setRemocao] = useState(null);
  useEffect(() => { setRemovendo(false); setRemocao(null); }, [id]);
  const clienteCad = cad.estado === 'ok' ? cad.cliente : null;
  const itensMenu = clienteCad && eu?.acesso_total && clienteCad.registro_editavel !== false && !clienteCad.removido
    ? [{ id: 'remover', rotulo: 'Remover cliente', icone: FiUserX, tom: 'perigo', onEscolher: () => setRemovendo(true) }]
    : [];
  const edicao = {
    cad, anot, pode: podeFn, acessoTotal: Boolean(eu?.acesso_total), rodadaA1, onMudouA1, onMudouA3, remocao,
  };

  const nome = (cad.estado === 'ok' && cad.cliente?.nome) || data?.cliente?.nome || data?.contrato?.nome;
  const abas = ABAS_FICHA
    .filter(o => verHistorico || o.valor !== 'historico')
    .filter(o => verAtendimento || o.valor !== 'atendimento')
    .filter(o => !(ehCadastroProprio(data) && ABAS_SO_SGP.includes(o.valor)));
  const abaAtual = abas.some(o => o.valor === aba) ? aba : ABA_PADRAO;

  return (
    <div className="cli-ficha-veu" onMouseDown={(e) => { if (e.target === e.currentTarget && podeFecharFicha(aside.current)) onFechar(); }}>
      <aside ref={aside} className="cli-ficha" role="dialog" aria-modal="true" aria-label="Ficha do cliente">
        <header className="cli-ficha-cab">
          <div className="cli-ficha-titulo">
            <span className="cli-ficha-rotulo">Ficha</span>
            <h2 className="cli-ficha-nome">{nome || (loading ? 'Carregando…' : 'Cliente')}</h2>
            {data && <CabecalhoFicha ficha={data} />}
          </div>
          <div className="cli-ficha-botoes">
            <MenuFicha itens={itensMenu} />
            <button ref={fechar} type="button" className="cli-ficha-fechar" onClick={() => { if (podeFecharFicha(aside.current)) onFechar(); }} aria-label="Fechar ficha">
              <FiX aria-hidden="true" />
            </button>
          </div>
        </header>

        {anot.alertas.length > 0 && (
          <div className="ed-faixa-lugar">
            <AlertaAnotacoes alertas={anot.alertas} onVer={abaAtual === 'dados' ? null : () => onAba('dados')} />
          </div>
        )}

        <Abas
          rotulo="Seções da ficha"
          opcoes={abas}
          valor={abaAtual}
          onEscolher={onAba}
          idBase={ID_ABAS_FICHA}
          className="cli-ficha-abas"
          classeAba="cli-ficha-aba"
        />

        <div
          ref={corpo}
          className="cli-ficha-corpo"
          role="tabpanel"
          id={idPainel(ID_ABAS_FICHA)}
          aria-labelledby={idAba(ID_ABAS_FICHA, abaAtual)}
          tabIndex={0}
        >
          {loading && <Spinner />}
          {error && (
            <div className="aviso aviso-erro">
              <span className="aviso-corpo">
                Não consegui abrir a ficha.
                <span className="aviso-detalhe">{error}</span>
              </span>
              <button type="button" className="btn btn-fantasma btn-pequeno" onClick={refetch}>Tentar de novo</button>
            </div>
          )}
          {data && <ConteudoAba aba={abaAtual} ficha={data} id={id} edicao={edicao} atendimento={atendimento} />}
        </div>
        {removendo && clienteCad && (
          <FolhaRemover
            cliente={clienteCad}
            onFechar={() => setRemovendo(false)}
            onFeito={(r) => {
              setRemovendo(false);
              setRemocao(r);
              avisar(r?.repetido ? 'Este cliente já tinha sido removido.' : 'Cliente removido do cadastro.', 'ok');
              cad.recarregar();
              onAba('dados');
            }}
          />
        )}
      </aside>
    </div>
  );
}
