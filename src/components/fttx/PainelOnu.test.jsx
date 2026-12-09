import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('../../api/client', () => ({ api: { get: () => new Promise(() => {}), post: vi.fn() } }));
vi.mock('./Diagnostico', () => ({ Diagnostico: () => null }));

import { PainelOnu } from './PainelOnu';
import { FormAutorizar } from './FormAutorizar';

const ONU = { id: 77, phy_addr: '485754430A1B2C3D', slot: 0, pon: 3, vlan: 100, mode: 'pppoe', info_rx: -20, _cliente: { estado: 'casado', nome: 'Ana' } };

describe('PainelOnu: motivo nas operações', () => {
  afterEach(cleanup);

  it('desautorizar exige motivo + 4 últimos do serial e manda os dois', async () => {
    const operar = vi.fn();
    render(<PainelOnu onu={ONU} escritaHabilitada onOperar={operar} ocupado={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Desautorizar' }));
    const botoes = screen.getAllByRole('button', { name: 'Desautorizar' });
    const confirmar = botoes[botoes.length - 1];
    fireEvent.change(screen.getByLabelText(/4 últimos do serial/), { target: { value: '2c3d' } });
    expect(confirmar.disabled).toBe(true); // falta o motivo
    fireEvent.change(screen.getByLabelText('Motivo (obrigatório)'), { target: { value: 'cancelou' } });
    expect(confirmar.disabled).toBe(false);
    await act(async () => { fireEvent.click(confirmar); });
    expect(operar).toHaveBeenCalledWith('desautorizar', ONU, '2C3D', 'cancelou', expect.any(String));
  });

  it('reiniciar confirma com motivo opcional (laranja = reversível)', async () => {
    const operar = vi.fn();
    render(<PainelOnu onu={ONU} escritaHabilitada onOperar={operar} ocupado={false} />);
    const abrir = screen.getByRole('button', { name: 'Reiniciar ONU' });
    expect(abrir.className).toContain('btn-suspende');
    fireEvent.click(abrir);
    expect(operar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Motivo (opcional)'), { target: { value: ' sem navegar ' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reiniciar ONU' })); });
    expect(operar).toHaveBeenCalledWith('resetar', ONU, undefined, 'sem navegar', expect.any(String));
  });

  it('chave: uma por confirmação aberta; retry depois de falha reusa; 409 chave_reutilizada renova', async () => {
    const operar = vi.fn()
      .mockResolvedValueOnce({ ok: false, codigo: null }) // erro de rede
      .mockResolvedValueOnce({ ok: false, codigo: 'chave_reutilizada' })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });
    render(<PainelOnu onu={ONU} escritaHabilitada onOperar={operar} ocupado={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar ONU' }));
    const confirmar = () => act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Reiniciar ONU' }).at(-1)); });
    await confirmar();
    expect(screen.getByLabelText('Motivo (opcional)')).toBeTruthy(); // falhou: continua aberta
    await confirmar();
    expect(operar.mock.calls[1][4]).toBe(operar.mock.calls[0][4]); // retry = mesma chave
    await confirmar();
    expect(operar.mock.calls[2][4]).not.toBe(operar.mock.calls[1][4]); // depois do 409: chave nova
    expect(screen.queryByLabelText('Motivo (opcional)')).toBeNull(); // sucesso fecha

    // abrir de novo (outro dia, outro reset) = outra chave
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar ONU' }));
    await confirmar();
    expect(new Set(operar.mock.calls.map((c) => c[4])).size).toBe(3);
  });
});

describe('FormAutorizar: motivo obrigatório e cliente fixo da ficha', () => {
  afterEach(cleanup);

  it('com clienteFixo já vem escolhido; só autoriza com motivo, e manda o motivo', async () => {
    const autorizar = vi.fn();
    render(
      <FormAutorizar
        onu={{ phy_addr: 'ABCD00001111', slot: 0, pon: 3 }}
        onAutorizar={autorizar}
        onCancelar={() => {}}
        clienteFixo={{ login: 'ana.souza', contratoId: '101', nome: 'ANA SOUZA' }}
      />,
    );
    expect(screen.getByText('ana.souza')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Trocar' })).toBeNull();
    expect(screen.getByDisplayValue('Jme - Ana')).toBeTruthy();
    const botao = screen.getByRole('button', { name: 'Autorizar ONU' });
    expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo (obrigatório)'), { target: { value: 'instalação nova' } });
    expect(botao.disabled).toBe(false);
    await act(async () => { fireEvent.click(botao); });
    expect(autorizar).toHaveBeenCalledWith(expect.objectContaining({
      serial: 'ABCD00001111', contratoId: '101', pppoeLogin: 'ana.souza', motivo: 'instalação nova', modo: 'pppoe', chave: expect.any(String),
    }));
  });

  it('autorizar: retry reusa a chave do form; chave_reutilizada renova; form novo, chave nova', async () => {
    const autorizar = vi.fn()
      .mockResolvedValueOnce({ ok: false, codigo: null })
      .mockResolvedValueOnce({ ok: false, codigo: 'chave_reutilizada' })
      .mockResolvedValueOnce({ ok: true });
    const props = { onu: { phy_addr: 'ABCD00001111', slot: 0, pon: 3 }, onAutorizar: autorizar, onCancelar: () => {}, clienteFixo: { login: 'ana', contratoId: '1', nome: 'Ana' } };
    const { unmount } = render(<FormAutorizar {...props} />);
    fireEvent.change(screen.getByLabelText('Motivo (obrigatório)'), { target: { value: 'nova' } });
    const clicar = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Autorizar ONU' })); });
    await clicar();
    await clicar();
    await clicar();
    const [c1, c2, c3] = autorizar.mock.calls.map((c) => c[0].chave);
    expect(c2).toBe(c1);
    expect(c3).not.toBe(c2);
    unmount();
    render(<FormAutorizar {...props} />);
    fireEvent.change(screen.getByLabelText('Motivo (obrigatório)'), { target: { value: 'nova' } });
    await clicar();
    expect(autorizar.mock.calls[3][0].chave).not.toBe(c3);
  });
});
