// src/components/acesso/TrocarSenha.jsx — o mesmo formulario em dois lugares:
// a tela obrigatoria depois de entrar com senha temporaria, e o modal do menu
// do usuario ("Trocar senha").
import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { avisar } from '../../utils/toast';

const MIN = 6;

function FormTrocarSenha({ pedirAtual, onPronto, onCancelar, rotuloBotao, rotuloCancelar = 'Cancelar' }) {
  const { trocarSenha } = useAuth();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const problema = nova.length > 0 && nova.length < MIN
    ? `A senha nova precisa de pelo menos ${MIN} caracteres.`
    : repetir && nova !== repetir ? 'As duas senhas novas não batem.' : '';

  const pronto = (!pedirAtual || atual) && nova.length >= MIN && nova === repetir;

  const enviar = async (e) => {
    e.preventDefault();
    if (!pronto || enviando) return;
    setEnviando(true);
    setErro('');
    try {
      await trocarSenha(pedirAtual ? atual : '', nova);
      avisar('Senha trocada. Os outros aparelhos vão pedir login de novo.');
      onPronto?.();
    } catch (err) {
      setErro(err.message || 'Não consegui trocar a senha');
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar}>
      {pedirAtual && (
        <div className="campo">
          <label className="rotulo" htmlFor="senha-atual">Senha atual</label>
          <input id="senha-atual" className="entrada" type="password" value={atual}
            onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" autoFocus />
        </div>
      )}
      <div className="campo">
        <label className="rotulo" htmlFor="senha-nova">Senha nova</label>
        <input id="senha-nova" className="entrada" type="password" value={nova}
          onChange={(e) => setNova(e.target.value)} autoComplete="new-password" autoFocus={!pedirAtual} />
        <div className="dica">Pelo menos {MIN} caracteres. Uma frase curta é mais fácil de lembrar.</div>
      </div>
      <div className="campo">
        <label className="rotulo" htmlFor="senha-repetir">Repita a senha nova</label>
        <input id="senha-repetir" className="entrada" type="password" value={repetir}
          onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" />
      </div>

      {(problema || erro) && <div className="aviso aviso-erro mb-3" role="alert">{erro || problema}</div>}

      <div className="modal-footer">
        {onCancelar && <button type="button" className="btn" onClick={onCancelar} disabled={enviando}>{rotuloCancelar}</button>}
        <button type="submit" className="btn btn-primario" disabled={!pronto || enviando}>
          {enviando ? 'Trocando…' : rotuloBotao}
        </button>
      </div>
    </form>
  );
}

/** Tela cheia: senha temporaria precisa ser trocada antes de usar o painel. */
export function TelaTrocarSenha() {
  const { sair, temSenhaTemporaria, eu } = useAuth();
  return (
    <div className="login-tela">
      <div className="login-caixa">
        <div className="login-marca" aria-hidden="true">JM</div>
        <h1 className="login-titulo">Crie a sua senha</h1>
        <p className="login-sub">
          {eu?.nome ? `${eu.nome}, você` : 'Você'} entrou com uma senha temporária. Escolha uma senha sua para continuar.
        </p>
        <FormTrocarSenha pedirAtual={!temSenhaTemporaria()} onCancelar={sair} rotuloCancelar="Sair" rotuloBotao="Salvar e entrar" />
      </div>
    </div>
  );
}

/** Modal do menu do usuario. */
export function ModalTrocarSenha({ onFechar }) {
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal-box modal-estreito" role="dialog" aria-modal="true" aria-labelledby="trocar-senha-titulo">
        <div className="modal-title" id="trocar-senha-titulo">Trocar senha</div>
        <p className="page-sub mt-0 mb-3">Os outros aparelhos em que você entrou vão pedir login de novo.</p>
        <FormTrocarSenha pedirAtual onPronto={onFechar} onCancelar={onFechar} rotuloBotao="Trocar senha" />
      </div>
    </div>
  );
}
