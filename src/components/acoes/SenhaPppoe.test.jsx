import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';

const postMock = vi.fn();
vi.mock('../../api/client', () => ({ api: { post: (...a) => postMock(...a) } }));

import { SenhaPppoe } from './SenhaPppoe';

const SEGREDO = 's3cr3t-pppoe';

describe('SenhaPppoe', () => {
  let espioes;
  beforeEach(() => {
    vi.useFakeTimers();
    postMock.mockReset();
    espioes = ['log', 'info', 'warn', 'error', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    espioes.forEach((s) => s.mockRestore());
  });

  it('mostra por mostrarPorS segundos, conta e some sozinha; nunca vai para o console', async () => {
    postMock.mockResolvedValueOnce({ ok: true, login: 'ana.souza', senha: SEGREDO, mostrarPorS: 3 });
    render(<SenhaPppoe contratoId="101" login="ana.souza" />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ver senha PPPoE' })); });
    expect(postMock).toHaveBeenCalledWith('/api/rede/servico/senha', { contratoId: '101', login: 'ana.souza' }, 20000);
    expect(screen.getByText(SEGREDO)).toBeTruthy();
    expect(screen.getByText(/some em 3 s/)).toBeTruthy();

    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText(/some em 2 s/)).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByText(SEGREDO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver senha PPPoE' })).toBeTruthy();

    for (const s of espioes) {
      for (const chamada of s.mock.calls) expect(JSON.stringify(chamada)).not.toContain(SEGREDO);
    }
    expect(JSON.stringify(window.localStorage)).not.toContain(SEGREDO);
  });

  it('prazo pelo relógio: celular dormindo (sem ticks) some ao voltar a aba', async () => {
    postMock.mockResolvedValueOnce({ ok: true, senha: SEGREDO, mostrarPorS: 30 });
    render(<SenhaPppoe contratoId="101" login="ana.souza" />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ver senha PPPoE' })); });
    expect(screen.getByText(SEGREDO)).toBeTruthy();
    // o relogio anda 40 s sem nenhum tick do setInterval (aba congelada)
    vi.setSystemTime(Date.now() + 40000);
    await act(async () => { document.dispatchEvent(new window.Event('visibilitychange')); });
    expect(screen.queryByText(SEGREDO)).toBeNull();
  });

  it('um tick depois do prazo some na hora (não conta 1 por tick)', async () => {
    postMock.mockResolvedValueOnce({ ok: true, senha: SEGREDO, mostrarPorS: 30 });
    render(<SenhaPppoe contratoId="101" login="ana.souza" />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ver senha PPPoE' })); });
    vi.setSystemTime(Date.now() + 29000);
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText(SEGREDO)).toBeNull();
  });

  it('toque duplo faz uma leitura só; só a contagem é role=status', async () => {
    let soltar;
    postMock.mockImplementationOnce(() => new Promise((res) => { soltar = res; }));
    render(<SenhaPppoe contratoId="101" login="ana.souza" />);
    const botao = screen.getByRole('button', { name: 'Ver senha PPPoE' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(postMock).toHaveBeenCalledTimes(1);
    await act(async () => { soltar({ ok: true, senha: SEGREDO, mostrarPorS: 30 }); });
    const status = screen.getByRole('status');
    expect(status.textContent).toMatch(/some em 30 s/);
    expect(status.textContent).not.toContain(SEGREDO);
  });

  it('desabilitado (prévia de outro login) não lê', () => {
    render(<SenhaPppoe contratoId="101" login="ana.souza" desabilitado />);
    expect(screen.getByRole('button', { name: 'Ver senha PPPoE' }).disabled).toBe(true);
  });

  it('sem mostrarPorS usa 30 s; "Esconder agora" tira na hora', async () => {
    postMock.mockResolvedValueOnce({ ok: true, senha: SEGREDO });
    render(<SenhaPppoe contratoId="101" login="ana.souza" pedir />);
    expect(screen.getByText('pede permissão')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Ver senha PPPoE/ })); });
    expect(screen.getByText(/some em 30 s/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Esconder agora' }));
    expect(screen.queryByText(SEGREDO)).toBeNull();
  });

  it('erro mostra a frase; 403 de permissão fica com o diálogo (sem texto aqui)', async () => {
    postMock.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 502, corpo: { codigo: 'senha_indisponivel' } }));
    render(<SenhaPppoe contratoId="101" login="ana.souza" />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ver senha PPPoE' })); });
    expect(screen.getByRole('alert').textContent).toBe('O SGP não devolveu a senha deste serviço.');

    postMock.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 403, corpo: { codigo: 'precisa_permissao' } }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ver senha PPPoE' })); });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
