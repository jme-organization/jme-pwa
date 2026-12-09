import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({ api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) } }));

import { ModalSubstituirCarne } from './ModalSubstituirCarne';

beforeEach(() => {
  getMock.mockReset().mockResolvedValue({ planos: [{ id: '8', nome: 'Fibra 500', valor_centavos: 12990 }] });
  postMock.mockReset().mockResolvedValue({ cancelar: [], manter: [], gerar: [] });
});
afterEach(cleanup);

const abrir = (inicial) => render(<ModalSubstituirCarne carne={{ id: 'k1' }} cliente={{ id: 'c1', nome: 'Ana' }} inicial={inicial} onClose={() => {}} />);

describe('ModalSubstituirCarne — troca vinda da ficha (revisao do PR #47)', () => {
  it('plano + dia decididos na ficha: mostra o dia e a simulacao leva dia_vencimento junto com o plano', async () => {
    abrir({ motivo: 'troca_plano', planoId: '8', dia: '20', parcelas: 6 });
    expect(screen.getByLabelText('Novo dia do vencimento').value).toBe('20');
    expect(screen.getByText(/também muda o dia/)).toBeTruthy();
    await waitFor(() => expect(postMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(postMock.mock.calls[0]).toEqual(['/api/efi/carne/k1/substituir/simular', { motivo: 'troca_plano', parcelas: 6, cliente_id: 'c1', plano_id: '8', dia_vencimento: 20 }]);
  });
  it('troca de plano sem dia: sem campo de dia e sem dia_vencimento', async () => {
    abrir({ motivo: 'troca_plano', planoId: '8', parcelas: 6 });
    expect(screen.queryByLabelText('Novo dia do vencimento')).toBeNull();
    await waitFor(() => expect(postMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(postMock.mock.calls[0][1].dia_vencimento).toBeUndefined();
  });
});

describe('ModalSubstituirCarne — dia invalido na troca de plano (revisao 2 do PR #47)', () => {
  it('dia fora de 1–31 mostra o erro e nao simula', async () => {
    abrir({ motivo: 'troca_plano', planoId: '8', dia: '20', parcelas: 6 });
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1), { timeout: 2000 });
    fireEvent.change(screen.getByLabelText('Novo dia do vencimento'), { target: { value: '40' } });
    expect(screen.getByText('Dia de 1 a 31.')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 600));
    expect(postMock).toHaveBeenCalledTimes(1);
  });
});

describe('ModalSubstituirCarne — valor do contrato vindo da ficha (revisao do PR #50)', () => {
  for (const [motivo, extra, esperado] of [
    ['troca_plano', { planoId: '8' }, { plano_id: '8' }],
    ['troca_vencimento', { dia: '20' }, { dia_vencimento: 20 }],
    ['troca_preco', {}, {}],
  ]) {
    it(`${motivo}: mostra o campo de valor e a simulacao leva valor_centavos`, async () => {
      abrir({ motivo, parcelas: 6, valorCentavos: 8990, ...extra });
      expect(screen.getByLabelText(/valor/i).value).toBe('89,90');
      await waitFor(() => expect(postMock).toHaveBeenCalled(), { timeout: 2000 });
      expect(postMock.mock.calls[0][1]).toEqual({ motivo, parcelas: 6, cliente_id: 'c1', valor_centavos: 8990, ...esperado });
    });
  }
  it('sem valor vindo da ficha, troca de plano nao mostra o campo nem manda valor', async () => {
    abrir({ motivo: 'troca_plano', planoId: '8', parcelas: 6 });
    expect(screen.queryByLabelText(/valor/i)).toBeNull();
    await waitFor(() => expect(postMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(postMock.mock.calls[0][1].valor_centavos).toBeUndefined();
  });
});
