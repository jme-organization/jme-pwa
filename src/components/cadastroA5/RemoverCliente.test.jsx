import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), patch: vi.fn() },
  getToken: () => 'tk',
}));

let eu;
vi.mock('../../contexts/AuthContext', () => ({
  useEu: () => eu,
  usePode: () => () => true,
}));

import { FichaCliente } from '../clientes/FichaCliente';
import { esquecerEstadoCadastro } from '../../hooks/useCadastroEstado';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const FICHA = {
  cliente: { id: '55', nome: 'Ana (cópia)' },
  contrato: { id: '101', pop: 'JME-PE', plano: 'Fibra 300', status: 'Cancelado', login: 'ana' },
  outros_contratos: [], cobrado_pelo_painel: false,
  financeiro: { disponivel: false }, conexao: { disponivel: false }, tipo: 'fibra', onu: { disponivel: false }, onu_sgp: null,
};
const CONTRATO = { id: '101', cliente_id: '55', versao: 3, status: 'cancelado', autoridade_registro: 'nosso', autoridade_rede: 'sgp', transicoes_possiveis: [], servicos: [] };
const CLIENTE = { id: '55', versao: 4, nome: 'Ana Souza', tipo: 'PF', cpfcnpj: '52998224725', registro_editavel: true, contatos_lista: [] };

let cliente;
function servir() {
  getMock.mockImplementation((url) => {
    if (url === '/api/gestao/cliente/101') return Promise.resolve(FICHA);
    if (url === '/api/cadastro/contratos/101') return Promise.resolve({ ok: true, contrato: CONTRATO });
    if (url === '/api/cadastro/clientes/55') return Promise.resolve({ ok: true, cliente, contratos: [CONTRATO] });
    if (url.startsWith('/api/cadastro/clientes/55/anotacoes')) return Promise.resolve({ ok: true, itens: [], alertas: [] });
    if (url.startsWith('/api/cadastro/contratos/101/status')) return Promise.resolve({ ok: true, historico: [] });
    if (url === '/api/cadastro/estado') return Promise.resolve({ ok: true, ligado: true, transicoes: {}, ponte_status: [] });
    return Promise.reject(erroHttp(404));
  });
}
const onAba = vi.fn();
const abrir = () => render(<MemoryRouter><FichaCliente id="101" aba="resumo" onAba={onAba} onFechar={vi.fn()} /></MemoryRouter>);
const abrirMenu = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Mais ações do cliente' }));
  fireEvent.click(screen.getByRole('menuitem', { name: /Remover cliente/ }));
};

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  onAba.mockReset();
  esquecerEstadoCadastro();
  eu = { nome: 'Dono', acesso_total: true, permissoes: [] };
  cliente = CLIENTE;
  servir();
});
afterEach(cleanup);

describe('Remover cliente — menu da ficha', () => {
  it('só acesso total vê o "⋯"; registro do SGP ou já removido também não', async () => {
    abrir();
    expect(await screen.findByRole('button', { name: 'Mais ações do cliente' })).toBeTruthy();
    cleanup();
    eu = { nome: 'Técnico', acesso_total: false, permissoes: ['clientes.ver'] };
    abrir();
    await screen.findByRole('heading', { name: 'Ana Souza' });
    expect(screen.queryByRole('button', { name: 'Mais ações do cliente' })).toBeNull();
    cleanup();
    eu = { nome: 'Dono', acesso_total: true, permissoes: [] };
    cliente = { ...CLIENTE, registro_editavel: false };
    abrir();
    await screen.findByRole('heading', { name: 'Ana Souza' });
    expect(screen.queryByRole('button', { name: 'Mais ações do cliente' })).toBeNull();
  });

  it('Escape fecha só o menu (não a ficha)', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Mais ações do cliente' }));
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Ficha do cliente' })).toBeTruthy();
  });
});

