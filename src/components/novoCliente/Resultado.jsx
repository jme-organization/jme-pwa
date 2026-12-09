// src/components/novoCliente/Resultado.jsx — depois de criar: o que foi feito
// e o que falta, com os caminhos (ficha, "Aplicar no SGP", carne depois).
// Nunca verde: verde e dinheiro que entrou (DESIGN.md).
import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { linhasDoResultado } from '../../utils/novoCliente';

export function Resultado({ resultado, nome, existente, onOutro }) {
  const linhas = linhasDoResultado(resultado);
  return (
    <div className="wiz-ok" role="status" aria-live="polite">
      <div className="wiz-ok-rotulo">{existente ? 'Contrato criado' : 'Cliente criado'}</div>
      <h2 className="wiz-ok-nome">{nome || 'Cliente'}</h2>
      <dl className="wiz-dl wiz-ok-dl">
        <div className="wiz-dl-linha"><dt>Contrato</dt><dd className="wiz-mono">{resultado.contrato_id}</dd></div>
        <div className="wiz-dl-linha"><dt>Login PPPoE</dt><dd className="wiz-mono">{resultado.login || '—'}</dd></div>
        <div className="wiz-dl-linha"><dt>Situação</dt><dd>{resultado.status === 'ativo' ? 'Ativo' : 'Novo, aguardando instalação'}</dd></div>
      </dl>

      <div className="cad-resultado mt-3">
        {linhas.map((l) => (
          <div key={l.texto} className={`aviso aviso-${l.tom}`}>
            <span className="aviso-corpo">
              {l.texto}
              {l.link && <Link className="cad-link" to={l.link.to}>{l.link.rotulo} <FiArrowRight aria-hidden="true" /></Link>}
            </span>
          </div>
        ))}
      </div>

      <div className="wiz-ok-acoes">
        <Link className="btn btn-primario wiz-btn" to={`/painel/clientes?ficha=${encodeURIComponent(resultado.contrato_id)}`}>
          Abrir ficha <FiArrowRight aria-hidden="true" />
        </Link>
        <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={onOutro}>Cadastrar outro cliente</button>
      </div>
      <p className="wiz-dica mt-2">
        Conexão, ONU e boletos aparecem na ficha quando a cópia do SGP ligar este contrato.
      </p>
    </div>
  );
}
