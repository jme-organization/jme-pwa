import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const getMock = vi.fn();
vi.mock('../api/client', () => ({ api: { get: (...a) => getMock(...a) } }));

import { PageLogs, urlLogsBot } from './logs';

const linha = (id) => ({ id, criado_em: '2026-12-01T10:00:00.000Z', numero: '5511', direcao: 'entrada', tipo: 'x', conteudo: `msg ${id}` });

describe('PageLogs — paginacao por cursor', () => {
  beforeEach(() => { getMock.mockReset(); });
  afterEach(cleanup);

  it('monta a URL com cursor e numero', () => {
    expect(urlLogsBot({})).toBe('/api/logs/bot?limit=50');
    expect(urlLogsBot({ cursor: 'ab c', numero: '55 11' })).toBe('/api/logs/bot?limit=50&cursor=ab%20c&numero=55%2011');
  });

  it('Próxima pede a pagina pelo cursor; Anterior volta pra primeira sem cursor', async () => {
    getMock.mockImplementation(async (url) => (url.includes('cursor=c1')
      ? { rows: [linha('l2')], total: 1, proximoCursor: null }
      : { rows: [linha('l1')], total: 1, proximoCursor: 'c1' }));
    render(<PageLogs />);
    await screen.findByText('msg l1');
    expect(screen.getByText('Página 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Próxima →' }));
    await screen.findByText('msg l2');
    expect(getMock).toHaveBeenLastCalledWith('/api/logs/bot?limit=50&cursor=c1');
    expect(screen.getByRole('button', { name: 'Próxima →' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: '← Anterior' }));
    await screen.findByText('msg l1');
    expect(getMock).toHaveBeenLastCalledWith('/api/logs/bot?limit=50');
  });

  it('backend antigo (sem proximoCursor): uma pagina so, sem navegacao', async () => {
    getMock.mockResolvedValue({ rows: [linha('l1')], total: 1 });
    render(<PageLogs />);
    await screen.findByText('msg l1');
    expect(screen.queryByRole('navigation', { name: 'Paginação' })).toBeNull();
    expect(getMock.mock.calls[0][0]).not.toContain('offset');
  });

  it('filtrar por numero volta pra primeira pagina', async () => {
    getMock.mockImplementation(async (url) => (url.includes('cursor=c1')
      ? { rows: [linha('l2')], proximoCursor: null }
      : { rows: [linha('l1')], proximoCursor: 'c1' }));
    render(<PageLogs />);
    await screen.findByText('msg l1');
    fireEvent.click(screen.getByRole('button', { name: 'Próxima →' }));
    await screen.findByText('msg l2');
    fireEvent.change(screen.getByPlaceholderText('Filtrar por número…'), { target: { value: '5511' } });
    fireEvent.click(screen.getByRole('button', { name: /Filtrar/ }));
    await waitFor(() => expect(getMock).toHaveBeenLastCalledWith('/api/logs/bot?limit=50&numero=5511'));
  });

  it('resposta lenta de um filtro antigo nao sobrescreve a atual', async () => {
    let soltarLenta;
    getMock.mockImplementation((url) => (url.includes('numero=5511')
      ? new Promise(r => { soltarLenta = () => r({ rows: [linha('velho')], proximoCursor: null }); })
      : Promise.resolve({ rows: [linha('novo')], proximoCursor: null })));
    render(<PageLogs />);
    await screen.findByText('msg novo');
    fireEvent.change(screen.getByPlaceholderText('Filtrar por número…'), { target: { value: '5511' } });
    fireEvent.click(screen.getByRole('button', { name: /Filtrar/ }));
    await waitFor(() => expect(getMock).toHaveBeenLastCalledWith('/api/logs/bot?limit=50&numero=5511'));
    // volta pro filtro vazio antes da lenta chegar
    fireEvent.change(screen.getByPlaceholderText('Filtrar por número…'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Filtrar/ }));
    await waitFor(() => expect(getMock).toHaveBeenLastCalledWith('/api/logs/bot?limit=50'));
    soltarLenta();
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('msg velho')).toBeNull();
    expect(screen.getByText('msg novo')).toBeTruthy();
  });
});
