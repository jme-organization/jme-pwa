// src/components/rede/PulsoRede.jsx — o topo da tela Rede: tres numeros que
// sao tambem botoes.
//
// "Online agora", "Fora agora" e "Sinal ruim". Clicar filtra a lista la embaixo;
// o numero escolhido ganha o sublinhado na propria cor (azul = online, vermelho
// = queda/sinal ruim). Do lado, o selo "dados de HH:MM" — o que sobrou da
// antiga aba "Estado da coleta", em linguagem de dono.
import React from 'react';
import { SEM_DADO, POP_TODOS, fmtNumero } from '../../utils/painel';

const TOM_SELO = { ok: 'rede-selo--ok', alerta: 'rede-selo--alerta', neutro: 'rede-selo--neutro' };

export function SeloColeta({ selo }) {
  if (!selo) return null;
  return (
    <span className={`rede-selo ${TOM_SELO[selo.tom] || ''}`} title={selo.dica}>
      <span className="rede-selo-ponto" aria-hidden="true" />
      {selo.texto}
    </span>
  );
}

function Numero({ id, rotulo, valor, apoio, tom, ativo, onClick }) {
  const sem = valor === null || valor === undefined;
  const classeValor = sem ? 'kpi-grande--sem' : (tom === 'info' ? 'val-info' : valor > 0 ? 'val-erro' : '');
  return (
    <button
      type="button"
      className={`rede-pulso-item rede-pulso-item--${tom}`}
      aria-pressed={ativo}
      onClick={onClick}
      data-pulso={id}
    >
      <span className="tile-rotulo">{rotulo}</span>
      <span className={`kpi-grande ${classeValor}`}>{sem ? SEM_DADO : fmtNumero(valor)}</span>
      <span className="tile-apoio">{apoio}</span>
    </button>
  );
}

const plural = (n, um, varios) => (n === 1 ? um : varios);

export function PulsoRede({ online, fora, gruposFora, ruim, pop, ativo, onEscolher, foraObsoleto = false }) {
  const apoioFora = fora === null
    ? 'sem leitura ao vivo'
    : foraObsoleto
      ? 'dados velhos: a coleta parou'
    : fora === 0
      ? 'ninguém caído'
      : `em ${fmtNumero(gruposFora)} ${plural(gruposFora, 'PON', 'PONs')}`;
  const apoioRuim = `abaixo de −27 dBm${pop && pop !== POP_TODOS ? ' · todos os POPs' : ''}`;

  return (
    <div className="rede-pulso" role="group" aria-label="Agora na rede: clique para filtrar a lista">
      <Numero
        id="todos"
        rotulo="Online agora"
        valor={online}
        apoio={online === null ? 'sem dado de conexão' : 'clientes conectados · ver todos'}
        tom="info"
        ativo={ativo === 'todos'}
        onClick={() => onEscolher('todos')}
      />
      <Numero
        id="fora"
        rotulo="Fora agora"
        valor={fora}
        apoio={apoioFora}
        tom="erro"
        ativo={ativo === 'fora'}
        onClick={() => onEscolher('fora')}
      />
      <Numero
        id="ruim"
        rotulo="Sinal ruim"
        valor={ruim}
        apoio={apoioRuim}
        tom="erro"
        ativo={ativo === 'ruim'}
        onClick={() => onEscolher('ruim')}
      />
    </div>
  );
}
