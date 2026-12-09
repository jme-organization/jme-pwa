import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';
import { CATALOGO } from '../../utils/acesso.fixture';

const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  EVENTO_PERMISSAO: 'jme:precisa-permissao',
  api: { post: (...a) => postMock(...a) },
}));
vi.mock('../../api/acesso', () => ({ obterCatalogo: () => Promise.resolve(CATALOGO) }));
let euMock;
vi.mock('../../contexts/AuthContext', () => ({ useEu: () => euMock }));

import { PedirPermissao } from './PedirPermissao';
import { EVENTO_TOAST } from '../../utils/toast';

const PESSOA = { id: 'maria', nome: 'Maria', papeis: ['tecnico_campo'], emergencia: false, legado: false, backendAntigo: false };
const RECUSA = {
  erro: 'x', codigo: 'precisa_permissao', permissao: 'baixar', alvo: 'cliente_id:77',
  parametros: { retroativo_dias: 5 }, limite: { chave: 'baixar.retroativo_dias', maximo: 0, pedido: 5 }, pedido_possivel: true,
};
const recusar = (corpo) => act(async () => { window.dispatchEvent(new CustomEvent('jme:precisa-permissao', { detail: corpo })); });

describe('PedirPermissao (403 global)', () => {
  let toasts;
  const aoToast = (e) => toasts.push(e.detail);
  beforeEach(() => {
    postMock.mockReset();
    euMock = PESSOA;
    toasts = [];
    window.addEventListener(EVENTO_TOAST, aoToast);
  });
  afterEach(() => { cleanup(); window.removeEventListener(EVENTO_TOAST, aoToast); });

  it('abre com a frase do catalogo, exige motivo e manda de volta permissao/alvo/parametros', async () => {
    postMock.mockResolvedValue({ pedido: { id: 'p1' } });
    render(<PedirPermissao />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await recusar(RECUSA);
    expect(await screen.findByText('Você não tem permissão para dar baixa em mensalidade.')).toBeTruthy();
    expect(screen.getByText(/limite é 0, a ação pediu 5/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir permissão' }));
    expect(screen.getByRole('alert').textContent).toMatch(/motivo/);
    expect(postMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Por que você precisa?'), { target: { value: 'pagou na sexta' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir permissão' })); });

    expect(postMock).toHaveBeenCalledWith('/api/permissoes/pedidos', {
      permissao: 'baixar', alvo: 'cliente_id:77', parametros: { retroativo_dias: 5 }, motivo: 'pagou na sexta',
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toasts[0].texto).toMatch(/Pedido enviado/);
  });

  it('erro do backend fica dentro do dialogo para tentar de novo', async () => {
    postMock.mockRejectedValue(new Error('Já existe um pedido igual esperando'));
    render(<PedirPermissao />);
    await recusar(RECUSA);
    fireEvent.change(await screen.findByLabelText('Por que você precisa?'), { target: { value: 'motivo longo' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pedir permissão' })); });
    expect(screen.getByRole('alert').textContent).toBe('Já existe um pedido igual esperando');
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });

  it('sem_permissao (nao pedivel) so explica; Entendi fecha', async () => {
    render(<PedirPermissao />);
    await recusar({ codigo: 'sem_permissao', permissao: 'usuarios.gerenciar', pedido_possivel: false });
    expect(await screen.findByText(/criar e editar usuarios/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pedir permissão' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('sessao de emergencia nao oferece pedido (o backend so aceita pessoa)', async () => {
    euMock = { ...PESSOA, emergencia: true };
    render(<PedirPermissao />);
    await recusar(RECUSA);
    expect(await screen.findByText(/Esta entrada não pede permissão/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pedir permissão' })).toBeNull();
  });
});
