// src/components/rede/ErroRede.jsx — erro da tela Rede: frase curta + refazer.
import React from 'react';

export function ErroRede({ texto, detalhe, onRefazer }) {
  return (
    <div className="aviso aviso-erro">
      <span className="aviso-corpo">
        {texto}
        {detalhe && <span className="aviso-detalhe">{detalhe}</span>}
      </span>
      <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onRefazer}>Tentar de novo</button>
    </div>
  );
}
