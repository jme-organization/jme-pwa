// src/contexts/AuthContext.jsx — quem entrou e o que pode.
//
// Depois do login (e ao abrir o painel com token guardado) pergunta ao backend
// GET /api/auth/eu. Backend antigo (sem a rota) = o dono de sempre, acesso
// total. `pode(perm)` so decide o que APARECE: quem barra e o backend.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  api, getToken, setToken, login as loginApi, buscarEu, trocarSenha as trocarSenhaApi,
  EVENTO_TROCAR_SENHA,
} from '../api/client';
import { esquecerCatalogo } from '../api/acesso';
import { definirTicketSse } from '../hooks/useSSEData';
import { EU_BACKEND_ANTIGO, normalizarEu, pode as podeEu } from '../utils/acesso';
import { limparTodosRascunhos } from '../utils/novoCliente';

const AuthContext = createContext(null);

// Resposta do /api/auth/eu -> perfil. `fora` (rede caiu ao abrir) segue como o
// dono de sempre: escondendo tudo, o dono ficaria trancado fora do proprio
// painel por uma oscilacao; o backend continua barrando o que nao pode.
function perfilDe(r) {
  if (r.estado === 'ok') return normalizarEu(r.eu) || EU_BACKEND_ANTIGO;
  return EU_BACKEND_ANTIGO;
}

export function AuthProvider({ children }) {
  const [autenticado, setAutenticado] = useState(!!getToken());
  const [carregando, setCarregando] = useState(true);
  const [eu, setEu] = useState(null);
  const [precisaTrocarSenha, setPrecisaTrocarSenha] = useState(false);
  // A senha temporaria que acabou de ser digitada: a tela de troca nao pede de
  // novo. So em memoria, e some assim que a troca acontece.
  const senhaTemporaria = useRef('');

  const aplicar = useCallback((r) => {
    if (r.estado === 'sem_sessao') {
      definirTicketSse(false);
      setEu(null);
      setAutenticado(false);
      return false;
    }
    const perfil = perfilDe(r);
    // Antes de montar o app: o primeiro EventSource ja sai no modo certo.
    definirTicketSse(perfil.flags?.sse_publico === false);
    setEu(perfil);
    setPrecisaTrocarSenha(Boolean(perfil.trocar_senha));
    setAutenticado(true);
    return true;
  }, []);

  // Ao abrir: o token guardado pode ter vencido ou sido revogado.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = await buscarEu();
      if (!vivo) return;
      aplicar(r);
      setCarregando(false);
    })();
    return () => { vivo = false; };
  }, [aplicar]);

  // Qualquer 401 no meio do uso derruba pra tela de login (o client.js emite).
  useEffect(() => {
    // Rascunho do cadastro tem dado pessoal: sessao que cai leva ele junto.
    const aoExpirar = () => { senhaTemporaria.current = ''; limparTodosRascunhos(); setAutenticado(false); setEu(null); };
    const aoTrocar = () => setPrecisaTrocarSenha(true);
    window.addEventListener('jme:sessao-expirada', aoExpirar);
    window.addEventListener(EVENTO_TROCAR_SENHA, aoTrocar);
    return () => {
      window.removeEventListener('jme:sessao-expirada', aoExpirar);
      window.removeEventListener(EVENTO_TROCAR_SENHA, aoTrocar);
    };
  }, []);

  // credenciais: { login, senha } (pessoa) ou { senha } (emergencia).
  const entrar = useCallback(async (credenciais) => {
    senhaTemporaria.current = '';
    const corpo = await loginApi(credenciais);
    const r = await buscarEu();
    // A resposta do login ja diz emergencia/trocar_senha; o /auth/eu confirma.
    if (r.estado !== 'ok' && corpo?.emergencia) {
      r.estado = 'ok';
      r.eu = { id: 'emergencia', papeis: ['emergencia'], acesso_total: true, dono: true, emergencia: true, permissoes: ['*'] };
    }
    aplicar(r);
    if (corpo?.trocar_senha) {
      senhaTemporaria.current = credenciais?.senha || '';
      setPrecisaTrocarSenha(true);
    }
    return corpo;
  }, [aplicar]);

  const sair = useCallback(() => {
    setToken(null);
    limparTodosRascunhos();
    esquecerCatalogo();
    definirTicketSse(false);
    senhaTemporaria.current = '';
    setEu(null);
    setPrecisaTrocarSenha(false);
    setAutenticado(false);
  }, []);

  const sairDeTodos = useCallback(async () => {
    await api.post('/api/auth/sair-de-todos');
    sair();
  }, [sair]);

  const trocarSenha = useCallback(async (atual, nova) => {
    await trocarSenhaApi(atual || senhaTemporaria.current, nova);
    senhaTemporaria.current = '';
    setPrecisaTrocarSenha(false);
    aplicar(await buscarEu());
  }, [aplicar]);

  const pode = useCallback((perm) => podeEu(eu, perm), [eu]);

  const valor = useMemo(() => ({
    autenticado, carregando, eu, pode, precisaTrocarSenha,
    temSenhaTemporaria: () => Boolean(senhaTemporaria.current),
    entrar, sair, sairDeTodos, trocarSenha,
  }), [autenticado, carregando, eu, pode, precisaTrocarSenha, entrar, sair, sairDeTodos, trocarSenha]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}

// Para componentes de tela: fora do provider (teste de componente isolado)
// tudo aparece, que e o comportamento de antes desta fase.
const PODE_TUDO = () => true;
export function usePode() {
  return useContext(AuthContext)?.pode || PODE_TUDO;
}

/** Contexto ou null (componente de casca que tambem roda em teste sem provider). */
export function useAuthOpcional() {
  return useContext(AuthContext);
}

export function useEu() {
  return useContext(AuthContext)?.eu || null;
}
