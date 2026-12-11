// src/components/assistente/CartaoAcao.jsx — cartao de confirmacao de uma acao proposta pela IA.
// Mostra o `resumo` do SERVIDOR (texto puro, nunca HTML), o tempo que falta e
// Confirmar/Cancelar. Sem animacao: e uma decisao, nao vitrine.
import React, { useEffect, useState } from 'react';
import { fmtRestante, segundosRestantes } from '../../utils/acaoIa';

const FINAIS = {
  executada: { classe: 'aviso-ok', texto: 'Executada.' },
  cancelada: { classe: 'aviso-info', texto: 'Cancelada.' },
  encerrada: { classe: 'aviso-alerta', texto: 'Não executada.' },
};

function useRestante(expiraEm, ativo) {
  const [s, setS] = useState(() => segundosRestantes(expiraEm));
  useEffect(() => {
    if (!ativo) return undefined;
    setS(segundosRestantes(expiraEm));
    const t = setInterval(() => setS(segundosRestantes(expiraEm)), 1000);
    return () => clearInterval(t);
  }, [expiraEm, ativo]);
  return s;
}

export function CartaoAcao({ acao, onConfirmar, onCancelar }) {
  const aberta = acao.estado === 'aberta' || acao.estado === 'confirmando';
  const restante = useRestante(acao.expira_em, aberta);
  const expirou = aberta && restante <= 0;
  const ocupado = acao.estado === 'confirmando' || acao.estado === 'cancelando';
  const final = FINAIS[acao.estado];

  return (
    <div className="ia-acao" role="group" aria-label="Ação proposta pelo assistente">
      <p className="ia-acao-resumo">{acao.resumo}</p>
      {acao.aviso && (
        <div className={`aviso ${final ? FINAIS[acao.estado].classe : 'aviso-erro'} ia-acao-aviso`} role={final ? 'status' : 'alert'}>
          {acao.aviso}
        </div>
      )}
      {aberta && !expirou && (
        <>
          <p className="ia-acao-tempo">Vale por mais {fmtRestante(restante)}</p>
          <div className="ia-acao-botoes">
            <button type="button" className="btn btn-ok" onClick={onConfirmar} disabled={ocupado}>
              {acao.estado === 'confirmando' ? 'Confirmando…' : 'Confirmar'}
            </button>
            <button type="button" className="btn btn-fantasma" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
          </div>
        </>
      )}
      {expirou && <p className="ia-acao-tempo">Expirou. Peça de novo ao assistente.</p>}
      {final && !acao.aviso && <p className="ia-acao-tempo">{final.texto}</p>}
    </div>
  );
}
