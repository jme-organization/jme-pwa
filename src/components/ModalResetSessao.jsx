// src/components/ModalResetSessao.jsx
//
// Confirmacao do "Desconectar e limpar sessao". A acao e irreversivel (o numero
// precisa ser pareado de novo), entao o texto diz o que vai acontecer ANTES do
// clique, e o erro fica dentro do modal para o dono tentar de novo sem perder o
// contexto.
import React from 'react';

export function ModalResetSessao({ carregando, erro, onConfirmar, onCancelar }) {
  return (
    <div className="modal-overlay" onClick={carregando ? undefined : onCancelar}>
      <div
        className="modal-box modal-estreito"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-sessao-titulo"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-title" id="reset-sessao-titulo">Desconectar e limpar sessão?</div>

        <p className="page-sub mt-0">
          Isso desconecta o WhatsApp e apaga o pareamento guardado no servidor. Depois
          você vai precisar <strong>escanear um QR Code novo</strong> com o celular da empresa
          (WhatsApp → Dispositivos conectados → Conectar dispositivo).
        </p>
        <p className="page-sub">
          Enquanto isso não acontecer, nenhuma cobrança sai.
        </p>

        {erro && <div className="aviso aviso-erro" role="alert">{erro}</div>}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onCancelar} disabled={carregando}>
            Cancelar
          </button>
          <button type="button" className="btn btn-perigo" onClick={onConfirmar} disabled={carregando}>
            {carregando ? 'Limpando…' : erro ? 'Tentar de novo' : 'Desconectar e limpar'}
          </button>
        </div>
      </div>
    </div>
  );
}
