// src/pages/rede.jsx — Rede (/painel/rede): UMA tela, sem abas (08/12/2026).
//
// Pedido do dono: "submenu dentro de menu, me sinto perdido". De cima pra baixo:
//   1. Aviso de ONU esperando autorizacao (so quando ha) e faixa "Central sem
//      resposta" (so quando o backend manda `central.ok:false`).
//   2. Tres numeros que filtram a lista: Online agora, Fora agora, Sinal ruim,
//      e o selo "dados de HH:MM" no lugar da antiga aba "Estado da coleta".
//   3. Fora agora: quedas abertas agrupadas por PON. Historico em gaveta.
//   4. A lista unica de clientes/ONUs; o detalhe da ONU abre em gaveta.
// Tudo na URL (voltar fecha gaveta, link abre filtro). As rotas antigas
// (`?aba=...` e `/onus`) caem aqui.
import React, { useCallback, useRef, useState } from 'react';
import { Navigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { useSSEData } from '../hooks/useSSEData';
import { useFetch } from '../hooks/useFetch';
import { useListaOnus, useOperacoesOnu } from '../hooks/useOnusRede';
import { useQuedasAbertas } from '../hooks/useQuedasAbertas';
import { PulsoRede, SeloColeta } from '../components/rede/PulsoRede';
import { ForaAgora } from '../components/rede/ForaAgora';
import { ListaRede } from '../components/rede/ListaRede';
import { GavetaOnu } from '../components/rede/GavetaOnu';
import { Gaveta } from '../components/rede/Gaveta';
import { AbaQuedas } from '../components/rede/AbaQuedas';
import { NaoAutorizadas } from '../components/fttx/NaoAutorizadas';
import { Jobs } from '../components/fttx/Jobs';
import { escreverFiltros } from '../utils/clientes';
import { POP_TODOS, fmtNumero, normalizarPop } from '../utils/painel';
import {
  AUTO_REFRESH_MS, filtrarQuedas, lerFiltrosRede, compatAbaRede, onlineAgora, seloColeta, centralFora,
  gruposForaAgora, eventosForaAgora, mapaForaPorLogin, ordemDaLista,
} from '../utils/rede';

const AO_VIVO = { intervaloMs: AUTO_REFRESH_MS, intervaloSoVisivel: true };
// So o total importa: uma linha basta. Mesma copia de 60 s da lista.
const URL_SINAL_RUIM = '/api/fttx/onus?pagina=1&por_pagina=1&ordem=sinal&sinal=critico';

const plural = (n, um, varios) => (n === 1 ? um : varios);

export function PageRede() {
  const [params] = useSearchParams();
  const compat = compatAbaRede(params);
  if (compat !== null) return <Navigate to={`/painel/rede${compat ? `?${compat}` : ''}`} replace />;
  return <TelaRede />;
}

function TelaRede() {
  const { pop } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const filtros = lerFiltrosRede(params);
  const listaRef = useRef(null);
  // ONUs esperando autorizacao: so se sabe perguntando a OLT (~13 s), e so
  // quando o dono pede. null = ainda nao perguntou nesta visita.
  const [esperando, setEsperando] = useState(null);

  const mudar = useCallback((mudanca) => {
    setParams(atual => new URLSearchParams(escreverFiltros(atual, mudanca)));
  }, [setParams]);

  const { data: metricas } = useSSEData('/api/gestao/metricas', null, AO_VIVO);
  const { data: estado } = useSSEData('/api/gestao/rede/estado', null, AO_VIVO);
  // Abertas de qualquer dia: "Fora agora" nao some a meia-noite.
  const quedasAbertas = useQuedasAbertas();
  const { data: sinalRuim } = useFetch(URL_SINAL_RUIM, AUTO_REFRESH_MS);

  const lista = useListaOnus({
    pagina: filtros.pagina, busca: filtros.busca, sinal: filtros.sinal, ordem: ordemDaLista(filtros.sinal),
  }, !filtros.fora);
  const recarregar = lista.recarregar;
  const ops = useOperacoesOnu(useCallback(() => recarregar(true), [recarregar]));

  const coletaLigada = Boolean(estado?.habilitado);
  const quedas = filtrarQuedas(quedasAbertas.data, pop);
  const grupos = quedas ? gruposForaAgora(quedas) : null;
  const eventosFora = quedas ? eventosForaAgora(quedas) : [];
  const foraPorLogin = mapaForaPorLogin(eventosFora);
  const foraTotal = estado && !coletaLigada ? null : quedas ? eventosFora.length : null;
  const central = centralFora(estado);
  const onuAberta = filtros.onu ? (lista.dados?.onus || []).find(o => String(o.id) === filtros.onu) : null;

  const ativo = filtros.fora ? 'fora' : filtros.sinal === 'critico' ? 'ruim' : !filtros.sinal ? 'todos' : null;
  const escolherNumero = (qual) => {
    if (qual === 'fora') mudar({ fora: '1', sinal: '', pagina: '' });
    else if (qual === 'ruim') mudar({ sinal: 'critico', fora: '', pagina: '' });
    else mudar({ sinal: '', fora: '', pagina: '' });
    // Lista fora da tela (celular): pula ate ela, sem animar (acao frequente).
    const el = listaRef.current;
    if (el && typeof el.scrollIntoView === 'function' && el.getBoundingClientRect().top > window.innerHeight * 0.6) {
      el.scrollIntoView({ block: 'start' });
    }
  };
  const fecharGaveta = () => mudar({ gaveta: '', onu: '', dia: '', por: '' });
  const nEsperando = esperando?.length || 0;

  return (
    <div className="rede-tela">
      {central && (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo"><b>Central sem resposta{central.desde ? ` desde ${central.desde}` : ''}</b></span>
        </div>
      )}
      {nEsperando > 0 && (
        <div className="aviso aviso-alerta rede-aviso-autorizar">
          <span className="aviso-corpo">
            <b>{fmtNumero(nEsperando)} {plural(nEsperando, 'ONU esperando autorização', 'ONUs esperando autorização')}</b>
          </span>
          <button type="button" className="btn btn-alerta btn-pequeno" onClick={() => mudar({ gaveta: 'autorizar' })}>Ver</button>
        </div>
      )}

      <section className="cockpit-bloco" aria-label="Agora na rede">
        <div className="cockpit-bloco-cab">
          <h2 className="cockpit-bloco-titulo">Agora na rede</h2>
          <SeloColeta selo={seloColeta(estado)} />
        </div>
        <PulsoRede
          online={onlineAgora(metricas, pop)}
          fora={foraTotal}
          gruposFora={grupos?.length || 0}
          foraObsoleto={Boolean(quedasAbertas.obsoleto)}
          ruim={typeof sinalRuim?.total === 'number' ? sinalRuim.total : null}
          pop={normalizarPop(pop)}
          ativo={ativo}
          onEscolher={escolherNumero}
        />
      </section>

      <section className="cockpit-bloco" aria-label="Fora agora">
        <div className="cockpit-bloco-cab">
          <h2 className={`cockpit-bloco-titulo ${foraTotal > 0 ? 'tom-erro' : 'sem-ponto'}`}>Fora agora</h2>
          <button type="button" className="rede-link rede-link-discreto" onClick={() => mudar({ gaveta: 'quedas' })}>
            ver quedas de outros dias <FiArrowRight aria-hidden="true" />
          </button>
        </div>
        <ForaAgora
          grupos={grupos}
          semColeta={Boolean(estado) && !coletaLigada}
          carregando={!quedasAbertas.data}
          erro={quedasAbertas.error}
          onRefazer={quedasAbertas.refetch}
          obsoleto={quedasAbertas.obsoleto}
        />
      </section>

      <section ref={listaRef} className="cockpit-bloco rede-lista" aria-label="Clientes e ONUs">
        <div className="cockpit-bloco-cab">
          <h2 className="cockpit-bloco-titulo sem-ponto">Clientes e ONUs</h2>
          <div className="rede-lista-acoes">
            {ops.jobs.length > 0 && (
              <button type="button" className="rede-link rede-link-discreto" onClick={() => mudar({ gaveta: 'operacoes' })}>
                operações recentes ({fmtNumero(ops.jobs.length)})
              </button>
            )}
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => mudar({ gaveta: 'autorizar' })}>
              Procurar ONU nova
            </button>
          </div>
        </div>
        <ListaRede
          pagina={lista.dados}
          carregando={lista.carregando}
          erro={lista.erro}
          filtros={filtros}
          onMudar={mudar}
          eventosFora={eventosFora}
          foraPorLogin={foraPorLogin}
          coletaLigada={coletaLigada}
          onEscolherOnu={(id) => mudar({ onu: id })}
          onAtualizar={() => lista.recarregar(true)}
          atualizando={lista.atualizando}
          aviso={normalizarPop(pop) !== POP_TODOS && !filtros.fora ? (
            <p className="cli-nota">A OLT ainda não separa por POP: esta lista mostra os 4 POPs. Use a busca pra achar um cliente.</p>
          ) : null}
        />
      </section>

      {onuAberta && !filtros.gaveta && <GavetaOnu onu={onuAberta} ops={ops} onFechar={fecharGaveta} />}

      {filtros.gaveta === 'quedas' && (
        <Gaveta rotulo="Histórico" titulo="Quedas de outros dias" onFechar={fecharGaveta}>
          <AbaQuedas pop={pop} filtros={filtros} onMudar={(m) => mudar(m)} />
        </Gaveta>
      )}

      {filtros.gaveta === 'autorizar' && (
        <Gaveta rotulo="OLT" titulo="ONUs esperando autorização" onFechar={fecharGaveta}>
          {ops.erro && <div className="aviso aviso-erro">{ops.erro}</div>}
          <NaoAutorizadas
            escritaHabilitada={ops.escritaHabilitada}
            ocupado={ops.ocupado}
            onAutorizar={ops.autorizar}
            autoProcurar={esperando === null}
            listaInicial={esperando}
            onResultado={setEsperando}
          />
          <Jobs jobs={ops.jobs.filter(j => j.comando === 'autorizar')} />
        </Gaveta>
      )}

      {filtros.gaveta === 'operacoes' && (
        <Gaveta rotulo="OLT" titulo="Operações recentes" onFechar={fecharGaveta}>
          <Jobs jobs={ops.jobs} />
          {!ops.jobs.length && <p className="cli-nota">Nenhuma operação nesta visita.</p>}
        </Gaveta>
      )}
    </div>
  );
}
