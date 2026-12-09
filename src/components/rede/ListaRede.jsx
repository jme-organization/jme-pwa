// src/components/rede/ListaRede.jsx — a lista unica de clientes/ONUs da tela Rede.
//
// Paginada no servidor (/api/fttx/onus?pagina=), com busca e poucos filtros:
// Sinal (bom/atencao/ruim/sem leitura) e "Fora agora". Colunas pra leigo:
// Cliente, Login, Sinal, PON, Situacao. Serial, numero da ONU, tipo e data
// ficam na gaveta da ONU (clique na linha). No celular a tabela vira cartoes.
//
// "Fora agora" nao existe na API da OLT: com esse filtro a lista mostra as
// quedas abertas da coleta (/rede/quedas), e o nome abre a ficha do cliente.
import React, { useEffect, useState } from 'react';
import { Sinal, CelulaCliente } from '../fttx/sinal';
import { Pagination } from '../Pagination';
import { Spinner } from '../Spinner';
import { fmtNumero } from '../../utils/painel';
import { SINAIS_REDE, situacaoOnu, textoForaHa } from '../../utils/rede';
import { LinkCliente } from './LinkCliente';

// A busca espera a pessoa parar de digitar: cada letra seria uma ida ao servidor.
const ESPERA_BUSCA_MS = 350;

function Situacao({ s }) {
  if (s.tom === 'fora') {
    return (
      <span className="cli-con cli-con--off">
        <span className="cli-con-ponto" aria-hidden="true" />{s.texto}
      </span>
    );
  }
  return <span className={s.tom === 'ok' ? 'rede-situacao-ok' : 'td-muted'}>{s.texto}</span>;
}

const ponDe = (onu) => `${onu.slot}/${onu.pon}`;

