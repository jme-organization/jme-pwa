import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) } }));

// EventSource falso: guarda a instancia pra o teste disparar 'update'.
let fonte = null;
const urls = [];
class EventSourceFalso {
  constructor(url) { this.url = url; urls.push(url); this.ouvintes = {}; fonte = this; }
  addEventListener(nome, cb) { this.ouvintes[nome] = cb; }
  close() {}
  abrir() { this.ouvintes.open?.({}); }
  emitir(recurso) { this.ouvintes.update?.({ data: JSON.stringify({ recurso }) }); }
}

import { useSSEData, definirTicketSse } from './useSSEData';

function Sonda({ url, recurso, opcoes }) {
  useSSEData(url, recurso, opcoes);
  return null;
}

describe('useSSEData', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.EventSource = EventSourceFalso;
    getMock.mockReset();
    getMock.mockResolvedValue({});
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('com debounce, uma rajada de eventos vira UMA rebusca (trailing)', async () => {
    render(<Sonda url="/api/dashboard/alertas" recurso={['clientes', 'conversas']} opcoes={{ debounceMs: 5000 }} />);
    expect(getMock).toHaveBeenCalledTimes(1); // carga inicial nao espera
    await act(async () => {
      for (let i = 0; i < 10; i++) { fonte.emitir(i % 2 ? 'clientes' : 'conversas'); vi.advanceTimersByTime(1000); }
    });
    expect(getMock).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('sem debounce, cada evento rebusca (comportamento antigo das outras telas)', async () => {
    render(<Sonda url="/api/chamados" recurso="chamados" />);
    await act(async () => { fonte.emitir('chamados'); fonte.emitir('chamados'); });
    expect(getMock).toHaveBeenCalledTimes(3);
  });

  it('intervaloMs rebusca periodicamente e para ao desmontar', async () => {
    const { unmount } = render(<Sonda url="/api/planilha/resumo" recurso="clientes" opcoes={{ intervaloMs: 300000 }} />);
    await act(async () => { vi.advanceTimersByTime(300000); });
    expect(getMock).toHaveBeenCalledTimes(2);
    unmount();
    await act(async () => { vi.advanceTimersByTime(900000); });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('evento pendente no debounce nao dispara depois de desmontar', async () => {
    const { unmount } = render(<Sonda url="/api/dashboard/alertas" recurso="clientes" opcoes={{ debounceMs: 5000 }} />);
    await act(async () => { fonte.emitir('clientes'); });
    unmount();
    await act(async () => { vi.advanceTimersByTime(10000); });
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('maxWait: rajada continua dispara a rebusca em 15s mesmo sem pausa', async () => {
    render(<Sonda url="/api/dashboard/alertas" recurso="clientes" opcoes={{ debounceMs: 5000 }} />);
    await act(async () => {
      for (let i = 0; i < 20; i++) { fonte.emitir('clientes'); vi.advanceTimersByTime(2000); }
    });
    // 40s de eventos a cada 2s: sem maxWait nunca rebuscaria.
    expect(getMock.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('reconexao: cada abertura depois da primeira rebusca uma vez', async () => {
    render(<Sonda url="/api/chamados" recurso={['chamados', 'clientes']} />);
    await act(async () => { fonte.abrir(); });
    expect(getMock).toHaveBeenCalledTimes(1);  // 1a abertura: so a carga inicial
    await act(async () => { fonte.abrir(); });
    expect(getMock).toHaveBeenCalledTimes(2);  // reconexao: 1 rebusca (nao 1 por recurso)
  });

  it('intervaloSoVisivel: aba escondida nao rebusca', async () => {
    let visibilidade = 'hidden';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibilidade);
    render(<Sonda url="/api/planilha/resumo" recurso="clientes" opcoes={{ intervaloMs: 60000, intervaloSoVisivel: true }} />);
    await act(async () => { vi.advanceTimersByTime(60000); });
    expect(getMock).toHaveBeenCalledTimes(1);
    visibilidade = 'visible';
    await act(async () => { vi.advanceTimersByTime(60000); });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('SSE_PUBLICO=false: pede ticket antes de abrir, e um ticket NOVO a cada reconexao', async () => {
    definirTicketSse(true);
    urls.length = 0;
    postMock.mockReset();
    postMock.mockResolvedValueOnce({ ticket: 'tk 1' }).mockResolvedValueOnce({ ticket: 'tk2' });
    const { unmount } = render(<Sonda url="/api/chamados" recurso="chamados" />);
    await act(async () => { await Promise.resolve(); });
    expect(postMock).toHaveBeenCalledWith('/api/auth/ticket-sse');
    expect(urls).toEqual(['/api/status-stream?t=tk%201']);

    // queda: o ticket usado nao vale de novo, entao a reconexao pede outro
    await act(async () => { fonte.onerror(); vi.advanceTimersByTime(5000); await Promise.resolve(); await Promise.resolve(); });
    expect(postMock).toHaveBeenCalledTimes(2);
    expect(urls[1]).toBe('/api/status-stream?t=tk2');
    unmount();
    definirTicketSse(false);
  });

  it('ticket recusado: nao abre sem ticket, tenta de novo depois', async () => {
    definirTicketSse(true);
    urls.length = 0;
    postMock.mockReset();
    postMock.mockRejectedValueOnce(new Error('401')).mockResolvedValueOnce({ ticket: 'ok' });
    const { unmount } = render(<Sonda url="/api/chamados" recurso="chamados" />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(urls).toEqual([]);
    await act(async () => { vi.advanceTimersByTime(60000); await Promise.resolve(); await Promise.resolve(); });
    expect(urls).toEqual(['/api/status-stream?t=ok']);
    unmount();
    definirTicketSse(false);
  });

  it('SSE publico (padrao e backend antigo): abre direto, sem ticket', async () => {
    urls.length = 0;
    postMock.mockReset();
    const { unmount } = render(<Sonda url="/api/chamados" recurso="chamados" />);
    expect(urls).toEqual(['/api/status-stream']);
    expect(postMock).not.toHaveBeenCalled();
    unmount();
  });
});
