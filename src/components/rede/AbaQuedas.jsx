// src/components/rede/AbaQuedas.jsx — quedas do dia, agrupadas por PON, rua ou POP.
//
// Grupo com queda em massa (>= 5 na mesma PON/rua, ou > 40% do POP) ganha a
// faixa vermelha e o badge "em massa" e sobe para o topo. Cada queda diz se o
// cliente ainda esta fora ou quando voltou. O POP do topo filtra no cliente
// (o backend compara o nome inteiro, "JME-PE").
import React, { useState } from 'react';
import { FiChevronDown, FiChevronRight } from 'react-icons/fi';
import { useSSEData } from '../../hooks/useSSEData';
import { useFetch } from '../../hooks/useFetch';
import { Spinner } from '../Spinner';
import { fmtNumero } from '../../utils/painel';
import {
  AUTO_REFRESH_MS, LIMITE_LISTA, POR_QUEDAS, urlQuedas, filtrarQuedas, rotuloGrupoQueda,
  massaAberta, horaBRT, fmtDuracao,
} from '../../utils/rede';
import { LinkCliente } from './LinkCliente';
import { ErroRede } from './ErroRede';

const AO_VIVO = { intervaloMs: AUTO_REFRESH_MS, intervaloSoVisivel: true };

function EstadoQueda({ evento }) {
  if (!evento.voltou_em) {
    return (
      <span className="cli-con cli-con--off">
        <span className="cli-con-ponto" aria-hidden="true" />Fora agora
      </span>
    );
  }
  return (
    <span className="cli-con cli-con--on">
      <span className="cli-con-ponto" aria-hidden="true" />
      Voltou {horaBRT(evento.voltou_em) || ''}
    </span>
  );
}

function Evento({ e }) {
  const caiu = horaBRT(e.caiu_em);
  return (
    <li className="rede-evento">
      <span className="rede-evento-login"><LinkCliente login={e.login} contratoId={e.contrato_id} /></span>
      <span className="rede-evento-quando">
        caiu {caiu || '—'}
        {e.voltou_em ? ` · ${fmtDuracao(e.duracao_min)} fora` : ''}
        {e.oscilacoes > 0 ? ` · oscilou ${fmtNumero(e.oscilacoes)}x` : ''}
        {e.em_massa ? ' · em massa' : ''}
      </span>
      <EstadoQueda evento={e} />
    </li>
  );
}

