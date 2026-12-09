// src/pages/clientesGestao.jsx — Clientes (/painel/clientes), dentro do Cockpit.
//
// Todos os contratos dos 4 POPs (copia do SGP), so leitura. A tela antiga
// /clientes segue sendo a lista dos ~70 cobrados ("Cobrados" no menu antigo).
//
// URL e a fonte da verdade: busca, status, cobrado, agrupar e ficha moram na
// querystring. O POP vem do seletor do topo do Cockpit (vale para o painel todo).
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { FiSearch, FiUserPlus } from 'react-icons/fi';
import { useEu, usePode } from '../contexts/AuthContext';
import { useCadastroEstado } from '../hooks/useCadastroEstado';
import { useFetch } from '../hooks/useFetch';
import { useLeitura } from '../hooks/useLeitura';
import { useListaClientes, TIMEOUT_LISTA_MS } from '../hooks/useListaClientes';
import { Spinner } from '../components/Spinner';
import { ListaClientes } from '../components/clientes/ListaClientes';
import { GruposClientes } from '../components/clientes/GruposClientes';
import { FichaCliente } from '../components/clientes/FichaCliente';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { fmtNumero, SEM_DADO } from '../utils/painel';
import {
  FILTRO_STATUS, FILTRO_COBRANCA, AGRUPAR, ABA_PADRAO, lerFiltros, escreverFiltros,
  urlContagem, urlAgrupar, contagemChips,
} from '../utils/clientes';

const ESPERA_BUSCA_MS = 400;
const ID_ABAS_STATUS = 'cli-status';

// Abas de status: o ponto na cor do balde ensina a escala (DESIGN.md,
// "Abas — lista e ficha"); a contagem e a do /contagem, do POP inteiro.
function AbasStatus({ valor, contagens, onEscolher }) {
  const opcoes = FILTRO_STATUS.map(o => ({
    ...o,
    classe: `cli-aba-st--${o.valor || 'todos'}`,
    conteudo: (
      <>
        {o.valor && <span className="cli-aba-st-ponto" aria-hidden="true" />}
        {o.rotulo}
        <span className="cli-aba-st-n">{fmtNumero(contagens?.[o.valor])}</span>
      </>
    ),
  }));
  return (
    <Abas
      rotulo="Status do contrato"
      opcoes={opcoes}
      valor={valor}
      onEscolher={onEscolher}
      idBase={ID_ABAS_STATUS}
      className="cli-abas-status"
      classeAba="cli-aba-st"
    />
  );
}

function Chips({ rotulo, opcoes, valor, contagens, onEscolher }) {
  return (
    <div className="cli-chips" role="group" aria-label={rotulo}>
      <span className="cli-chips-rotulo">{rotulo}</span>
      {opcoes.map(o => (
        <button
          key={o.valor || 'todos'}
          type="button"
          className="cli-chip"
          aria-pressed={valor === o.valor}
          onClick={() => onEscolher(o.valor)}
        >
          {o.rotulo}
          {contagens && <span className="cli-chip-n">{fmtNumero(contagens[o.valor])}</span>}
        </button>
      ))}
    </div>
  );
}

function Erro({ texto, detalhe, onRefazer }) {
  return (
    <div className="aviso aviso-erro">
      <span className="aviso-corpo">
        {texto}
        {detalhe && <span className="aviso-detalhe">{detalhe}</span>}
      </span>
      <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onRefazer}>Tentar de novo</button>
    </div>
  );
}

function Vazio({ filtrado }) {
  return (
    <div className="vazio">
      <span className="vazio-emoji">🔍</span>
      {filtrado ? 'Nenhum cliente com esses filtros' : 'Nenhum cliente neste POP'}
      <span className="vazio-dica">
        {filtrado ? 'Tire um filtro ou mude a busca.' : 'A cópia do SGP ainda não trouxe contratos daqui.'}
      </span>
    </div>
  );
}

