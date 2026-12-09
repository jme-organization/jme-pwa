import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const getMock = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...a) => getMock(...a) } }));

import { useAcompanharJob, PASSO_JOB_MS } from './useAcompanharJob';

const JOB = { id: 'j1', estado: 'aceito' };
const passo = async (n = 1) => { for (let i = 0; i < n; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(PASSO_JOB_MS); }); };
let visibilidade = 'visible';

describe('useAcompanharJob', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getMock.mockReset();
    visibilidade = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilidade });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('consulta a cada 3 s e PARA no estado final, chamando aoTerminar uma vez', async () => {
    getMock
      .mockResolvedValueOnce({ job: { id: 'j1', estado: 'enviado' } })
      .mockResolvedValueOnce({ job: { id: 'j1', estado: 'confirmado', mensagem: 'Reconectou' } });
    const fim = vi.fn();
    const { result } = renderHook(() => useAcompanharJob(JOB, '/api/rede/job/', fim));
    expect(getMock).not.toHaveBeenCalled();

    await passo();
    expect(getMock).toHaveBeenLastCalledWith('/api/rede/job/j1');
    expect(result.current.job.estado).toBe('enviado');

    await passo();
    expect(result.current.job.estado).toBe('confirmado');
    expect(fim).toHaveBeenCalledTimes(1);

    await passo(5);
    expect(getMock).toHaveBeenCalledTimes(2); // parou
  });

  it('aba escondida nao consulta; voltar a ficar visivel retoma', async () => {
    getMock.mockResolvedValue({ job: { id: 'j1', estado: 'confirmado' } });
    visibilidade = 'hidden';
    renderHook(() => useAcompanharJob(JOB, '/api/fttx/job/', vi.fn()));
    await passo(3);
    expect(getMock).not.toHaveBeenCalled();

    visibilidade = 'visible';
    await act(async () => { document.dispatchEvent(new window.Event('visibilitychange')); });
    expect(getMock).toHaveBeenCalledWith('/api/fttx/job/j1');
  });

  it('404 encerra como sem_resposta; 5 falhas seguidas tambem', async () => {
    getMock.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404 }));
    const fim = vi.fn();
    const { result } = renderHook(() => useAcompanharJob(JOB, '/api/rede/job/', fim));
    await passo();
    expect(result.current.job.estado).toBe('sem_resposta');
    expect(fim).toHaveBeenCalledTimes(1);

    getMock.mockReset();
    getMock.mockRejectedValue(new Error('rede'));
    const fim2 = vi.fn();
    const r2 = renderHook(() => useAcompanharJob({ id: 'j2', estado: 'aceito' }, '/api/rede/job/', fim2));
    await passo(4);
    expect(fim2).not.toHaveBeenCalled();
    await passo();
    expect(r2.result.current.job.estado).toBe('sem_resposta');
    await passo(3);
    expect(getMock).toHaveBeenCalledTimes(5);
  });

  it('desmontar para de consultar; job ja final termina sem consultar', async () => {
    getMock.mockResolvedValue({ job: { id: 'j1', estado: 'enviado' } });
    const { unmount } = renderHook(() => useAcompanharJob(JOB, '/api/rede/job/', vi.fn()));
    await passo();
    unmount();
    await passo(3);
    expect(getMock).toHaveBeenCalledTimes(1);

    const fim = vi.fn();
    renderHook(() => useAcompanharJob({ id: 'j9', estado: 'confirmado' }, '/api/rede/job/', fim));
    expect(fim).toHaveBeenCalledWith({ id: 'j9', estado: 'confirmado' });
  });
});
