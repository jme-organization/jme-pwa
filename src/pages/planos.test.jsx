// Fatia A4: tela de planos (radio, velocidade, POPs, politica, contagem, versao, preco mudou).
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
const putMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), put: (...a) => putMock(...a) },
  getToken: () => 'tk',
}));

import { PagePlanos } from './planos';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const esp = (s) => String(s).replace(/\s/g, ' ');

const PLANO = { id: 'p1', nome: 'Rádio 20', tipo: 'radio', download_mbps: 20, upload_mbps: 5, valor_centavos: 5990, ativo: true, pops: ['2'], versao: 4, contratos_no_plano: 12 };

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); putMock.mockReset();
  getMock.mockImplementation((url) => {
    if (url === '/api/planos?contagem=1') return Promise.resolve({ planos: [PLANO] });
    if (url === '/api/gestao/pops') return Promise.resolve({ pops: [{ id: '1', nome: 'JME' }, { id: '2', nome: 'OURO' }] });
    return Promise.reject(erroHttp(404));
  });
});
afterEach(cleanup);

const tela = () => render(<MemoryRouter><PagePlanos /></MemoryRouter>);

describe('tela de planos (A4)', () => {
  it('lista com tipo radio, velocidade, POPs, valor e a contagem de contratos', async () => {
    tela();
    const linha = (await screen.findByText('Rádio 20')).closest('tr');
    const c = within(linha);
    expect(c.getByText('Rádio')).toBeTruthy();
    expect(c.getByText((t) => esp(t) === '20 ↓ / 5 ↑ Mbps')).toBeTruthy();
    expect(c.getByText('OURO')).toBeTruthy();
    expect(c.getByText('12')).toBeTruthy();
    expect(c.getByText((t) => esp(t) === 'R$ 59,90').className).toMatch(/din/);
  });

  it('editar o preco: PUT so com o valor e a versao; diz quantos contratos ficam no preco antigo e leva ao reajuste filtrado', async () => {
    putMock.mockResolvedValue({ ...PLANO, valor_centavos: 6490, versao: 5, contratos_no_plano: 12, preco_mudou: { de: 5990, para: 6490 }, avisos: ['preco_so_contrato_novo: ...'] });
    tela();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Rádio 20' }));
    expect(screen.getByRole('radio', { name: 'Rádio' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/passa a valer com o RADIUS próprio/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Valor (R$)'), { target: { value: '64,90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    await waitFor(() => expect(putMock).toHaveBeenCalled());
    expect(putMock.mock.calls[0]).toEqual(['/api/planos/p1', { valor_centavos: 6490, versao: 4 }]);
    expect(await screen.findByText('12 contratos neste plano continuam no preço antigo.')).toBeTruthy();
    const link = screen.getByRole('link', { name: /Reajustar contratos de Rádio 20/ });
    expect(link.getAttribute('href')).toBe('/painel/reajuste?plano=p1&regra=preco_do_plano');
  });

  it('POPs e politica de bloqueio vao no corpo; ordem errada nem sai', async () => {
    putMock.mockResolvedValue({ ...PLANO, versao: 5 });
    tela();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Rádio 20' }));
    fireEvent.click(screen.getByLabelText('JME'));
    fireEvent.change(screen.getByLabelText(/Avisar/), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/Bloquear \(dias/), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    expect(screen.getByText(/Bloquear vem depois/)).toBeTruthy();
    expect(putMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Bloquear \(dias/), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    await waitFor(() => expect(putMock).toHaveBeenCalled());
    expect(putMock.mock.calls[0][1]).toEqual({
      pops: ['1', '2'],
      politica_bloqueio: { auto_bloqueio: false, dias_aviso: 5, dias_reducao: null, velocidade_reduzida_kbps: null, dias_bloqueio: 7 },
      versao: 4,
    });
  });

  it('409 versao: recarrega o plano de agora e pede para conferir', async () => {
    putMock.mockRejectedValue(erroHttp(409, { codigo: 'versao', atual: { ...PLANO, nome: 'Rádio 25', versao: 6 } }));
    tela();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Rádio 20' }));
    fireEvent.change(screen.getByLabelText('Valor (R$)'), { target: { value: '64,90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar plano' }));
    expect(await screen.findByText(/Alguém mudou este plano agora/)).toBeTruthy();
    expect(screen.getByLabelText('Nome').value).toBe('Rádio 25');
    expect(screen.getByLabelText('Valor (R$)').value).toBe('59,90');
  });
});
