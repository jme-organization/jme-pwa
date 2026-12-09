// src/components/efi/TabelaParcelas.jsx — competencia, vencimento e valor de cada parcela.
import React from 'react';

export function TabelaParcelas({ linhas }) {
  return (
    <div className="tabela-scroll">
      <table className="tabela">
        <thead>
          <tr><th>Parcela</th><th>Competência</th><th>Vencimento</th><th>Valor</th></tr>
        </thead>
        <tbody>
          {linhas.map(l => (
            <tr key={l.chave}>
              <td className="td-mono">{l.numero}</td>
              <td>{l.competencia}</td>
              <td>{l.vencimento}</td>
              <td className="td-mono">{l.valor}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