// Campo de busca com espera: digita livre, a URL so muda depois da pausa.
// Se a URL mudar por fora (voltar do navegador), o campo acompanha.
function CampoBusca({ valor, onMudar }) {
  const [texto, setTexto] = useState(valor);
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) { setVisto(valor); setTexto(valor); }

  useEffect(() => {
    if (texto.trim() === valor) return undefined;
    const t = setTimeout(() => onMudar(texto.trim()), ESPERA_BUSCA_MS);
    return () => clearTimeout(t);
  }, [texto, valor, onMudar]);

  return (
    <label className="cli-busca">
      <FiSearch aria-hidden="true" />
      <input
        type="search"
        value={texto}
        onChange={e => setTexto(e.target.value)}
        placeholder="Nome, CPF, login, rua ou bairro"
        aria-label="Buscar cliente por nome, CPF, login, rua ou bairro"
      />
    </label>
  );
}

function VisaoLista({ pop, filtros, onAbrir }) {
  const lista = useListaClientes({ pop, busca: filtros.busca, status: filtros.status, cobrado: filtros.cobrado });
  const filtrado = Boolean(filtros.busca || filtros.status || filtros.cobrado);

  if (lista.carregando) return <Spinner />;
  if (lista.erro && lista.clientes.length === 0) {
    return <Erro texto="Não consegui carregar os clientes agora." detalhe={lista.erro} onRefazer={lista.refazer} />;
  }
  const curta = lista.cursor && filtrado;
  return (
    <>
      {lista.clientes.length === 0 && !lista.cursor ? (
        <Vazio filtrado={filtrado} />
      ) : (
        <>
          <p className="cli-nota">
            {fmtNumero(lista.clientes.length)} {lista.clientes.length === 1 ? 'cliente mostrado' : 'clientes mostrados'}
            {curta && ` · ${fmtNumero(lista.varridos)} contratos varridos até aqui, pode haver mais`}
          </p>
          {lista.clientes.length > 0 && (
            <ListaClientes clientes={lista.clientes} onAbrir={onAbrir} selecionado={filtros.ficha} />
          )}
          {lista.clientes.length === 0 && (
            <p className="cli-indisponivel">Nada ainda neste trecho da base. Continue procurando.</p>
          )}
        </>
      )}
      {lista.erro && lista.clientes.length > 0 && (
        <Erro texto="Não consegui carregar a próxima página." detalhe={lista.erro} onRefazer={lista.carregarMais} />
      )}
      {lista.cursor && (
        <div className="cli-mais">
          <button type="button" className="btn btn-fantasma" onClick={lista.carregarMais} disabled={lista.maisCarregando}>
            {lista.maisCarregando ? 'Carregando…' : 'Carregar mais'}
          </button>
        </div>
      )}
    </>
  );
}

// "Novo cliente" (wizard A2): so com o cadastro proprio ligado e a permissao
// de cadastrar. Desligado (503), backend antigo (404) ou sem acesso: nao aparece.
function BotaoNovoCliente() {
  const eu = useEu();
  const pode = usePode();
  const cad = useCadastroEstado(!eu?.backendAntigo);
  if (cad.estado !== 'ligado' || !pode('cliente.cadastrar')) return null;
  return (
    <Link className="btn btn-primario cli-novo" to="/painel/clientes/novo">
      <FiUserPlus aria-hidden="true" /> Novo cliente
    </Link>
  );
}

function VisaoGrupos({ pop, filtros, onAbrir }) {
  const { data, error, loading, refetch } = useLeitura(
    urlAgrupar({ por: filtros.agrupar, pop, status: filtros.status }),
    TIMEOUT_LISTA_MS,
  );
  if (loading) return <Spinner />;
  if (error) return <Erro texto="Não consegui agrupar os clientes agora." detalhe={error} onRefazer={refetch} />;
  if (!data?.grupos?.length) return <Vazio filtrado={Boolean(filtros.status)} />;
  return <GruposClientes key={filtros.agrupar} dados={data} por={filtros.agrupar} onAbrir={onAbrir} />;
}

