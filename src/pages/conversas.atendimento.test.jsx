import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
  getToken: () => 'tk',
}));

// Dados de mentira: nenhum nome ou telefone real.
const CONVERSA = { numero: '5581900000001', nome_contato: 'Contato Teste', status: 'aberta', nao_lidas: 0 };
// Referencias estaveis: a tela relê a conversa aberta quando `data` muda.
const LEITURAS = {
  '/api/conversas': { data: { conversas: [CONVERSA] }, loading: false, error: null, refetch: () => {} },
  '/api/chamados': { data: [], loading: false, error: null, refetch: () => {} },
};
vi.mock('../hooks/useSSEData', () => ({
  useSSEData: (url) => LEITURAS[url],
  useAoMudarRecurso: () => {},
  aoReconectarSse: () => () => {},
}));

let permissoes = null;
vi.mock('../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
  useEu: () => ({ id: 'ana', nome: 'Ana' }),
}));

import { PageConversas } from './conversas';
import { esquecerConfigAtendimento } from '../hooks/useAtendimentoEstado';

const erroHttp = (status) => Object.assign(new Error(`HTTP ${status}`), { status, corpo: {} });
const CONFIG = {
  ok: true, setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }],
  tipos: [{ id: 'sem_conexao', nome: 'Sem conexão', ativo: true, setor_padrao: 'suporte', prioridade_padrao: 'alta' }],
  classificacoes: [], origens: [{ id: 'whatsapp', nome: 'WhatsApp', ativo: true }], sla: {}, versoes: {},
};

function servir(config) {
  getMock.mockImplementation((url) => {
    if (url === '/api/atendimento/config') return config();
    if (url.startsWith('/api/conversas/')) return Promise.resolve({ mensagens: [] });
    return Promise.reject(erroHttp(404));
  });
}

async function abrirConversa() {
  render(<MemoryRouter><PageConversas /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Contato Teste/ }));
  await screen.findByText('Nenhuma mensagem registrada');
}

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); esquecerConfigAtendimento(); permissoes = null;
  window.Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe('conversa e o atendimento novo', () => {
  it('fatia desligada (404): a conversa mantem o "Virar chamado" de antes', async () => {
    servir(() => Promise.reject(erroHttp(404)));
    await abrirConversa();
    expect(await screen.findByRole('button', { name: /Virar chamado/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Abrir ocorrência/ })).toBeNull();
  });

  it('sem ocorrencia.abrir: continua o "Virar chamado"', async () => {
    permissoes = ['atendimento.ver', 'atendimento.operar', 'ocorrencia.ver'];
    servir(() => Promise.resolve(CONFIG));
    await abrirConversa();
    expect(await screen.findByRole('button', { name: /Virar chamado/ })).toBeTruthy();
  });

  it('estado ainda carregando ou com erro: nenhum dos dois botoes', async () => {
    servir(() => new Promise(() => {}));
    await abrirConversa();
    expect(screen.queryByRole('button', { name: /Virar chamado/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Abrir ocorrência/ })).toBeNull();
    cleanup();
    esquecerConfigAtendimento();
    servir(() => Promise.reject(erroHttp(500)));
    await abrirConversa();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('button', { name: /Virar chamado/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Abrir ocorrência/ })).toBeNull();
  });

  it('origem whatsapp desativada no cadastro: abre sem origem (a folha pergunta)', async () => {
    servir(() => Promise.resolve({ ...CONFIG, origens: [{ id: 'whatsapp', nome: 'WhatsApp', ativo: false }, { id: 'telefone', nome: 'Telefone', ativo: true }] }));
    postMock.mockResolvedValue({ ok: true, ocorrencia: { id: 'o1', protocolo: '2026-000001' } });
    await abrirConversa();
    fireEvent.click(await screen.findByRole('button', { name: /Abrir ocorrência/ }));
    const folha = await screen.findByRole('dialog', { name: 'Abrir ocorrência' });
    expect(within(folha).getByLabelText('Por onde chegou')).toBeTruthy();
    fireEvent.change(within(folha).getByLabelText('Tipo'), { target: { value: 'sem_conexao' } });
    fireEvent.change(within(folha).getByLabelText('O que o cliente relatou'), { target: { value: 'Sem sinal' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Abrir ocorrência' }));
    await screen.findByTestId('protocolo');
    const [, corpo] = postMock.mock.calls.find(([u]) => u === '/api/atendimento/ocorrencias');
    expect(corpo.origem).toBeUndefined();
    expect(corpo.conversa_numero).toBe('5581900000001');
  });

  it('fatia ligada: abre ocorrencia com origem whatsapp e o protocolo aparece', async () => {
    servir(() => Promise.resolve(CONFIG));
    postMock.mockResolvedValue({ ok: true, ocorrencia: { id: 'o1', protocolo: '2026-000001', prioridade: 'alta', setor: 'suporte' } });
    await abrirConversa();
    fireEvent.click(await screen.findByRole('button', { name: /Abrir ocorrência/ }));
    expect(screen.queryByRole('button', { name: /Virar chamado/ })).toBeNull();
    const folha = await screen.findByRole('dialog', { name: 'Abrir ocorrência' });
    expect(within(folha).getByText('WhatsApp')).toBeTruthy();
    fireEvent.change(within(folha).getByLabelText('Tipo'), { target: { value: 'sem_conexao' } });
    fireEvent.change(within(folha).getByLabelText('O que o cliente relatou'), { target: { value: 'Sem sinal' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Abrir ocorrência' }));
    expect((await screen.findByTestId('protocolo')).textContent).toBe('2026-000001');
    const [url, corpo] = postMock.mock.calls.find(([u]) => u === '/api/atendimento/ocorrencias');
    expect(url).toBe('/api/atendimento/ocorrencias');
    expect(corpo).toMatchObject({
      origem: 'whatsapp', conversa_numero: '5581900000001', tipo: 'sem_conexao',
      contato: { nome: 'Contato Teste', telefone: '5581900000001' },
    });
  });
});
