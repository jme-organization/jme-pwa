import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../api/client', () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock('./PainelDatas', () => ({ PainelDatas: ({ carneOrigem }) => <div data-testid="origem">{String(carneOrigem)}</div> }));
vi.mock('./efi/AbaCarneEfi', () => ({ AbaCarneEfi: ({ onGerado }) => <button onClick={onGerado}>gerou</button> }));

import { ModalEditarCliente } from './ModalEditarCliente';

afterEach(cleanup);

const clienteBase = { id: 'c1', nome: 'Ana', telefone: '81999990000', dia_vencimento: 10, status: 'pendente' };

describe('ModalEditarCliente: carne_origem depois de gerar o carnê', () => {
  it('sem carne_origem, gerar o carnê Efí passa carneOrigem=efi ao PainelDatas', () => {
    const onSalvo = vi.fn();
    render(<ModalEditarCliente cliente={clienteBase} baseId="b1" onClose={vi.fn()} onSalvo={onSalvo} />);
    fireEvent.click(screen.getByText(/Financeiro/));
    expect(screen.getByTestId('origem').textContent).toBe('undefined');
    fireEvent.click(screen.getByText(/Carnê Efí/));
    fireEvent.click(screen.getByText('gerou'));
    fireEvent.click(screen.getByText(/Financeiro/));
    expect(screen.getByTestId('origem').textContent).toBe('efi');
    expect(onSalvo).toHaveBeenCalledWith({ ...clienteBase, carne_origem: 'efi' });
  });
});
