import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';

const ticketMock = vi.fn();
vi.mock('../hooks/useSSEData', () => ({ definirTicketSse: (v) => ticketMock(v) }));

import { AuthProvider, useAuth, usePode } from './AuthContext';
import { EVENTO_TROCAR_SENHA } from '../api/client';

// fetch falso por rota: cada teste diz o que o backend responde.
function resposta(status, corpo) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(corpo),
  });
}
let rotas;
const fetchMock = vi.fn((url, opts = {}) => {
  const chave = `${opts.method || 'GET'} ${url.replace(/^https?:\/\/[^/]+/, '')}`;
  const r = rotas[chave];
  if (!r) return resposta(404, { erro: 'nao existe' });
  return typeof r === 'function' ? r(opts) : resposta(...r);
});

let auth;
function Sonda() {
  auth = useAuth();
  const pode = usePode();
  if (auth.carregando) return <span>carregando</span>;
  if (!auth.autenticado) return <span>login</span>;
  return (
    <span>
      {auth.precisaTrocarSenha ? 'trocar' : 'painel'}|{auth.eu?.nome}|{pode('baixar') ? 'baixa' : 'sem-baixa'}|{pode('usuarios.gerenciar') ? 'gerencia' : 'nao-gerencia'}
    </span>
  );
}

const EU_TECNICO = {
  id: 'maria', nome: 'Maria', papeis: ['tecnico_campo'], acesso_total: false, dono: false,
  permissoes: ['baixar', 'painel.ver'], limites: {}, pops: ['*'], trocar_senha: false,
  emergencia: false, legado: false, flags: { permissoes_ativas: true, sse_publico: false, aceitar_token_legado: true },
};

