import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { CATALOGO } from '../../utils/acesso.fixture';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({ api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) } }));
const mudouMock = vi.fn();
vi.mock('../../api/acesso', () => ({ avisarPedidosMudou: () => mudouMock() }));

import { Pedidos } from './Pedidos';

const PEDIDO = {
  id: 'p1', usuario_id: 'maria', nome: 'Maria', permissao: 'baixar', alvo: 'cliente_id:77',
  parametros: { retroativo_dias: 5 }, motivo: 'pagou sexta', status: 'pendente', criado_em: '2026-12-06T17:00:00Z',
};

describe('Pedidos', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    mudouMock.mockReset();
    getMock.mockResolvedValue({ pedidos: [PEDIDO] });
    postMock.mockResolvedValue({ pedido: { ...PEDIDO, status: 'aprovado' } });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('lista os pendentes com quem, o que (em portugues), alvo, parametros e motivo', async () => {
    render(<Pedidos catalogo={CATALOGO} />);
    expect(await screen.findByText('Quer dar baixa em mensalidade')).toBeTruthy();
    expect(getMock).toHaveBeenCalledWith('/api/permissoes/pedidos?status=pendente');
    expect(screen.getByText('pagou sexta')).toBeTruthy();
    expect(screen.getByText('retroativo dias: 5')).toBeTruthy();
    expect(screen.getByText('Alcance: cliente_id:77')).toBeTruthy();
  });

  it('aprovar "so desta vez" manda validade uma_vez, recarrega e avisa o badge', async () => {
    render(<Pedidos catalogo={CATALOGO} />);
    await screen.findByText('Quer dar baixa em mensalidade');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aprovar' })); });
    expect(postMock).toHaveBeenCalledWith('/api/permissoes/pedidos/p1/aprovar', { validade: 'uma_vez' });
    expect(mudouMock).toHaveBeenCalled();
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('aprovar "ate" um dia manda o fim do dia em ISO', async () => {
    render(<Pedidos catalogo={CATALOGO} />);
    await screen.findByText('Quer dar baixa em mensalidade');
    fireEvent.click(screen.getByRole('radio', { name: 'Até' }));
    const futuro = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText('Vale até o dia'), { target: { value: futuro } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aprovar' })); });
    expect(postMock).toHaveBeenCalledWith('/api/permissoes/pedidos/p1/aprovar', { validade: new Date(Date.parse(`${futuro}T23:59:59-03:00`)).toISOString() });
  });

  it('data alem de 7 dias nao chega no backend', async () => {
    render(<Pedidos catalogo={CATALOGO} />);
    await screen.findByText('Quer dar baixa em mensalidade');
    fireEvent.click(screen.getByRole('radio', { name: 'Até' }));
    const longe = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText('Vale até o dia'), { target: { value: longe } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aprovar' })); });
    expect(postMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/7 dias/);
  });

  it('pedido SEM alvo: aprovador ve "qualquer", e o prazo e no maximo 24 h', async () => {
    getMock.mockResolvedValue({ pedidos: [{ ...PEDIDO, alvo: null, alcance: 'sem alvo = qualquer' }] });
    render(<Pedidos catalogo={CATALOGO} />);
    expect(await screen.findByText('Alcance: sem alvo = qualquer')).toBeTruthy();
    expect(screen.getByText(/libera para qualquer cliente ou ONU/)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Até' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Por 24 horas' }));
    const antes = Date.now();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Aprovar' })); });
    const ate = Date.parse(postMock.mock.calls[0][1].validade);
    expect(ate - antes).toBeLessThanOrEqual(24 * 3600000);
    expect(ate - antes).toBeGreaterThan(23 * 3600000);
  });

  it('status em_uso aparece em portugues', async () => {
    getMock.mockResolvedValue({ pedidos: [{ ...PEDIDO, status: 'em_uso' }] });
    render(<Pedidos catalogo={CATALOGO} />);
    expect(await screen.findByText('Em uso agora')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aprovar' })).toBeNull();
  });

  it('negar manda para /negar sem corpo de validade', async () => {
    render(<Pedidos catalogo={CATALOGO} />);
    await screen.findByText('Quer dar baixa em mensalidade');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Negar' })); });
    expect(postMock).toHaveBeenCalledWith('/api/permissoes/pedidos/p1/negar', {});
  });

  it('"Todos" lista sem filtro; vazio explica', async () => {
    getMock.mockResolvedValue({ pedidos: [] });
    render(<Pedidos catalogo={CATALOGO} />);
    expect(await screen.findByText('Nenhum pedido esperando.')).toBeTruthy();
    await act(async () => { fireEvent.click(within(screen.getByRole('group', { name: 'Quais pedidos' })).getByRole('button', { name: 'Todos' })); });
    expect(getMock).toHaveBeenLastCalledWith('/api/permissoes/pedidos');
    expect(await screen.findByText('Nenhum pedido ainda.')).toBeTruthy();
  });
});