export function PageClientesGestao() {
  const { pop } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const filtros = lerFiltros(params);
  const { data: contagem, error: erroContagem } = useFetch(urlContagem(pop));
  const chips = contagemChips(contagem);

  const location = useLocation();
  const navigate = useNavigate();

  const mudar = useCallback((mudanca, { empilhar = false } = {}) => {
    setParams(atual => new URLSearchParams(escreverFiltros(atual, mudanca)), {
      replace: !empilhar,
      // replace preserva o state: trocar de aba nao perde o "ficha veio do app"
      state: empilhar ? { fichaDoApp: true } : location.state,
    });
  }, [setParams, location.state]);

  const mudarBusca = useCallback((busca) => mudar({ busca }), [mudar]);
  // Abrir a ficha empilha no historico: o "voltar" do celular fecha a gaveta.
  const abrirFicha = useCallback((id) => mudar({ ficha: id, aba: '' }, { empilhar: true }), [mudar]);
  // Se a ficha foi empilhada por nos, fechar e voltar uma entrada (o "voltar" nao fica morto).
  const fecharFicha = useCallback(() => {
    if (location.state?.fichaDoApp) navigate(-1);
    else mudar({ ficha: '', aba: '' });
  }, [location.state, navigate, mudar]);
  // Trocar de aba substitui a entrada (nao empilha): o "voltar" fecha a ficha,
  // nao percorre as abas. A padrao nao vai para a URL.
  const mudarAba = useCallback((aba) => mudar({ aba: aba === ABA_PADRAO ? '' : aba }), [mudar]);

  const agrupado = Boolean(filtros.agrupar);

  return (
    <div className="cli-pagina">
      <section className="cockpit-bloco" aria-label="Clientes">
        <div className="cockpit-bloco-cab">
          <h2 className="cockpit-bloco-titulo">Clientes</h2>
          <span className="cockpit-bloco-nota">
            {pop === 'Todos' ? 'Todos os POPs' : `POP ${pop}`} · {fmtNumero(contagem?.total)} contratos
            {contagem?.truncado && ' (leitura no teto)'}
            {erroContagem && ` · contagem ${SEM_DADO}`}
          </span>
          <BotaoNovoCliente />
        </div>

        <AbasStatus valor={filtros.status} contagens={chips.status} onEscolher={status => mudar({ status })} />

        <div
          className="cli-painel-status"
          role="tabpanel"
          id={idPainel(ID_ABAS_STATUS)}
          aria-labelledby={idAba(ID_ABAS_STATUS, filtros.status)}
        >
          <div className="cli-filtros">
            <CampoBusca valor={filtros.busca} onMudar={mudarBusca} />
            <div className="cli-filtros-linha">
              <Chips rotulo="Cobrança" opcoes={FILTRO_COBRANCA} valor={filtros.cobrado} contagens={chips.cobrado} onEscolher={cobrado => mudar({ cobrado })} />
              <Chips rotulo="Agrupar por" opcoes={AGRUPAR} valor={filtros.agrupar} onEscolher={agrupar => mudar({ agrupar })} />
            </div>
            <p className="cli-nota">
              Contagens: o POP inteiro, sem cruzar com a busca.
              {agrupado && ' Agrupado segue o POP e o status; busca e cobrança não entram no agrupamento.'}
            </p>
          </div>

          {agrupado
            ? <VisaoGrupos pop={pop} filtros={filtros} onAbrir={abrirFicha} />
            : <VisaoLista pop={pop} filtros={filtros} onAbrir={abrirFicha} />}
        </div>
      </section>

      {filtros.ficha && (
        <FichaCliente id={filtros.ficha} aba={filtros.aba} onAba={mudarAba} onFechar={fecharFicha} />
      )}
    </div>
  );
}
