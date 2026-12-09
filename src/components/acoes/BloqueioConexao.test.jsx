import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

import { BloqueioConexao, diaCurto, diaSeguinte, travaVelha } from './BloqueioConexao';

const LIGADO = {
  ok: true, ligado: true, motivo_desligado: null, desbloqueio_disponivel: true, pode_bloquear: true, restrito_a_teste: true,
  logins: [{ login: 'login_de_teste', liberado: true }], bloqueio: null,
};
const BLOQUEADO = {
  contrato_id: '100', login: 'login_de_teste', estado: 'bloqueado', bloqueado_em: '2026-12-08T14:02:00Z',
  bloqueado_por: 'Dono', motivo: '2 meses em atraso', origem: 'painel', queda_confirmada: true,
  promessa_ate: null, aguarda_promessa: false, alerta: null,
};
const erroHttp = (status, corpo, msg = 'erro') => Object.assign(new Error(msg), { status, corpo });

function responde(dados) {
  getMock.mockImplementation(() => Promise.resolve(dados));
}

describe('BloqueioConexao (bloco da ficha)', () => {
  beforeEach(() => { getMock.mockReset(); postMock.mockReset(); });
  afterEach(cleanup);

  it('backend antigo (404), desligado ou sem permissao: o bloco nao aparece', async () => {
    getMock.mockRejectedValueOnce(erroHttp(404, { erro: 'nao' }));
    const a = render(<BloqueioConexao contratoId="100" />);
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/clientes/100/bloqueio', 20000));
    await waitFor(() => expect(a.container.innerHTML).toBe(''));
    a.unmount();

    responde({ ...LIGADO, ligado: false, motivo_desligado: 'flag_desligada' });
    const b = render(<BloqueioConexao contratoId="100" />);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    expect(b.container.innerHTML).toBe('');
    b.unmount();

    responde({ ...LIGADO, pode_bloquear: false });
    const c = render(<BloqueioConexao contratoId="100" />);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(3));
    expect(c.container.innerHTML).toBe('');
  });

  it('bloquear pede confirmacao clara e manda o login; depois rele o estado', async () => {
    responde(LIGADO);
    postMock.mockResolvedValue({ ok: true, estado: BLOQUEADO });
    render(<BloqueioConexao contratoId="100" />);
    fireEvent.click(await screen.findByRole('button', { name: /Bloquear conexão/ }));
    const folha = screen.getByRole('dialog');
    expect(within(folha).getByText(/DERRUBA A INTERNET/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.change(within(folha).getByLabelText(/Motivo/), { target: { value: 'Atraso' } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Bloquear e derrubar' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/clientes/100/bloqueio', { login: 'login_de_teste', motivo: 'Atraso' }, 120000));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
  });

  it('cancelar fecha sem mandar nada', async () => {
    responde(LIGADO);
    render(<BloqueioConexao contratoId="100" />);
    fireEvent.click(await screen.findByRole('button', { name: /Bloquear conexão/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('bloqueada: mostra desde, por quem e o motivo; Desbloquear chama a rota certa', async () => {
    responde({ ...LIGADO, bloqueio: BLOQUEADO });
    postMock.mockResolvedValue({ ok: true });
    render(<BloqueioConexao contratoId="100" />);
    expect(await screen.findByText('Bloqueada')).toBeTruthy();
    expect(screen.getByText(/^desde /)).toBeTruthy();
    expect(screen.getByText('Dono')).toBeTruthy();
    expect(screen.getByText('2 meses em atraso')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Bloquear conexão/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Desbloquear/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/clientes/100/desbloqueio', {}, 120000));
  });

  it('liberada por promessa: mostra ate quando e o dia do rebloqueio', async () => {
    responde({ ...LIGADO, bloqueio: { ...BLOQUEADO, estado: 'liberado', aguarda_promessa: true, promessa_ate: '2026-12-31' } });
    render(<BloqueioConexao contratoId="100" />);
    expect(await screen.findByText('Liberada por promessa')).toBeTruthy();
    expect(screen.getByText(/até 31\/12 · sem pagar, volta a bloquear dia 01\/01 às 9h/)).toBeTruthy();
  });

  it('login fora do teste: botao desabilitado com o porque; erro do backend aparece na folha', async () => {
    responde({ ...LIGADO, logins: [{ login: 'outro', liberado: false }] });
    const a = render(<BloqueioConexao contratoId="200" />);
    const botao = await screen.findByRole('button', { name: /Bloquear conexão/ });
    expect(botao.disabled).toBe(true);
    expect(screen.getByText(/só o PPPoE de teste/)).toBeTruthy();
    a.unmount();

    responde(LIGADO);
    postMock.mockRejectedValue(erroHttp(409, { codigo: 'em_andamento' }));
    render(<BloqueioConexao contratoId="100" />);
    fireEvent.click(await screen.findByRole('button', { name: /Bloquear conexão/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bloquear e derrubar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/em andamento/)).toBeTruthy();
  });

  it('R6: desligado, cliente bloqueado continua com Desbloquear (nunca fica preso); sem bloqueio, some', async () => {
    responde({ ...LIGADO, ligado: false, motivo_desligado: 'flag_desligada', bloqueio: BLOQUEADO });
    const a = render(<BloqueioConexao contratoId="100" />);
    expect(await screen.findByRole('button', { name: /Desbloquear/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Bloquear conexão/ })).toBeNull();
    a.unmount();
    responde({ ...LIGADO, ligado: false, bloqueio: { ...BLOQUEADO, estado: 'liberado' } });
    const b = render(<BloqueioConexao contratoId="100" />);
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(2));
    expect(b.container.innerHTML).toBe('');
  });

  it('R4: conferir mostra o alerta, tentar de novo e Descartar (com motivo obrigatorio)', async () => {
    responde({ ...LIGADO, bloqueio: { ...BLOQUEADO, estado: 'conferir', alerta: 'A senha no SGP nao e a que o painel pos.' } });
    postMock.mockResolvedValue({ ok: true });
    render(<BloqueioConexao contratoId="100" />);
    expect(await screen.findByText('Conferir a senha')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tentar desbloquear de novo/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Descartar senha guardada/ }));
    const folha = screen.getByRole('dialog');
    const ok = within(folha).getByRole('button', { name: 'Descartar senha' });
    expect(ok.disabled).toBe(true);
    fireEvent.change(within(folha).getByLabelText(/Motivo/), { target: { value: 'Conferi no SGP' } });
    fireEvent.click(ok);
    await waitFor(() => expect(postMock).toHaveBeenCalledWith('/api/clientes/100/bloqueio/descartar-senha', { motivo: 'Conferi no SGP' }, 120000));
  });

  it('R7: acao parada ha mais de 10 min mostra Retomar da mesma acao', async () => {
    const antigo = new Date(Date.now() - 11 * 60 * 1000).toISOString();
    responde({ ...LIGADO, bloqueio: { ...BLOQUEADO, estado: 'desbloqueando', atualizado_em: antigo } });
    render(<BloqueioConexao contratoId="100" />);
    expect(await screen.findByRole('button', { name: /Retomar desbloqueio/ })).toBeTruthy();
    expect(travaVelha({ estado: 'bloqueando', atualizado_em: new Date().toISOString() })).toBe(false);
  });

  it('datas', () => {
    expect(diaCurto('2026-12-10')).toBe('10/12');
    expect(diaSeguinte('2026-12-31')).toBe('2027-01-01');
    expect(diaCurto(null)).toBe(null);
  });
});
