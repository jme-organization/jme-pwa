import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';

const getMock = vi.fn();
let token = 'tk-ana';
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a) },
  getToken: () => token,
}));

import { lerConfigAtendimento, esquecerConfigAtendimento, useAtendimentoEstado } from './useAtendimentoEstado';

const erro = (status) => Object.assign(new Error('x'), { status });
const CONFIG = { ok: true, tipos: [], setores: [], classificacoes: [], origens: [], sla: {}, versoes: {} };

beforeEach(() => { getMock.mockReset(); esquecerConfigAtendimento(); token = 'tk-ana'; });
afterEach(cleanup);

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

describe('useAtendimentoEstado', () => {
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
