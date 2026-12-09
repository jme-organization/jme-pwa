// Fatia A4: tela "Reajuste em lote" e o acompanhamento do lote.
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
  getToken: () => 'tk',
}));
let euAtual = { id: 'u1', acesso_total: true };
vi.mock('../contexts/AuthContext', () => ({ useEu: () => euAtual, usePode: () => () => true }));

import { PageReajuste } from './reajuste';
import { useAcompanharLote } from '../hooks/useAcompanharLote';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const esp = (s) => String(s).replace(/\s/g, ' ');

const PREVIA = {
  ok: true, simulacao: true, regra: { tipo: 'preco_do_plano' },
  itens: [
    { contrato_id: '11', cliente_id: 'a', pop_id: '1', plano_nome: 'Fibra 300', status: 'ativo', versao: 2, cobrado: true, carne_ativo: true, valor_antes: 9990, valor_depois: 10990, efetivo_antes: 9990, efetivo_depois: 10990 },
    { contrato_id: '12', cliente_id: 'b', pop_id: '2', plano_nome: 'Fibra 300', status: 'suspenso', versao: 0, cobrado: false, carne_ativo: false, valor_antes: 9990, valor_depois: 10990, efetivo_antes: 8990, efetivo_depois: 9990 },
  ],
  pulados: [{ contrato_id: '13', motivo: 'valor_diferenciado' }],
  totais: {}, limite_atingido: false,
};
const RELATORIO = {
  ok: true, lote_id: 'r1', regra: { tipo: 'preco_do_plano' }, motivo: 'reajuste anual',
  aplicados: [{ contrato_id: '11', de: 9990, para: 10990 }],
  recusados: [{ contrato_id: '12', codigo: 'versao', mensagem: 'Alguem mudou' }],
  carnes_a_substituir: [{ contrato_id: '11', cliente_id: 'c1' }], aplicar_no_sgp: 2,
};

