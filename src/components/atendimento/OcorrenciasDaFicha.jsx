// src/components/atendimento/OcorrenciasDaFicha.jsx — aba Atendimento da ficha (fatia E1).
//
// As ocorrencias deste contrato, mais nova primeiro, paginadas no servidor
// (`contrato_id` + cursor, 20 por vez), e o "Abrir ocorrência" com o contrato
// ja escolhido. So aparece com o atendimento ligado e `ocorrencia.ver` (quem
// decide e a FichaCliente). Cada item abre a ocorrencia na fila, onde estao as
// acoes; aqui e leitura. Contrato que nao esta no nosso cadastro nao abre
// ocorrencia (o POP sai do contrato no servidor): a frase diz isso.
import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { Spinner } from '../Spinner';
import { useFilaOcorrencias } from '../../hooks/useFilaOcorrencias';
import { BotaoAbrirOcorrencia } from './BotaoAbrirOcorrencia';
import {
  classePrioridade, classeStatus, estadoPrazo, linkOcorrencia, nomeDe, rotuloPrioridade, rotuloStatus, textoErroAtd,
} from '../../utils/atendimento';

const POR_PAGINA = 20;

export function OcorrenciasDaFicha({ contratoId, noCadastro, foraDoCadastro, nomeCliente, config }) {
  const fila = useFilaOcorrencias({ status: 'todas', contrato: String(contratoId), limite: POR_PAGINA });

  return (
    <section className="ed-bloco" aria-labelledby="atd-ficha-titulo">
      <div className="ed-bloco-cab">
        <h3 className="ed-bloco-titulo" id="atd-ficha-titulo">Ocorrências deste contrato</h3>
        {noCadastro && (
          <BotaoAbrirOcorrencia
            className="btn btn-primario cad-btn"
            vinculo={{ contrato_id: String(contratoId) }}
            inicial={{ contato_nome: nomeCliente || '' }}
            alvo={`${nomeCliente || 'Cliente'} · contrato ${contratoId}. Registre o que foi relatado; o protocolo sai na hora.`}
            onCriada={fila.recarregar}
          />
        )}
      </div>
      {foraDoCadastro && <p className="cli-nota">Este contrato ainda não está no nosso cadastro: ocorrência nova só depois de importado.</p>}

      {fila.carregando && <Spinner />}
      {!fila.carregando && fila.erro && (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui ler as ocorrências. {textoErroAtd(fila.erro)}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={fila.recarregar}>Tentar de novo</button>
        </div>
      )}
      {!fila.carregando && !fila.erro && fila.itens.length === 0 && (
        <div className="vazio vazio-curto">
          <div className="vazio-emoji">📋</div>
          <div>Nenhuma ocorrência neste contrato.</div>
          <div className="vazio-dica">Reclamação, pedido ou ligação deste cliente vira ocorrência com protocolo.</div>
        </div>
      )}
      {!fila.carregando && fila.itens.length > 0 && (
        <ul className="a5-lista">
          {fila.itens.map((oc) => (
            <li key={oc.id} className="a5-item">
              <div className="a5-item-cab">
                <div className="a5-item-texto">
                  <span className="a5-item-titulo">{nomeDe(config?.tipos, oc.tipo)}</span>
                  <span className="a5-item-meta">
                    <span className="cli-mono">{oc.protocolo || '—'}</span>
                    <span className={classeStatus(oc.status)}>{rotuloStatus(oc.status)}</span>
                    <span className={classePrioridade(oc.prioridade)}>{rotuloPrioridade(oc.prioridade)}</span>
                    <span>{estadoPrazo(oc).texto}</span>
                  </span>
                </div>
                <Link className="cad-link" to={linkOcorrencia(oc.id)}>Abrir <FiArrowRight aria-hidden="true" /></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!fila.carregando && fila.erroMais && (
        <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">Não consegui carregar mais. {textoErroAtd(fila.erroMais)}</span></div>
      )}
      {!fila.carregando && fila.proximo && (
        <div className="cli-mais">
          <button type="button" className="btn btn-fantasma cad-btn" onClick={fila.carregarMais} disabled={fila.maisCarregando}>
            {fila.maisCarregando ? 'Carregando…' : 'Carregar mais'}
          </button>
        </div>
      )}
    </section>
  );
}