function LinhasOnu({ onus, foraPorLogin, coletaLigada, onEscolher }) {
  const teclar = (id) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEscolher(id); } };
  return (
    <>
      <div className="tabela-scroll rede-lista-tabela">
        <table className="tabela">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Login</th>
              <th className="td-fim" title="Sinal que a ONU recebe">Sinal</th>
              <th className="td-centro">PON</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {onus.map(onu => (
              <tr key={onu.id} className="linha-clicavel" tabIndex={0} onClick={() => onEscolher(onu.id)} onKeyDown={teclar(onu.id)}>
                <td className="td-nome"><CelulaCliente cliente={onu._cliente} /></td>
                <td className="td-corta">{onu.login || <span className="td-muted">—</span>}</td>
                <td className="td-fim"><Sinal rx={onu.info_rx} /></td>
                <td className="td-centro td-mono">{ponDe(onu)}</td>
                <td><Situacao s={situacaoOnu(onu, foraPorLogin, coletaLigada)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="rede-lista-cartoes">
        {onus.map(onu => (
          <li key={onu.id}>
            <button type="button" className="cli-cartao" onClick={() => onEscolher(onu.id)}>
              <span className="cli-cartao-cab">
                <span className="cli-cartao-nome"><CelulaCliente cliente={onu._cliente} /></span>
                <Sinal rx={onu.info_rx} />
              </span>
              <span className="cli-cartao-meta">
                <span>{onu.login || 'sem login'}</span>
                <span>PON {ponDe(onu)}</span>
              </span>
              <Situacao s={situacaoOnu(onu, foraPorLogin, coletaLigada)} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function LinhasFora({ eventos }) {
  return (
    <>
      <div className="tabela-scroll rede-lista-tabela">
        <table className="tabela">
          <thead>
            <tr><th>Cliente</th><th>Login</th><th className="td-centro">PON</th><th>Situação</th></tr>
          </thead>
          <tbody>
            {eventos.map(e => (
              <tr key={e.id || e.login}>
                <td className="td-nome"><LinkCliente login={e.login} contratoId={e.contrato_id} nome={e.nome} /></td>
                <td className="td-corta">{e.login || <span className="td-muted">—</span>}</td>
                <td className="td-centro td-mono">{e.pon || '—'}</td>
                <td><Situacao s={{ tom: 'fora', texto: textoForaHa(e.foraMin) }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="rede-lista-cartoes">
        {eventos.map(e => (
          <li key={e.id || e.login} className="cli-cartao rede-cartao-fora">
            <span className="cli-cartao-nome"><LinkCliente login={e.login} contratoId={e.contrato_id} nome={e.nome} /></span>
            <span className="cli-cartao-meta">
              {e.nome && e.login && <span>{e.login}</span>}
              <span>PON {e.pon || '—'}</span>
            </span>
            <Situacao s={{ tom: 'fora', texto: textoForaHa(e.foraMin) }} />
          </li>
        ))}
      </ul>
    </>
  );
}

const casaBusca = (e, termo) => !termo
  || [e.nome, e.login, e.pon].filter(Boolean).join(' ').toLowerCase().includes(termo);

export function ListaRede({
  pagina, carregando, erro, filtros, onMudar, eventosFora, foraPorLogin, coletaLigada,
  onEscolherOnu, onAtualizar, atualizando, aviso = null,
}) {
  // A URL e a verdade: o campo acompanha `filtros.busca` (Voltar desfaz a busca)
  // e so empurra pra URL o que a pessoa digitou. `digitou` = ha texto no campo
  // que ainda nao foi pra URL; enquanto isso a URL nao atropela o que se digita.
  const [busca, setBusca] = useState(filtros.busca);
  const [digitou, setDigitou] = useState(false);
  const [buscaDaUrl, setBuscaDaUrl] = useState(filtros.busca);
  if (filtros.busca !== buscaDaUrl) {
    setBuscaDaUrl(filtros.busca);
    if (!digitou) setBusca(filtros.busca);
  }

  // Digitou e parou: manda a busca (e volta pra pagina 1).
  useEffect(() => {
    if (!digitou) return undefined;
    const t = setTimeout(() => { setDigitou(false); onMudar({ busca, pagina: '' }); }, ESPERA_BUSCA_MS);
    return () => clearTimeout(t);
  }, [busca, digitou, onMudar]);

  const termo = filtros.busca.trim().toLowerCase();
  const fora = filtros.fora ? (eventosFora || []).filter(e => casaBusca(e, termo)) : null;
  const onus = pagina?.onus || [];
  const filtrando = Boolean(filtros.busca || filtros.sinal);

  let contagem;
  if (fora) contagem = `${fmtNumero(fora.length)} ${fora.length === 1 ? 'cliente fora' : 'clientes fora'} agora`;
  else if (pagina) {
    contagem = filtrando && pagina.total_geral != null
      ? `${fmtNumero(pagina.total)} de ${fmtNumero(pagina.total_geral)} ONUs`
      : `${fmtNumero(pagina.total ?? onus.length)} ONUs`;
  }

  return (
    <>
      <div className="rede-lista-barra">
        <input
          className="entrada rede-busca"
          type="search"
          placeholder="Buscar por nome, login ou serial…"
          aria-label="Buscar cliente ou ONU"
          value={busca}
          onChange={(e) => { setBusca(e.target.value); setDigitou(e.target.value !== filtros.busca); }}
        />
        <div className="cli-chips" role="group" aria-label="Sinal">
          <span className="cli-chips-rotulo">Sinal</span>
          {SINAIS_REDE.map(o => (
            <button
              key={o.valor || 'todos'}
              type="button"
              className="cli-chip"
              aria-pressed={!filtros.fora && filtros.sinal === o.valor}
              onClick={() => onMudar({ sinal: o.valor, fora: '', pagina: '' })}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
        <div className="cli-chips" role="group" aria-label="Situação">
          <button
            type="button"
            className="cli-chip"
            aria-pressed={filtros.fora}
            onClick={() => onMudar({ fora: filtros.fora ? '' : '1', sinal: '', pagina: '' })}
          >
            Fora agora
          </button>
        </div>
      </div>

      {aviso}

      <div className="rede-lista-rodape">
        <span className="cli-nota">{contagem}</span>
        {!fora && (
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onAtualizar} disabled={atualizando}>
            {atualizando ? 'Atualizando…' : 'Atualizar agora'}
          </button>
        )}
      </div>

      {erro && !fora && (
        <div className="aviso aviso-erro mb-2">
          <span className="aviso-corpo">Não consegui ler as ONUs da OLT.<span className="aviso-detalhe">{erro}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onAtualizar}>Tentar de novo</button>
        </div>
      )}

      {fora ? (
        fora.length ? <LinhasFora eventos={fora} /> : (
          <div className="vazio vazio-curto">
            {coletaLigada ? 'Ninguém fora agora.' : 'Sem leitura ao vivo: não dá para saber quem está fora.'}
          </div>
        )
      ) : carregando ? (
        <Spinner />
      ) : onus.length ? (
        <LinhasOnu onus={onus} foraPorLogin={foraPorLogin} coletaLigada={coletaLigada} onEscolher={onEscolherOnu} />
      ) : (
        <div className="vazio vazio-curto">
          <span className="vazio-emoji">📡</span>
          {filtrando ? 'Nenhuma ONU com esse filtro.' : 'Nenhuma ONU veio da OLT.'}
          <span className="vazio-dica">
            {filtrando ? 'Troque o filtro ou apague a busca.' : 'Se o SGP estiver fora do ar, tente de novo em alguns minutos.'}
          </span>
        </div>
      )}

      {!fora && pagina?.paginas > 1 && (
        <Pagination currentPage={pagina.pagina} totalPages={pagina.paginas} onPageChange={(n) => onMudar({ pagina: n > 1 ? n : '' })} />
      )}
    </>
  );
}
