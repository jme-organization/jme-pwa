import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const get = vi.fn();
vi.mock('../../api/client', () => ({ api: { get: (...a) => get(...a) } }));

import { BaixaEfi } from './BaixaEfi';

const parcela = { carne_id: 'c1', carne_status: 'ativo', parcela: 3, total_parcelas: 12, valor_centavos: 6000, vencimento: '2026-12-10' };

beforeEach(() => { get.mockReset(); });
afterEach(cleanup);

describe('BaixaEfi', () => {
  it('vem marcado com a frase da parcela e avisa o pai', async () => {
    get.mockResolvedValue({ ciclo: '12-2026', parcelas: [parcela] });
    const onChange = vi.fn();
    render(<BaixaEfi clienteId="cli1" referencia="12/2026" onChange={onChange} />);
    const caixa = await screen.findByRole('checkbox');
    expect(caixa.checked).toBe(true);
    expect(screen.getByText(/parcela 3\/12/).textContent.replaceAll(String.fromCharCode(160), ' ')).toBe('Dar baixa também na Efí: parcela 3/12, R$ 60,00, vence 10/12');
    expect(get).toHaveBeenCalledWith('/api/efi/cliente/cli1/parcela-do-ciclo?ciclo=12-2026');
    expect(onChange).toHaveBeenLastCalledWith(parcela);
  });

  it('desmarcar tira a parcela (a baixa não toca a Efí)', async () => {
    get.mockResolvedValue({ parcelas: [parcela] });
    const onChange = vi.fn();
    render(<BaixaEfi clienteId="cli1" referencia="12/2026" onChange={onChange} />);
    fireEvent.click(await screen.findByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenLastCalledWith(parcela);
  });

  it('sem parcela aberta no mês não mostra nada', async () => {
    get.mockResolvedValue({ parcelas: [] });
    const onChange = vi.fn();
    const { container } = render(<BaixaEfi clienteId="cli1" referencia="12/2026" onChange={onChange} />);
    await waitFor(() => expect(container.textContent).toBe(''));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('duas parcelas no mês: não adivinha, baixa só no painel', async () => {
    get.mockResolvedValue({ parcelas: [parcela, { ...parcela, parcela: 4 }] });
    render(<BaixaEfi clienteId="cli1" referencia="12/2026" onChange={vi.fn()} />);
    expect(await screen.findByText(/mais de uma parcela/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('falha ao consultar: sem checkbox, sem travar a baixa', async () => {
    get.mockRejectedValue(new Error('rede'));
    const onChange = vi.fn();
    render(<BaixaEfi clienteId="cli1" referencia="12/2026" onChange={onChange} />);
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(null));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
