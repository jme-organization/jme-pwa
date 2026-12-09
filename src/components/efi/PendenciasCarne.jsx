// src/components/efi/PendenciasCarne.jsx — o que trava (vermelho, com o que consertar),
// o que so avisa (amarelo) e a confirmacao do SGP.
import React from 'react';

export function PendenciasCarne({ separadas, confirmouSgp, onConfirmarSgp }) {
  const { bloqueantes, avisos, pedeConfirmacaoSgp } = separadas;
  return (
    <div className="pilha-fina mb-3">
      {bloqueantes.map(p => (
        <div key={p.campo} className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">
            {p.mensagem}
            {p.comoResolver && <span className="aviso-detalhe">{p.comoResolver}</span>}
          </span>
        </div>
      ))}

      {(pedeConfirmacaoSgp || confirmouSgp) && (
        <div className={`aviso ${confirmouSgp ? 'aviso-info' : 'aviso-erro'}`}>
          <label className="marcavel">
            <input type="checkbox" checked={confirmouSgp} onChange={e => onConfirmarSgp(e.target.checked)} />
            Confirmo que este cliente não tem carnê do SGP em aberto
          </label>
        </div>
      )}

      {avisos.map(p => (
        <div key={p.campo} className="aviso aviso-alerta">
          <span className="aviso-corpo">{p.mensagem}</span>
        </div>
      ))}
    </div>
  );
}
