// src/components/cadastro/HistoricoStatus.jsx — linha do tempo do status do contrato.
//
// GET /api/cadastro/contratos/:id/status (o mais novo primeiro). Cada mudanca:
// de → para, motivo, quem, quando e de onde veio (painel, aceito do SGP,
// copia). Faixa de 3px na cor do status de destino; o badge com texto fica
// junto (cor nunca sozinha). Sem animacao: e leitura.
import React from 'react';
import { Spinner } from '../Spinner';
import { badgeCadastro, faixaCadastro, rotuloStatus, textoModo } from '../../utils/cadastro';
import { fmtQuando } from '../../utils/acesso';

export function HistoricoStatus({ historico, erro, onTentar }) {
  if (erro) {
    return (
      <div className="aviso aviso-erro">
        <span className="aviso-corpo">Não consegui ler o histórico.<span className="aviso-detalhe">{erro}</span></span>
        <button type="button" className="btn btn-fantasma acao-atualizar" onClick={onTentar}>Tentar de novo</button>
      </div>
    );
  }
  if (!historico) return <Spinner />;
  if (!historico.length) return <p className="cli-indisponivel">Nenhuma mudança de status registrada ainda.</p>;
  return (
    <ol className="cad-hist">
      {historico.map((h, i) => {
        const b = badgeCadastro(h.para);
        const modo = textoModo(h.modo);
        return (
          <li key={h.id || `${h.quando}-${i}`} className={`cad-hist-item ${faixaCadastro(h.para)}`}>
            <div className="cad-hist-linha">
              <span className={`badge ${b.classe}`}>{b.rotulo}</span>
              {h.de && <span className="cad-hist-de">antes {rotuloStatus(h.de)}</span>}
              <time className="aud-quando" dateTime={h.quando || undefined}>{fmtQuando(h.quando)}</time>
            </div>
            {h.motivo && <div className="cad-hist-motivo">{h.motivo}</div>}
            <div className="aud-meta">
              <span className="aud-quem">{h.usuario_nome || 'painel'}</span>
              {modo && <span>{modo}</span>}
            </div>
            {h.observacao && <blockquote className="ped-motivo">{h.observacao}</blockquote>}
          </li>
        );
      })}
    </ol>
  );
}
