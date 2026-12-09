// src/pages/login.jsx — porta de entrada do painel.
//
// Cada pessoa entra com usuario e senha. A senha unica de antes virou a
// "entrada de emergencia": continua funcionando (inclusive com o backend antigo,
// que so conhece ela), mas fica atras de um link e avisa que o dono e
// notificado — e a porta para quando o dono se tranca fora, nao a do dia a dia.
import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

export function PageLogin() {
  const { entrar } = useAuth();
  const [emergencia, setEmergencia] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [demorando, setDemorando] = useState(false);

  // Depois de senhas erradas o servidor espera ate 8s antes de conferir: sem
  // aviso, parece travado e a pessoa clica de novo (e soma outra tentativa).
  useEffect(() => {
    if (!enviando) { setDemorando(false); return undefined; }
    const t = setTimeout(() => setDemorando(true), 1500);
    return () => clearTimeout(t);
  }, [enviando]);

  const pronto = emergencia ? Boolean(senha) : Boolean(usuario.trim() && senha);

  async function aoEnviar(e) {
    e.preventDefault();
    if (!pronto || enviando) return;
    setEnviando(true);
    setErro('');
    try {
      await entrar(emergencia ? { senha } : { login: usuario.trim(), senha });
    } catch (err) {
      setErro(err.message || 'Não foi possível entrar');
      setSenha('');
      setEnviando(false);
    }
  }

  const trocarModo = () => {
    setEmergencia(m => !m);
    setSenha('');
    setErro('');
  };

  return (
    <div className="login-tela">
      <form className="login-caixa" onSubmit={aoEnviar}>
        <div className="login-marca" aria-hidden="true">JM</div>
        <h1 className="login-titulo">Painel JME.NET</h1>
        <p className="login-sub">
          {emergencia ? 'Entrada de emergência' : 'Entre com o seu usuário'}
        </p>

        {emergencia ? (
          <>
            <div className="aviso aviso-alerta mb-3" role="note">
              <span className="aviso-corpo">
                Use só se o seu login não funcionar.
                <span className="aviso-detalhe">O dono recebe um aviso no WhatsApp a cada entrada de emergência.</span>
              </span>
            </div>
            <div className="campo">
              <label className="rotulo" htmlFor="senha-emergencia">Senha de emergência</label>
              <input
                id="senha-emergencia"
                className="entrada"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoFocus
                autoComplete="current-password"
              />
            </div>
          </>
        ) : (
          <>
            <div className="campo">
              <label className="rotulo" htmlFor="usuario">Usuário</label>
              <input
                id="usuario"
                className="entrada"
                type="text"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                autoFocus
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
              />
            </div>
            <div className="campo">
              <label className="rotulo" htmlFor="senha">Senha</label>
              <input
                id="senha"
                className="entrada"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          </>
        )}

        {erro && <div className="aviso aviso-erro mb-3" role="alert">{erro}</div>}

        <button type="submit" className="btn btn-primario btn-bloco" disabled={enviando || !pronto} aria-busy={enviando}>
          {enviando ? <><span className="spinner-botao" aria-hidden="true" /> Entrando…</> : 'Entrar'}
        </button>
        {demorando && (
          <p className="dica login-espera" role="status">Conferindo… depois de senhas erradas o servidor leva alguns segundos.</p>
        )}

        <button type="button" className="login-link" onClick={trocarModo}>
          {emergencia ? 'Voltar para usuário e senha' : 'Entrar com senha de emergência'}
        </button>
      </form>
    </div>
  );
}
