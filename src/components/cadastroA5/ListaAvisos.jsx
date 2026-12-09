// src/components/cadastroA5/ListaAvisos.jsx — linhas `.aviso` do que uma escrita fez (ou faria).
// Azul = feito/informacao, ambar = falta alguem fazer algo, vermelho = falhou. Nunca verde.
import React from 'react';
import { Link } from 'react-router-dom';

const CLASSE_TOM = { info: 'aviso-info', alerta: 'aviso-alerta', erro: 'aviso-erro' };

export function ListaAvisos({ avisos, papel }) {
  if (!Array.isArray(avisos) || !avisos.length) return null;
  return (
    <div className="cad-resultado" role={papel}>
      {avisos.map((a, i) => (
        <div key={`${i}-${a.texto}`} className={`aviso ${CLASSE_TOM[a.tom] || 'aviso-info'}`}>
          <span className="aviso-corpo">
            {a.texto}
            {a.link && <Link className="cad-link" to={a.link}>{a.rotuloLink || 'Abrir'}</Link>}
          </span>
        </div>
      ))}
    </div>
  );
}
