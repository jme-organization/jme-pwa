import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../api/client', () => ({ api: { get: (...a) => get(...a), post: (...a) => post(...a) } }));

import { ModalGerarCarne } from './ModalGerarCarne';

const cliente = { id: 'c1', nome: 'Maria Silva', plano_id: 'p1' };
const planos = { planos: [{ id: 'p1', nome: 'Fibra 200', tipo: 'fibra', valor_centavos: 6000, ativo: true }] };
const parcelas = [
  { parcela: 1, competencia: '2026-12', ciclo_id: '12-2026', vencimento: '2026-12-10' },
  { parcela: 2, competencia: '2027-01', ciclo_id: '01-2027', vencimento: '2027-01-10' },
];
const simOk = { cliente_id: 'c1', valor_centavos: 6000, primeiro_vencimento: '2026-12-10', parcelas, pendencias: [], bloqueado: false };
const erroHttp = (status, corpo) => Object.assign(new Error(corpo.erro || 'erro'), { status, corpo });

const gerarBotao = () => screen.getByRole('button', { name: /Gerar carnê|Gerando/ });
const chamadas = (url) => post.mock.calls.filter(c => c[0] === url);

beforeEach(() => { get.mockReset(); post.mockReset(); get.mockResolvedValue(planos); });
afterEach(cleanup);

describe('ModalGerarCarne', () => {
  it('mostra a tabela de parcelas e libera o botão com a simulação limpa', async () => {
    post.mockResolvedValue(simOk);
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    expect(await screen.findByText('10/01/2027', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText('12/2026')).toBeTruthy();
    expect(screen.getAllByText('10/12/2026').length).toBeGreaterThan(0);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false));
    // plano prefilled com o valor dele, mandado em centavos
    expect(screen.getByLabelText('Valor da parcela (R$)').value).toBe('60,00');
    expect(chamadas('/api/efi/carne/simular')[0][1]).toMatchObject({ cliente_id: 'c1', plano_id: 'p1', valor_centavos: 6000, parcelas: 12 });
  });

  it('bloqueado: botão desligado e o que consertar em vermelho', async () => {
    post.mockResolvedValue({ ...simOk, bloqueado: true, pendencias: [{ campo: 'cpf', bloqueia: true, mensagem: 'CPF inválido.' }] });
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    expect(await screen.findByText('CPF inválido.', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText(/Corrija o CPF/)).toBeTruthy();
    expect(gerarBotao().disabled).toBe(true);
    expect(chamadas('/api/efi/carne')).toHaveLength(0);
  });

  it('pendência do SGP mostra a confirmação e re-simula mandando sem_carne_sgp_confirmado', async () => {
    post.mockImplementation(async (url, corpo) => {
      if (url !== '/api/efi/carne/simular') return {};
      return corpo.sem_carne_sgp_confirmado
        ? simOk
        : { ...simOk, bloqueado: true, pendencias: [{ campo: 'sgp_contrato', bloqueia: true, mensagem: 'Sem contrato SGP.' }] };
    });
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    const caixa = await screen.findByLabelText(/não tem carnê do SGP em aberto/, {}, { timeout: 2000 });
    expect(gerarBotao().disabled).toBe(true);
    fireEvent.click(caixa);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false), { timeout: 2000 });
    expect(screen.getByLabelText(/não tem carnê do SGP em aberto/).checked).toBe(true);
    const ultima = chamadas('/api/efi/carne/simular').at(-1)[1];
    expect(ultima.sem_carne_sgp_confirmado).toBe(true);
  });

  it('gera com uma chave só e reusa a mesma no retry', async () => {
    let tentativa = 0;
    post.mockImplementation(async (url) => {
      if (url === '/api/efi/carne/simular') return simOk;
      tentativa += 1;
      if (tentativa === 1) throw erroHttp(409, { codigo: 'em_andamento', erro: 'em andamento' });
      return { id: 'k', parcelas, link: 'http://carne' };
    });
    const onGerado = vi.fn();
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} onGerado={onGerado} />);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false), { timeout: 2000 });
    fireEvent.click(gerarBotao());
    expect(await screen.findByText(/tentativa em andamento/)).toBeTruthy();
    fireEvent.click(gerarBotao());
    expect(await screen.findByText(/Carnê gerado com 2 parcelas/)).toBeTruthy();
    const geradas = chamadas('/api/efi/carne');
    expect(geradas).toHaveLength(2);
    expect(geradas[0][1].chave).toMatch(/^[0-9a-f-]{36}$/);
    expect(geradas[1][1].chave).toBe(geradas[0][1].chave);
    expect(onGerado).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Ver boas-vindas' })).toBeTruthy();
  });

  it('502 incerto: pede conferir, trava o gerar e confere pela chave', async () => {
    post.mockImplementation(async (url) => {
      if (url === '/api/efi/carne/simular') return simOk;
      if (url === '/api/efi/carne') throw erroHttp(502, { codigo: 'incerto', erro: 'sem resposta' });
      return { encontrado: true, carne: { id: 'k', parcelas, link: 'http://carne' } };
    });
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false), { timeout: 2000 });
    fireEvent.click(gerarBotao());
    expect(await screen.findByText(/Resultado incerto — conferir/)).toBeTruthy();
    expect(gerarBotao().disabled).toBe(true);
    const chave = chamadas('/api/efi/carne')[0][1].chave;
    fireEvent.click(screen.getByRole('button', { name: 'Conferir na Efí' }));
    expect(await screen.findByText(/Carnê gerado/)).toBeTruthy();
    expect(chamadas(`/api/efi/reserva/${chave}/conferir`)).toHaveLength(1);
  });

  it('conferir sem achar libera gerar de novo com chave nova', async () => {
    post.mockImplementation(async (url) => {
      if (url === '/api/efi/carne/simular') return simOk;
      if (url === '/api/efi/carne') throw erroHttp(502, { codigo: 'incerto', erro: 'x' });
      return { encontrado: false };
    });
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false), { timeout: 2000 });
    fireEvent.click(gerarBotao());
    fireEvent.click(await screen.findByRole('button', { name: 'Conferir na Efí' }));
    expect(await screen.findByText(/Nada foi gerado/)).toBeTruthy();
    await waitFor(() => expect(gerarBotao().disabled).toBe(false));
    fireEvent.click(gerarBotao());
    await waitFor(() => expect(chamadas('/api/efi/carne')).toHaveLength(2));
    const [a, b] = chamadas('/api/efi/carne');
    expect(b[1].chave).not.toBe(a[1].chave);
  });

  it('503 mostra "Efí desligada no servidor"', async () => {
    post.mockImplementation(async (url) => {
      if (url === '/api/efi/carne/simular') return simOk;
      throw erroHttp(503, { codigo: 'efi_desligada', erro: 'Efi desligada' });
    });
    render(<ModalGerarCarne cliente={cliente} onClose={vi.fn()} />);
    await waitFor(() => expect(gerarBotao().disabled).toBe(false), { timeout: 2000 });
    fireEvent.click(gerarBotao());
    expect(await screen.findByText('Efí desligada no servidor.')).toBeTruthy();
  });
});
