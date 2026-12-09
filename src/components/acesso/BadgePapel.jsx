// src/components/acesso/BadgePapel.jsx — cracha do papel.
// A cor diz o TAMANHO do acesso (total, limitado, so leitura, emergencia),
// nao qual papel e: o nome vem sempre escrito (DESIGN.md, "Acesso e equipe").
import React from 'react';
import { papelPrincipal, rotuloPapel, tomPapel } from '../../utils/acesso';

export function BadgePapel({ papeis = [], acessoTotal, emergencia, catalogo }) {
  const tom = tomPapel({ papeis, acesso_total: acessoTotal, emergencia });
  const principal = emergencia ? 'emergencia' : papelPrincipal(papeis);
  const extra = principal && papeis.length > 1 && !emergencia ? ` +${papeis.length - 1}` : '';
  return (
    <span className={`badge badge-papel badge-papel--${tom}`}>
      {rotuloPapel(principal, catalogo)}{extra}
    </span>
  );
}
