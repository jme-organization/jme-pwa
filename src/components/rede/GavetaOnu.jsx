// src/components/rede/GavetaOnu.jsx — o detalhe de uma ONU, numa gaveta.
//
// Abre pelo clique na linha da lista (`?onu=<id>`). Tudo que a lista deixou de
// fora mora aqui: serial (etiqueta + hexadecimal), numero da ONU na PON, tipo,
// data de cadastro, o sinal que a OLT recebe, o diagnostico, as acoes
// (reiniciar/desautorizar, com a confirmacao de sempre) e as operacoes desta
// ONU. Nada disso fica empilhado acima da lista.
import React from 'react';
import { Sinal, CelulaCliente } from '../fttx/sinal';
import { PainelOnu } from '../fttx/PainelOnu';
import { Jobs } from '../fttx/Jobs';
import { serialEtiqueta, dataCadastro } from '../../utils/onus';
import { Gaveta } from './Gaveta';

function Serial({ hex }) {
  const etiqueta = serialEtiqueta(hex);
  if (!etiqueta) return <span className="td-mono">{hex || '—'}</span>;
  return (
    <span className="onu-serial">
      <span className="td-mono">{etiqueta}</span>
      <span className="onu-serial-hex">{hex}</span>
    </span>
  );
}

export function GavetaOnu({ onu, ops, onFechar }) {
  const titulo = onu._cliente?.estado === 'casado' ? (onu._cliente.nome || 'ONU') : 'ONU';
  const jobs = ops.jobs.filter(j => j.phyAddr === onu.phy_addr);

  return (
    <Gaveta
      rotulo="ONU"
      titulo={titulo}
      onFechar={onFechar}
      sub={(
        <>
          <Sinal rx={onu.info_rx} />
          <span className="cli-nota">PON {onu.slot}/{onu.pon}{onu.login ? ` · ${onu.login}` : ''}</span>
          {onu._cliente?.estado !== 'casado' && <CelulaCliente cliente={onu._cliente} />}
        </>
      )}
    >
      {ops.erro && <div className="aviso aviso-erro">{ops.erro}</div>}
      {ops.status && !ops.status.ativo && (
        <div className="aviso aviso-alerta">A integração com o SGP está desligada no servidor: só dá para consultar.</div>
      )}

      <PainelOnu
        onu={onu}
        escritaHabilitada={ops.escritaHabilitada}
        onOperar={ops.operar}
        ocupado={ops.ocupado}
        semCabecalho
      />

      <Jobs jobs={jobs} />

      <section className="cli-secao" aria-label="Dados da ONU">
        <h3 className="cli-secao-titulo">Dados da ONU</h3>
        <dl className="cli-campos">
          <div className="cli-campo"><dt>Serial</dt><dd><Serial hex={onu.phy_addr} /></dd></div>
          <div className="cli-campo">
            <dt>Número na PON</dt>
            <dd className="td-mono">{onu.slot}/{onu.pon}{onu.onuid != null ? `:${onu.onuid}` : ''}</dd>
          </div>
          <div className="cli-campo"><dt>Tipo</dt><dd>{[onu.type, onu.mode].filter(Boolean).join(' · ') || '—'}</dd></div>
          <div className="cli-campo"><dt>Cadastrada em</dt><dd>{dataCadastro(onu.date_created)}</dd></div>
          <div className="cli-campo"><dt>Sinal que a OLT recebe</dt><dd><Sinal rx={onu.info_olt_rx} /></dd></div>
          {onu.vlan != null && <div className="cli-campo"><dt>VLAN</dt><dd className="td-mono">{onu.vlan}</dd></div>}
          {onu.description && <div className="cli-campo"><dt>Descrição</dt><dd>{onu.description}</dd></div>}
        </dl>
      </section>
    </Gaveta>
  );
}
