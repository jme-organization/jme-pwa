// src/components/equipe/SenhaTemporaria.jsx — a senha que o servidor gerou,
// mostrada UMA vez. O servidor guarda so o hash: fechou sem anotar, so
// resetando de novo. Por isso nao fecha no clique fora nem no Esc — so no
// "Ja anotei".
import React, { useState } from 'react';
import { FiCopy, FiCheck } from 'react-icons/fi';

export function SenhaTemporaria({ nome, login, senha, onFechar }) {
  const [copiado, setCopiado] = useState(false);
  const [erroCopia, setErroCopia] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(senha);
      setCopiado(true);
      setErroCopia(false);
    } catch (_) {
      setErroCopia(true);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-box modal-estreito" role="alertdialog" aria-modal="true" aria-labelledby="senha-tmp-titulo" aria-describedby="senha-tmp-aviso">
        <div className="modal-title" id="senha-tmp-titulo">Senha temporária</div>
        <p className="page-sub mt-0">
          Para <strong>{nome || login}</strong> (login <span className="aud-mono">{login}</span>).
        </p>

        <div className="senha-tmp">
          <code className="senha-tmp-valor" aria-label="Senha temporária">{senha}</code>
          <button type="button" className="btn btn-info btn-pequeno" onClick={copiar}>
            {copiado ? <><FiCheck aria-hidden="true" /> Copiada</> : <><FiCopy aria-hidden="true" /> Copiar</>}
          </button>
        </div>
        {erroCopia && <div className="dica">Não consegui copiar sozinho. Selecione a senha e copie.</div>}

        <div className="aviso aviso-alerta mt-3" id="senha-tmp-aviso">
          <span className="aviso-corpo">
            Anote agora: ela não aparece de novo.
            <span className="aviso-detalhe">Passe para a pessoa por um canal seguro. No primeiro login ela escolhe uma senha própria.</span>
          </span>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primario" onClick={onFechar}>Já anotei</button>
        </div>
      </div>
    </div>
  );
}