describe('Remover cliente — folha', () => {
  it('bloqueios aparecem antes de tudo, com link para o contrato; sem campo de confirmação', async () => {
    postMock.mockResolvedValue({
      ok: true, pode_remover: false, confirmacao: '55',
      bloqueios: [{ codigo: 'contrato_nao_cancelado', contrato_id: '202', status: 'ativo' }, { codigo: 'muitos_contratos' }],
    });
    abrir();
    await abrirMenu();
    expect(await screen.findByText('Ainda não dá para remover')).toBeTruthy();
    expect(screen.getByText('Contrato 202 está ativo: cancele antes.')).toBeTruthy();
    expect(screen.getByText(/20 contratos ou mais/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir contrato 202' }).getAttribute('href')).toMatch(/ficha=202/);
    expect(screen.queryByLabelText(/Digite o número do cliente/)).toBeNull();
    expect(postMock).toHaveBeenCalledWith('/api/cadastro/clientes/55/remover/simular', {}, 30000);
  });

  it('livre: motivo + número digitado habilitam o vermelho; manda confirmação, motivo e chave', async () => {
    postMock.mockImplementation((url) => Promise.resolve(url.endsWith('/simular')
      ? { ok: true, pode_remover: true, confirmacao: '55', bloqueios: [], contratos: [{ id: '101', status: 'cancelado' }], aplicar_no_sgp: true }
      : { ok: true, cliente_id: '55', removido: { em: '2026-12-06T10:00:00Z' }, aplicar_no_sgp: [{ estado: 'aplicar_no_sgp', pendencia_id: 'x' }] }));
    abrir();
    await abrirMenu();
    const folha = within(await screen.findByRole('dialog', { name: 'Remover cliente' }));
    expect(await folha.findByText(/O único contrato está cancelado/)).toBeTruthy();
    expect(folha.getByText(/vira tarefa em “Aplicar no SGP”/)).toBeTruthy();
    const botao = folha.getByRole('button', { name: /Remover cliente/ });
    expect(botao.className).toMatch(/acao-btn--definitivo/);
    expect(botao.disabled).toBe(true);
    fireEvent.change(folha.getByLabelText(/Digite o número do cliente/), { target: { value: '56' } });
    expect(botao.disabled).toBe(true);
    fireEvent.change(folha.getByLabelText(/Digite o número do cliente/), { target: { value: '55' } });
    expect(botao.disabled).toBe(false);
    fireEvent.click(botao);
    expect(await folha.findByText(/pelo menos 3 letras/)).toBeTruthy();
    fireEvent.change(folha.getByLabelText('Motivo'), { target: { value: 'cadastro duplicado' } });
    fireEvent.click(botao);
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    const [url, corpo] = postMock.mock.calls[1];
    expect(url).toBe('/api/cadastro/clientes/55/remover');
    expect(corpo).toMatchObject({ confirmacao: '55', motivo: 'cadastro duplicado' });
    expect(corpo.chave).toMatch(/^rmcli-/);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Remover cliente' })).toBeNull());
    expect(onAba).toHaveBeenCalledWith('dados');
  });

  it('409 com pendências na hora de remover: troca para a lista de bloqueios', async () => {
    postMock.mockImplementation((url) => (url.endsWith('/simular')
      ? Promise.resolve({ ok: true, pode_remover: true, confirmacao: '55', bloqueios: [], contratos: [] })
      : Promise.reject(erroHttp(409, { codigo: 'cliente_com_pendencias', bloqueios: [{ codigo: 'carne_ativo', contrato_id: '101' }] }))));
    abrir();
    await abrirMenu();
    const folha = within(await screen.findByRole('dialog', { name: 'Remover cliente' }));
    fireEvent.change(await folha.findByLabelText('Motivo'), { target: { value: 'duplicado' } });
    fireEvent.change(folha.getByLabelText(/Digite o número do cliente/), { target: { value: '55' } });
    fireEvent.click(folha.getByRole('button', { name: /Remover cliente/ }));
    expect(await folha.findByText(/carnê Efí ativo no contrato 101/)).toBeTruthy();
    expect(folha.queryByLabelText('Motivo')).toBeNull();
  });
});
