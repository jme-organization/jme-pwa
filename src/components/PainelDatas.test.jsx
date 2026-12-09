import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const get = vi.fn();
const post = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...a) => get(...a), post: (...a) => post(...a) } }));

import { PainelDatas } from './PainelDatas';

const hoje = new Date();
const refHoje = `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
const parcela = { carne_id: 'c1', carne_status: 'ativo', parcela: 3, total_parcelas: 12, valor_centavos: 6000, vencimento: '2026-12-10' };

function montar(props = {}) {
  const onStatusChange = vi.fn();
  render(<PainelDatas clienteId="cli1" diaVencimento={10} plano="Fibra 200MB — R$60" onStatusChange={onStatusChange} {...props} />);
  return onStatusChange;
}

async function darBaixa(forma = 'pix') {
  fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
  fireEvent.click(await screen.findByRole('button', { name: forma }));
}

beforeEach(() => {
  get.mockReset(); post.mockReset();
  get.mockImplementation(async (url) => (url.includes('parcela-do-ciclo') ? { parcelas: [parcela] } : { historico: [] }));
});
afterEach(cleanup);

describe('PainelDatas — baixa manual', () => {
  it('cliente sem Efí: igual à produção — mesmo pedido, sem aviso, marca pago', async () => {
    post.mockResolvedValue({ ok: true, sgp: 'em_andamento' });
    const onStatus = montar();
    await darBaixa();
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith('pago'));
    expect(screen.queryByRole('status')).toBeNull();
    expect(post.mock.calls[0]).toEqual([`/api/clientes/cli1/historico/${encodeURIComponent(refHoje)}/pagar`, { forma_pagamento: 'pix' }]);
  });

  it('cliente sem Efí: mesmo se vier resultado dobro/ja_aplicado, sem texto de dobro e marca pago (jme-back#55)', async () => {
    for (const resultado of ['dobro', 'ja_aplicado']) {
      cleanup(); post.mockReset();
      post.mockResolvedValue({ ok: true, resultado });
      const onStatus = montar({ carneOrigem: 'sgp' });
      await darBaixa();
      await waitFor(() => expect(onStatus).toHaveBeenCalledWith('pago'));
      expect(screen.queryByRole('status')).toBeNull();
      expect(screen.queryByText(/dobro/)).toBeNull();
    }
  });

  it('cliente Efí, aplicado: sem aviso e marca pago', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'aplicado', status_cliente: 'pago' });
    const onStatus = montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    await screen.findByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith('pago'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('cliente Efí, ja_aplicado: aviso neutro e o formulário segue o status_cliente da resposta', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'ja_aplicado', status_cliente: 'pago' });
    const onStatus = montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    await screen.findByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toMatch(/Já estava pago/);
    expect(aviso.className).toContain('aviso-info');
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith('pago'));
  });

  it('cliente Efí, dobro: alerta de pagamento em dobro e sincroniza o status_cliente', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'dobro', status_cliente: 'promessa' });
    const onStatus = montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    fireEvent.click(await screen.findByRole('checkbox'));   // desmarca: so o resultado
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toMatch(/já estava pago por outra origem — conferir pagamento em dobro/);
    expect(aviso.className).toContain('aviso-alerta');
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith('promessa'));
    expect(onStatus).not.toHaveBeenCalledWith('pago');
  });

  it('cliente Efí, dobro sem status_cliente: não anuncia sucesso', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'dobro' });
    const onStatus = montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    await screen.findByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    await screen.findByRole('status');
    expect(onStatus).not.toHaveBeenCalled();
  });

  it('cliente Efí: checkbox marcado manda efi_parcela', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'aplicado', efi: { liquidada: true } });
    montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    expect((await screen.findByRole('checkbox')).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    expect(await screen.findByText('Baixa feita também na Efí.')).toBeTruthy();
    expect(post.mock.calls[0][1]).toEqual({ forma_pagamento: 'pix', efi_parcela: { carne_id: 'c1', parcela: 3 } });
  });

  it('cliente Efí: desmarcado não manda efi_parcela; sem carne Efí nem consulta', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'aplicado' });
    montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toEqual({ forma_pagamento: 'pix' });

    cleanup(); get.mockClear(); post.mockClear();
    montar({ carneOrigem: 'sgp' });
    await darBaixa();
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(get.mock.calls.some(c => c[0].includes('parcela-do-ciclo'))).toBe(false);
  });

  it('Efí não baixada: aviso claro de que a baixa do painel ficou mas a Efí não', async () => {
    post.mockResolvedValue({ ok: true, resultado: 'aplicado', efi: { liquidada: false, motivo: 'efi_desligada' } });
    montar({ carneOrigem: 'efi' });
    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa/ }));
    await screen.findByRole('checkbox');
    fireEvent.click(screen.getByRole('button', { name: 'pix' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Efí NÃO foi baixada/);
  });

  it('reverter com 409 liquidada_na_efi mostra a mensagem do servidor', async () => {
    get.mockImplementation(async () => ({ historico: [{ referencia: refHoje, status: 'pago' }] }));
    post.mockRejectedValue(Object.assign(new Error('liquidada_na_efi'), { status: 409, corpo: { erro: 'liquidada_na_efi', mensagem: 'Pagamento liquidado na Efí.' } }));
    vi.stubGlobal('confirm', () => true);
    montar();
    fireEvent.click(await screen.findByRole('button', { name: /Reverter/ }));
    expect(await screen.findByText(/Pagamento liquidado na Efí\./)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});