function Grupo({ g, por, aberto, onAlternar }) {
  const [limite, setLimite] = useState(LIMITE_LISTA);
  const massa = g.em_massa > 0;
  const emMassaAgora = massaAberta(g);
  return (
    <li className={`rede-grupo ${massa ? 'rede-grupo--massa' : ''}`}>
      <button type="button" className="rede-grupo-cab" aria-expanded={aberto} onClick={onAlternar}>
        {aberto ? <FiChevronDown aria-hidden="true" /> : <FiChevronRight aria-hidden="true" />}
        <span className="rede-grupo-nome">{rotuloGrupoQueda(g.chave, por)}</span>
        {massa && <span className="badge badge-queda">em massa{emMassaAgora ? ' · aberta' : ''}</span>}
        <span className="rede-grupo-n"><b>{fmtNumero(g.total)}</b> {g.total === 1 ? 'queda' : 'quedas'}</span>
        {g.abertos > 0 && <span className="rede-grupo-n rede-grupo-abertos">{fmtNumero(g.abertos)} fora agora</span>}
      </button>
      {aberto && (
        <ul className="rede-eventos">
          {g.eventos.slice(0, limite).map(e => <Evento key={e.id} e={e} />)}
          {g.eventos.length > limite && (
            <li>
              <button type="button" className="btn btn-fantasma btn-pequeno rede-mais" onClick={() => setLimite(l => l + LIMITE_LISTA)}>
                Mostrar mais {fmtNumero(Math.min(LIMITE_LISTA, g.eventos.length - limite))}
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export function AbaQuedas({ pop, filtros, onMudar }) {
  const { dia, por, hoje, ehHoje } = filtros;
  const { data, error, refetch } = useSSEData(urlQuedas({ dia, por }), null, ehHoje ? AO_VIVO : {});
  // Sem coleta ligada, lista vazia nao quer dizer 'nenhuma queda': e 'sem dado'.
  const { data: estado } = useFetch('/api/gestao/rede/estado');
  const semColeta = estado && estado.habilitado === false;
  const [abertos, setAbertos] = useState(() => new Set());
  // Resposta de outro dia/agrupamento (troca em andamento) nao se mistura.
  const atual = data && data.dia === dia && data.por === por ? data : null;
  const quedas = filtrarQuedas(atual, pop);

  const alternar = (chave) => setAbertos((a) => {
    const novo = new Set(a);
    if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
    return novo;
  });

  // Grupo com massa aberta primeiro; depois o backend ja manda do maior pro menor.
  const grupos = quedas ? [...quedas.grupos].sort((a, b) => (massaAberta(b) > 0) - (massaAberta(a) > 0)) : [];

  return (
    <>
      <div className="rede-barra">
        <label className="rede-dia">
          Dia
          <input
            type="date"
            className="entrada"
            value={dia}
            max={hoje}
            onChange={e => onMudar({ dia: e.target.value === hoje ? '' : e.target.value })}
          />
        </label>
        <div className="cli-chips" role="group" aria-label="Agrupar por">
          <span className="cli-chips-rotulo">Agrupar por</span>
          {POR_QUEDAS.map(o => (
            <button key={o.valor} type="button" className="cli-chip" aria-pressed={por === o.valor} onClick={() => onMudar({ por: o.valor === 'pon' ? '' : o.valor })}>
              {o.rotulo}
            </button>
          ))}
        </div>
      </div>

      {error && !atual && <ErroRede texto="Não consegui carregar as quedas." detalhe={error} onRefazer={refetch} />}
      {!error && !atual && <Spinner />}
      {quedas && (
        <>
          <div className="tiles rede-resumo">
            <div className="tile">
              <span className="tile-rotulo">Quedas {ehHoje ? 'hoje' : 'no dia'}</span>
              <span className={`kpi-grande kpi-grande--sm ${quedas.total > 0 ? 'val-erro' : ''}`}>{fmtNumero(quedas.total)}</span>
            </div>
            <div className="tile">
              <span className="tile-rotulo">Ainda fora</span>
              <span className={`kpi-grande kpi-grande--sm ${quedas.abertos > 0 ? 'val-erro' : ''}`}>{fmtNumero(quedas.abertos)}</span>
            </div>
            <div className="tile">
              <span className="tile-rotulo">Em massa</span>
              <span className={`kpi-grande kpi-grande--sm ${quedas.em_massa > 0 ? 'val-erro' : ''}`}>{fmtNumero(quedas.em_massa)}</span>
            </div>
          </div>
          {quedas.truncado && (
            <div className="aviso aviso-alerta mb-2">
              <span className="aviso-corpo">A leitura bateu no teto de 1.000 quedas do dia: pode faltar queda nesta lista.</span>
            </div>
          )}
          {grupos.length === 0 && semColeta ? (
            <div className="vazio vazio-curto">
              Sem dado: a coleta de quedas está desligada
              <span className="vazio-dica">Liga com REDE_ONLINE_ENABLED no servidor.</span>
            </div>
          ) : grupos.length === 0 ? (
            <div className="vazio vazio-curto">
              <span className="vazio-emoji">✅</span>
              Nenhuma queda {ehHoje ? 'hoje' : 'neste dia'}
              <span className="vazio-dica">Queda só conta depois de duas leituras seguidas sem o cliente (±5 min).</span>
            </div>
          ) : (
            <ul className="rede-grupos">
              {grupos.map(g => (
                <Grupo key={g.chave} g={g} por={quedas.por} aberto={abertos.has(g.chave)} onAlternar={() => alternar(g.chave)} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