let url = '';
function Onde() { url = `${useLocation().pathname}${useLocation().search}`; return null; }
const tela = (rota = '/painel/reajuste?plano=p1&regra=preco_do_plano') => render(
  <MemoryRouter initialEntries={[rota]}>
    <Routes><Route path="/painel/reajuste" element={<><PageReajuste /><Onde /></>} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  euAtual = { id: 'u1', acesso_total: true };
  getMock.mockReset(); postMock.mockReset();
  getMock.mockImplementation((u) => {
    if (u === '/api/planos') return Promise.resolve({ planos: [{ id: 'p1', nome: 'Fibra 300', valor_centavos: 10990 }] });
    if (u === '/api/gestao/pops') return Promise.resolve({ pops: [{ id: '1', nome: 'JME' }, { id: '2', nome: 'OURO' }] });
    return Promise.reject(erroHttp(404));
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('reajuste em lote', () => {
  it('so dono/administrador', () => {
    euAtual = { id: 'u2', acesso_total: false };
    tela();
    expect(screen.getByText('O reajuste em lote é só para dono ou administrador.')).toBeTruthy();
  });

  it('simula com o plano da URL; nenhum contrato nasce marcado; pulados com o motivo', async () => {
    postMock.mockResolvedValue(PREVIA);
    tela();
    await waitFor(() => expect(screen.getByLabelText('Plano').value).toBe('p1'));
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][0]).toBe('/api/cadastro/reajustes/simular');
    expect(postMock.mock.calls[0][1]).toEqual({ filtros: { plano_id: 'p1', status: ['novo', 'ativo', 'reduzido', 'suspenso'] }, regra: { tipo: 'preco_do_plano' } });
    const caixas = await screen.findAllByRole('checkbox', { name: /Reajustar contrato/ });
    expect(caixas).toHaveLength(2);
    expect(caixas.every((c) => !c.checked)).toBe(true);
    expect(screen.getByText('0 de 2 marcado(s)')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Aplicar em 0 contrato/ }).disabled).toBe(true);
    expect(screen.getByText(/Tem valor diferenciado/)).toBeTruthy();
    const linha = screen.getAllByRole('row')[1];
    expect(within(linha).getByText('carnê Efí ativo')).toBeTruthy();
    expect(within(linha).getByText('JME')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar todos (2)' }));
    expect(screen.getByText('2 de 2 marcado(s)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Desmarcar todos' }));
    expect(screen.getByText('0 de 2 marcado(s)')).toBeTruthy();
  });

  it('mudar filtro apaga a previa (nunca aplicar o que nao foi simulado)', async () => {
    postMock.mockResolvedValue(PREVIA);
    tela();
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    await screen.findByText('0 de 2 marcado(s)');
    fireEvent.click(screen.getByRole('button', { name: 'Só cobrados' }));
    expect(screen.queryByText('0 de 2 marcado(s)')).toBeNull();
  });

  it('aplica SO os marcados com motivo e chave; acompanha pelo ?lote= e mostra o relatorio', async () => {
    postMock.mockImplementation((u) => {
      if (u === '/api/cadastro/reajustes/simular') return Promise.resolve(PREVIA);
      if (u === '/api/cadastro/reajustes/aplicar') return Promise.resolve({ ok: true, lote_id: 'r1', estado: 'em_andamento' });
      return Promise.reject(erroHttp(404));
    });
    getMock.mockImplementation((u) => {
      if (u === '/api/cadastro/reajustes/r1') return Promise.resolve({ ok: true, reajuste: { id: 'r1', estado: 'concluido', relatorio: RELATORIO, parado: false } });
      if (u === '/api/planos') return Promise.resolve({ planos: [] });
      return Promise.resolve({ pops: [] });
    });
    tela();
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Reajustar contrato 11' }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar em 1 contrato/ }));
    expect(screen.getByText(/Diga o motivo/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Motivo do reajuste'), { target: { value: 'reajuste anual' } });
    fireEvent.click(screen.getByRole('button', { name: /Aplicar em 1 contrato/ }));
    const conf = screen.getByText(/Vai mudar o valor de 1 contrato/);
    expect(esp(conf.textContent)).toMatch(/de R\$ 99,90 para R\$ 109,90 no total \(\+R\$ 10,00\)/);
    expect(esp(conf.textContent)).toMatch(/1 com carnê Efí ativo/);
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar agora' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1]).toEqual({
      chave: expect.stringMatching(/^rj-/), motivo: 'reajuste anual', regra: { tipo: 'preco_do_plano' },
      itens: [{ contrato_id: '11', versao: 2, valor_depois: 10990 }],
    });
    await waitFor(() => expect(url).toMatch(/lote=r1/));
    expect(await screen.findByText(/Reajuste concluído: 1 de 2 contrato\(s\) mudaram/)).toBeTruthy();
    expect(screen.getByText('Alguém mudou o contrato depois da prévia: simule de novo.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir Aplicar no SGP' }).getAttribute('href')).toBe('/painel/cadastro?aba=aplicar');
    expect(screen.getAllByRole('link', { name: 'Abrir ficha' })[0].getAttribute('href')).toBe('/painel/clientes?ficha=11&aba=contrato');
  });

  it('chave ja usada com outra selecao: gera chave nova e pede para tocar de novo', async () => {
    postMock.mockImplementation((u) => {
      if (u === '/api/cadastro/reajustes/simular') return Promise.resolve(PREVIA);
      return Promise.reject(erroHttp(409, { codigo: 'chave_reusada' }));
    });
    tela();
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Reajustar contrato 12' }));
    fireEvent.change(screen.getByLabelText('Motivo do reajuste'), { target: { value: 'anual' } });
    fireEvent.click(screen.getByRole('button', { name: /Aplicar em 1 contrato/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar agora' }));
    expect(await screen.findByText(/Gerei um pedido novo/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Aplicar em 1 contrato/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar agora' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(3));
    expect(postMock.mock.calls[2][1].chave).not.toBe(postMock.mock.calls[1][1].chave);
  });

  it('lote parado (o servidor caiu): Retomar pelo id e volta a acompanhar', async () => {
    let lido = 0;
    getMock.mockImplementation((u) => {
      if (u === '/api/cadastro/reajustes/r9') {
        lido += 1;
        return Promise.resolve(lido === 1
          ? { ok: true, reajuste: { id: 'r9', estado: 'em_andamento', parado: true, progresso: { feitos: 1, total: 2, aplicados: 1, recusados: 0 } } }
          : { ok: true, reajuste: { id: 'r9', estado: 'concluido', relatorio: { ...RELATORIO, recusados: [], carnes_a_substituir: [], aplicar_no_sgp: 0 } } });
      }
      return Promise.resolve({});
    });
    postMock.mockResolvedValue({ ok: true, lote_id: 'r9', estado: 'em_andamento' });
    tela('/painel/reajuste?lote=r9');
    expect(await screen.findByText(/Parado no meio: 1 de 2 contrato/)).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
    fireEvent.click(screen.getByRole('button', { name: /Retomar/ }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/cadastro/reajustes/r9/retomar', {}));
    expect(await screen.findByText(/Reajuste concluído: 1 de 1 contrato/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Novo reajuste' }));
    await waitFor(() => expect(url).toBe('/painel/reajuste'));
  });
});

describe('revisao do PR #50', () => {
  it('enquanto simula, filtros e regra travam; a previa chega depois', async () => {
    let soltar;
    postMock.mockImplementationOnce(() => new Promise((r) => { soltar = r; }));
    tela();
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect(screen.getByRole('button', { name: 'Simulando…' }).disabled).toBe(true);
    expect(screen.getByLabelText('Plano').matches(':disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Só cobrados' }).matches(':disabled')).toBe(true);
    expect(screen.getByRole('radio', { name: 'Percentual' }).matches(':disabled')).toBe(true);
    await act(async () => { soltar(PREVIA); });
    expect(await screen.findByText('0 de 2 marcado(s)')).toBeTruthy();
    expect(screen.getByLabelText('Plano').matches(':disabled')).toBe(false);
  });

  it('resposta do lote sem dado vira erro com "Conferir de novo", que le de novo', async () => {
    let lido = 0;
    getMock.mockImplementation((u) => {
      if (u === '/api/cadastro/reajustes/r5') {
        lido += 1;
        return Promise.resolve(lido === 1 ? {} : { ok: true, reajuste: { id: 'r5', estado: 'concluido', relatorio: { ...RELATORIO, recusados: [], carnes_a_substituir: [], aplicar_no_sgp: 0 } } });
      }
      return Promise.resolve({});
    });
    tela('/painel/reajuste?lote=r5');
    fireEvent.click(await screen.findByRole('button', { name: /Conferir de novo/ }));
    expect(await screen.findByText(/Reajuste concluído/)).toBeTruthy();
    expect(lido).toBe(2);
  });
});

describe('useAcompanharLote', () => {
  const visibilidade = (v) => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });

  it('pergunta de 3 em 3 s so com a aba visivel e para no estado final', async () => {
    vi.useFakeTimers();
    visibilidade('visible');
    const respostas = [
      { reajuste: { id: 'r1', estado: 'em_andamento', progresso: { feitos: 1, total: 3 } } },
      { reajuste: { id: 'r1', estado: 'em_andamento', progresso: { feitos: 2, total: 3 } } },
      { reajuste: { id: 'r1', estado: 'concluido', relatorio: { aplicados: [], recusados: [] } } },
    ];
    getMock.mockImplementation(() => Promise.resolve(respostas.shift()));
    const { result } = renderHook(() => useAcompanharLote('r1', 3000));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.lote.progresso.feitos).toBe(1);
    visibilidade('hidden');
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(getMock).toHaveBeenCalledTimes(1);
    visibilidade('visible');
    await act(async () => { document.dispatchEvent(new window.Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0); });
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(result.current.lote.progresso.feitos).toBe(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(result.current.lote.estado).toBe('concluido');
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(getMock).toHaveBeenCalledTimes(3);
  });
});