describe('AuthContext', () => {
  beforeEach(() => {
    localStorage.clear();
    rotas = {};
    fetchMock.mockClear();
    ticketMock.mockReset();
    globalThis.fetch = fetchMock;
  });
  afterEach(() => cleanup());

  it('sem token: vai para o login sem perguntar nada ao backend', async () => {
    render(<AuthProvider><Sonda /></AuthProvider>);
    expect(await screen.findByText('login')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('backend novo: /auth/eu define pode() e liga o ticket do SSE pela flag', async () => {
    localStorage.setItem('jme_token', 't1');
    rotas['GET /api/auth/eu'] = [200, EU_TECNICO];
    render(<AuthProvider><Sonda /></AuthProvider>);
    expect(await screen.findByText('painel|Maria|baixa|nao-gerencia')).toBeTruthy();
    expect(ticketMock).toHaveBeenLastCalledWith(true);
  });

  it('backend antigo (404 no /auth/eu): vira o dono de sempre, acesso total, SSE publico', async () => {
    localStorage.setItem('jme_token', 'antigo');
    render(<AuthProvider><Sonda /></AuthProvider>);
    expect(await screen.findByText('painel|Administrador|baixa|gerencia')).toBeTruthy();
    expect(auth.eu.backendAntigo).toBe(true);
    expect(ticketMock).toHaveBeenLastCalledWith(false);
  });

  it('token vencido (401 no /auth/eu): login e token apagado', async () => {
    localStorage.setItem('jme_token', 'velho');
    rotas['GET /api/auth/eu'] = [401, { erro: 'x' }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    expect(await screen.findByText('login')).toBeTruthy();
    expect(localStorage.getItem('jme_token')).toBeNull();
  });

  it('login de pessoa manda {login, senha}; senha temporaria abre a troca obrigatoria', async () => {
    let corpoLogin = null;
    rotas['POST /api/auth/login'] = (opts) => {
      corpoLogin = JSON.parse(opts.body);
      return resposta(200, { token: 'novo', expiraEm: '12h', trocar_senha: true, usuario: { id: 'maria' } });
    };
    rotas['GET /api/auth/eu'] = [200, { ...EU_TECNICO, trocar_senha: true }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText('login');
    await act(async () => { await auth.entrar({ login: ' Maria ', senha: 'temp-123' }); });
    expect(corpoLogin).toEqual({ login: 'maria', senha: 'temp-123' });
    expect(localStorage.getItem('jme_token')).toBe('novo');
    expect(screen.getByText(/^trocar\|Maria/)).toBeTruthy();
    expect(auth.temSenhaTemporaria()).toBe(true);

    // trocar: usa a senha temporaria guardada em memoria e grava o token novo
    let corpoTroca = null;
    rotas['POST /api/auth/trocar-senha'] = (opts) => { corpoTroca = JSON.parse(opts.body); return resposta(200, { ok: true, token: 'depois' }); };
    rotas['GET /api/auth/eu'] = [200, EU_TECNICO];
    await act(async () => { await auth.trocarSenha('', 'senha-nova-longa'); });
    expect(corpoTroca).toEqual({ senha_atual: 'temp-123', senha_nova: 'senha-nova-longa' });
    expect(localStorage.getItem('jme_token')).toBe('depois');
    expect(screen.getByText('painel|Maria|baixa|nao-gerencia')).toBeTruthy();
  });

  it('emergencia manda so {senha} (o mesmo corpo de antes) e marca a sessao', async () => {
    let corpoLogin = null;
    rotas['POST /api/auth/login'] = (opts) => { corpoLogin = JSON.parse(opts.body); return resposta(200, { token: 'em', expiraEm: '7d', emergencia: true }); };
    rotas['GET /api/auth/eu'] = [200, { id: 'emergencia', nome: 'Entrada de emergencia', papeis: ['emergencia'], acesso_total: true, dono: true, permissoes: ['*'], emergencia: true, flags: {} }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText('login');
    await act(async () => { await auth.entrar({ senha: 'admin' }); });
    expect(corpoLogin).toEqual({ senha: 'admin' });
    expect(auth.eu.emergencia).toBe(true);
  });

  it('login errado propaga a frase do backend', async () => {
    rotas['POST /api/auth/login'] = [401, { erro: 'Usuário ou senha inválidos' }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText('login');
    await expect(auth.entrar({ login: 'x', senha: 'y' })).rejects.toThrow('Usuário ou senha inválidos');
  });

  it('login travado (429) mostra a frase do backend, ou uma nossa', async () => {
    rotas['POST /api/auth/login'] = [429, { erro: 'Muitas tentativas neste usuário. Espere 15 minutos.' }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText('login');
    await expect(auth.entrar({ login: 'x', senha: 'y' })).rejects.toThrow('Muitas tentativas neste usuário');
    rotas['POST /api/auth/login'] = [429, { codigo: 'emergencia_travada' }];
    const err = await auth.entrar({ senha: 'y' }).catch(e => e);
    expect(err.status).toBe(429);
    expect(err.codigo).toBe('emergencia_travada');
    expect(err.message).toMatch(/Muitas tentativas/);
  });

  it('403 trocar_senha no meio do uso volta para a troca; 401 volta para o login', async () => {
    localStorage.setItem('jme_token', 't1');
    rotas['GET /api/auth/eu'] = [200, EU_TECNICO];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText(/^painel/);
    act(() => { window.dispatchEvent(new CustomEvent(EVENTO_TROCAR_SENHA)); });
    expect(screen.getByText(/^trocar/)).toBeTruthy();
    act(() => { window.dispatchEvent(new CustomEvent('jme:sessao-expirada')); });
    await waitFor(() => expect(screen.getByText('login')).toBeTruthy());
  });

  it('senha temporaria nao sobrevive a sessao expirada nem ao proximo login', async () => {
    rotas['POST /api/auth/login'] = [200, { token: 'a', trocar_senha: true }];
    rotas['GET /api/auth/eu'] = [200, { ...EU_TECNICO, trocar_senha: true }];
    rotas['POST /api/auth/trocar-senha'] = [200, { ok: true }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText('login');
    await act(async () => { await auth.entrar({ login: 'maria', senha: 'temp-da-maria' }); });
    act(() => { window.dispatchEvent(new CustomEvent('jme:sessao-expirada')); });
    await screen.findByText('login');
    // outra pessoa entra no mesmo navegador, sem trocar_senha no login
    rotas['POST /api/auth/login'] = [200, { token: 'b' }];
    await act(async () => { await auth.entrar({ login: 'joao', senha: 'definitiva' }); });
    fetchMock.mockClear();
    await act(async () => { await auth.trocarSenha('', 'nova-senha-123').catch(() => {}); });
    const envio = fetchMock.mock.calls.find(([u]) => u.endsWith('/api/auth/trocar-senha'));
    expect(JSON.parse(envio[1].body).senha_atual).toBe('');
  });

  it('sair de todos chama o backend e limpa a sessao local', async () => {
    localStorage.setItem('jme_token', 't1');
    rotas['GET /api/auth/eu'] = [200, EU_TECNICO];
    rotas['POST /api/auth/sair-de-todos'] = [200, { ok: true }];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText(/^painel/);
    await act(async () => { await auth.sairDeTodos(); });
    expect(fetchMock.mock.calls.some(([u, o]) => u.endsWith('/api/auth/sair-de-todos') && o.method === 'POST')).toBe(true);
    expect(localStorage.getItem('jme_token')).toBeNull();
    expect(screen.getByText('login')).toBeTruthy();
  });

  it('rascunho do cadastro (dado pessoal) some ao sair e quando a sessão expira', async () => {
    localStorage.setItem('jme_token', 't1');
    localStorage.setItem('jme_rascunho_novo_cliente:u1', '{}');
    localStorage.setItem('jme_rascunho_novo_cliente:u2', '{}');
    localStorage.setItem('jme_pop_selecionado', 'JME');
    rotas['GET /api/auth/eu'] = [200, EU_TECNICO];
    render(<AuthProvider><Sonda /></AuthProvider>);
    await screen.findByText(/^painel/);
    act(() => { auth.sair(); });
    expect(localStorage.getItem('jme_rascunho_novo_cliente:u1')).toBeNull();
    expect(localStorage.getItem('jme_rascunho_novo_cliente:u2')).toBeNull();
    expect(localStorage.getItem('jme_pop_selecionado')).toBe('JME');

    localStorage.setItem('jme_rascunho_novo_cliente:u1', '{}');
    act(() => { window.dispatchEvent(new CustomEvent('jme:sessao-expirada')); });
    expect(localStorage.getItem('jme_rascunho_novo_cliente:u1')).toBeNull();
  });

  it('usePode fora do provider libera tudo (componente testado isolado)', () => {
    let valor;
    function Solto() { valor = usePode()('qualquer'); return null; }
    render(<Solto />);
    expect(valor).toBe(true);
  });
});
