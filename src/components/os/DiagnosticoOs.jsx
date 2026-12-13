// src/components/os/DiagnosticoOs.jsx — retrato da ONU gravado na abertura da OS
// de reparo (fatia E4, services/osDiagnostico.js). So leitura: aviso para o
// despacho e o tecnico ("ligue antes de mandar tecnico"), nunca regra.
// Nenhuma classe nova: `.ed-bloco`, `.cli-con--*`, `.aviso-*`, `.ed-dl`, `Sinal`.
import React from 'react';
import { Sinal } from '../fttx/sinal';
import { fmtQuando } from '../../utils/atendimento';
import { duracaoQuedaOs } from '../../utils/os';

export function DiagnosticoOs({ diagnostico }) {
  if (!diagnostico || typeof diagnostico !== 'object') return null;
  const d = diagnostico;
  const rec = d.recomendacao && typeof d.recomendacao === 'object' ? d.recomendacao : null;
  const dur = duracaoQuedaOs(d.queda_duracao_s);
  const tomRec = rec?.acao === 'nenhuma' ? 'info' : 'alerta';

  return (
    <section className="ed-bloco" aria-labelledby="os-diag-titulo">
      <div className="ed-bloco-cab">
        <h3 className="ed-bloco-titulo" id="os-diag-titulo">Diagnóstico da ONU na abertura</h3>
      </div>

      <p className="acao-estado">
        {d.online === true && <span className="cli-con cli-con--on"><span className="cli-con-ponto" aria-hidden="true" />Online</span>}
        {d.online === false && <span className="cli-con cli-con--off"><span className="cli-con-ponto" aria-hidden="true" />Offline</span>}
        {d.rx !== null && d.rx !== undefined && <Sinal rx={d.rx} />}
      </p>

      {rec && (rec.texto || rec.motivo) && (
        <div className={`aviso aviso-${tomRec} mt-2`} role="status">
          <span className="aviso-corpo">
            {rec.texto && <strong>{rec.texto}</strong>}
            {rec.texto && rec.motivo ? ' · ' : ''}
            {rec.motivo || ''}
          </span>
        </div>
      )}

      <dl className="ed-dl mt-2">
        {d.rotulo && (
          <div className="ed-dl-linha">
            <dt>Última queda</dt>
            <dd>{d.rotulo}{dur ? ` (durou ${dur})` : ''}</dd>
          </div>
        )}
        {d.detalhe && <div className="ed-dl-linha"><dt>Detalhe</dt><dd className="ed-anotacao-texto">{d.detalhe}</dd></div>}
        {d.serial && <div className="ed-dl-linha"><dt>Serial</dt><dd className="cli-mono">{d.serial}</dd></div>}
        {d.caiu_em && <div className="ed-dl-linha"><dt>Caiu em</dt><dd>{fmtQuando(d.caiu_em)}</dd></div>}
        {d.voltou_em && <div className="ed-dl-linha"><dt>Voltou em</dt><dd>{fmtQuando(d.voltou_em)}</dd></div>}
        {d.causa && <div className="ed-dl-linha"><dt>Código da OLT</dt><dd className="cli-mono">{d.causa}</dd></div>}
        {d.em && <div className="ed-dl-linha"><dt>Leitura</dt><dd>{fmtQuando(d.em)}</dd></div>}
      </dl>
    </section>
  );
}
