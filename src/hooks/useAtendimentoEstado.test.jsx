import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';

const getMock = vi.fn();
let token = 'tk-ana';
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a) },
  getToken: () => token,
}));

// O aviso de reconexao do SSE: o teste dispara na mao.
const reconexoes = new Set();
vi.mock('./useSSEData', () => ({
  aoReconectarSse: (cb) => { reconexoes.add(cb); return () => reconexoes.delete(cb); },
}));

import {
  lerConfigAtendimento, esquecerConfigAtendimento, useAtendimentoEstado, classificarErroConfig, esperaDaTentativa,
  configAtendimentoMudou, ESPERA_INICIAL_MS,
} from './useAtendimentoEstado';

const erro = (status) => Object.assign(new Error('x'), { status });
const CONFIG = { ok: true, tipos: [], setores: [], classificacoes: [], origens: [], sla: {}, versoes: {} };

beforeEach(() => { getMock.mockReset(); esquecerConfigAtendimento(); token = 'tk-ana'; });
afterEach(() => { cleanup(); vi.useRealTimers(); reconexoes.clear(); });

describe('lerConfigAtendimento', () => {
  it('ligado (200 com tipos), desligado (503/404 ou resposta estranha), sem acesso (403), erro', async () => {
    getMock.mockResolvedValueOnce(CONFIG);
    expect(await lerConfigAtendimento()).toEqual({ estado: 'ligado', config: CONFIG });
    for (const [status, esperado] of [[503, 'desligado'], [404, 'desligado'], [403, 'sem_acesso'], [500, 'erro']]) {
      esquecerConfigAtendimento();
      getMock.mockRejectedValueOnce(erro(status));
      expect((await lerConfigAtendimento()).estado).toBe(esperado);
    }
    esquecerConfigAtendimento();
    getMock.mockResolvedValueOnce({ ok: true });
    expect((await lerConfigAtendimento()).estado).toBe('desligado');
  });

  it('guarda 60 s por sessao; erro de rede nao fica guardado', async () => {
    getMock.mockResolvedValue(CONFIG);
    await lerConfigAtendimento();
    await lerConfigAtendimento();
    expect(getMock).toHaveBeenCalledTimes(1);
    await lerConfigAtendimento({ agora: Date.now() + 61 * 1000 });
    expect(getMock).toHaveBeenCalledTimes(2);
    token = 'tk-joao';
    await lerConfigAtendimento();
    expect(getMock).toHaveBeenCalledTimes(3);
    esquecerConfigAtendimento();
    getMock.mockRejectedValueOnce(erro(500));
    await lerConfigAtendimento();
    await lerConfigAtendimento();
    expect(getMock).toHaveBeenCalledTimes(5);
  });
});

function Sonda({ ativo = true, aoTentar }) {
  const r = useAtendimentoEstado(ativo);
  if (aoTentar) aoTentar.current = r.tentar;
  return <span data-testid="estado">{r.estado}{r.config ? ':cfg' : ''}</span>;
}

describe('classificarErroConfig', () => {
  const e403 = (corpo) => Object.assign(new Error('x'), { status: 403, corpo });
  it('403 sem permissao nomeada = backend sem a rota (desligado); com permissao = sem acesso', () => {
    expect(classificarErroConfig(e403({ codigo: 'sem_permissao' }))).toBe('desligado');
    expect(classificarErroConfig(e403({ codigo: 'sem_permissao', permissao: 'ocorrencia.ver' }))).toBe('sem_acesso');
    expect(classificarErroConfig(e403({ codigo: 'precisa_permissao', permissao: 'ocorrencia.ver' }))).toBe('sem_acesso');
    expect(classificarErroConfig(e403(undefined))).toBe('sem_acesso');
  });
  it('espera dobra ate 1 min', () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(esperaDaTentativa)).toEqual([5000, 10000, 20000, 40000, 60000, 60000, 60000]);
  });
});

describe('useAtendimentoEstado', () => {
  it('erro de rede tenta de novo sozinho, com espera crescente, e liga quando volta', async () => {
    vi.useFakeTimers();
    getMock.mockRejectedValue(erro(500));
    render(<Sonda />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('estado').textContent).toBe('erro');
    expect(getMock).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(ESPERA_INICIAL_MS); });
    expect(getMock).toHaveBeenCalledTimes(2);
    // 2a falha: espera 10 s, nao 5.
    await act(async () => { vi.advanceTimersByTime(ESPERA_INICIAL_MS); });
    expect(getMock).toHaveBeenCalledTimes(2);
    getMock.mockResolvedValue(CONFIG);
    await act(async () => { vi.advanceTimersByTime(ESPERA_INICIAL_MS); });
    expect(getMock).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId('estado').textContent).toBe('ligado:cfg');
    await act(async () => { vi.advanceTimersByTime(10 * ESPERA_INICIAL_MS); });
    expect(getMock).toHaveBeenCalledTimes(3);
  });

  it('com erro, tenta de novo ao voltar o foco e quando o SSE reconecta', async () => {
    getMock.mockRejectedValue(erro(500));
    render(<Sonda />);
    await waitFor(() => expect(screen.getByTestId('estado').textContent).toBe('erro'));
    act(() => { window.dispatchEvent(new window.Event('focus')); });
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(reconexoes.size).toBe(1));
    getMock.mockResolvedValue(CONFIG);
    act(() => { reconexoes.forEach((cb) => cb()); });
    await waitFor(() => expect(screen.getByTestId('estado').textContent).toBe('ligado:cfg'));
  });

  it('config gravada: todo hook montado relê (uma leitura dividida)', async () => {
    getMock.mockResolvedValue(CONFIG);
    render(<><Sonda /><Sonda /></>);
    await waitFor(() => expect(screen.getAllByTestId('estado').map((e) => e.textContent)).toEqual(['ligado:cfg', 'ligado:cfg']));
    expect(getMock).toHaveBeenCalledTimes(1);
    act(() => configAtendimentoMudou());
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('backend antigo (ativo=false) nem pergunta', () => {
    render(<Sonda ativo={false} />);
    expect(screen.getByTestId('estado').textContent).toBe('desligado');
    expect(getMock).not.toHaveBeenCalled();
  });

  it('carregando -> ligado; tentar mantem ligado ate a resposta nova', async () => {
    getMock.mockResolvedValue(CONFIG);
    const tentar = { current: null };
    render(<Sonda aoTentar={tentar} />);
    expect(screen.getByTestId('estado').textContent).toBe('carregando');
    await waitFor(() => expect(screen.getByTestId('estado').textContent).toBe('ligado:cfg'));
    let resolver;
    getMock.mockReturnValueOnce(new Promise((r) => { resolver = r; }));
    act(() => tentar.current());
    expect(screen.getByTestId('estado').textContent).toBe('ligado:cfg');
    await act(async () => { resolver(CONFIG); });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('desligado e desenhado como desligado', async () => {
    getMock.mockRejectedValue(erro(503));
    render(<Sonda />);
    await waitFor(() => expect(screen.getByTestId('estado').textContent).toBe('desligado'));
  });
});
