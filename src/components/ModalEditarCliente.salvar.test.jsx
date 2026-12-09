import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const put = vi.fn();
vi.mock('../api/client', () => ({ api: { get: vi.fn(), post: vi.fn(), put: (...a) => put(...a) } }));

import { ModalEditarCliente } from './ModalEditarCliente';

afterEach(cleanup);

describe('ModalEditarCliente: salvar', () => {
  it('o PUT de edicao nao manda status (so as rotas proprias mudam)', async () => {
    put.mockResolvedValue({ id: 'c1' });
    const cliente = { id: 'c1', nome: 'Ana', telefone: '81999990000', dia_vencimento: 10, status: 'pendente' };
    render(<ModalEditarCliente cliente={cliente} baseId="b1" onClose={vi.fn()} onSalvo={vi.fn()} />);
    fireEvent.click(screen.getByText(/Salvar/));
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][1]).not.toHaveProperty('status');
    expect(put.mock.calls[0][1].nome).toBe('Ana');
  });
});
