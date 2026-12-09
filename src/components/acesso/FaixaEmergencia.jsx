// src/components/acesso/FaixaEmergencia.jsx — sessao aberta pela senha de
// emergencia. Fica no topo enquanto durar: e acesso total, auditado e avisado
// ao dono, e ninguem deve esquecer que esta nele. Sem animacao (estado parado).
import React from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { useAuthOpcional } from '../../contexts/AuthContext';

export function FaixaEmergencia() {
  const auth = useAuthOpcional();
  if (!auth?.eu?.emergencia) return null;
  const { sair } = auth;
  return (
    <div className="faixa-emergencia" role="alert">
      <FiAlertTriangle aria-hidden="true" />
      <span className="faixa-emergencia-texto">
        <strong>Sessão de emergência.</strong> Tudo fica registrado e o dono foi avisado no WhatsApp.
      </span>
      <button type="button" className="faixa-emergencia-sair" onClick={sair}>Sair</button>
    </div>
  );
}
