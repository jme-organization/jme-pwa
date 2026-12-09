// src/components/rede/LinkCliente.jsx — o login que abre a ficha do cliente.
//
// Com o id do contrato (as quedas trazem) e um link direto. So com o login
// (as ONUs criticas nao trazem contrato), busca o login na lista de clientes:
// achou UM contrato com aquele login, abre a ficha; na duvida, abre a lista
// ja filtrada pelo login — nunca a ficha de outro cliente.
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { SEM_DADO } from '../../utils/painel';
import { linkFicha, contratoDoLogin } from '../../utils/rede';

// `nome`: quando o backend manda o nome do cliente, ele e o texto do link (o login fica de apoio).
export function LinkCliente({ login, contratoId, nome, aba = 'conexao' }) {
  const navigate = useNavigate();
  const [procurando, setProcurando] = useState(false);
  if (!login && !contratoId) return <span className="td-muted">{SEM_DADO}</span>;
  const texto = nome || login || contratoId;

  if (contratoId) {
    return <Link to={linkFicha(contratoId, aba)} className="rede-link" title="Abrir a ficha do cliente">{texto}</Link>;
  }

  const abrir = async () => {
    setProcurando(true);
    let id = null;
    try {
      const r = await api.get(`/api/gestao/clientes?busca=${encodeURIComponent(login)}&limite=10`);
      id = contratoDoLogin(r, login);
    } catch { /* sem a busca, cai na lista filtrada */ }
    setProcurando(false);
    navigate(id ? linkFicha(id, aba) : `/painel/clientes?busca=${encodeURIComponent(login)}`);
  };

  return (
    <button type="button" className="rede-link" onClick={abrir} disabled={procurando} title="Abrir a ficha do cliente">
      {procurando ? 'Procurando…' : texto}
    </button>
  );
}
