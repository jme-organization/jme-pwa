import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

// O polling tem teste proprio (useAcompanharJob.test). Aqui o job termina na
// hora com o estado que o teste escolher, para provar o que a ficha faz depois.
let estadoFinal = null;
vi.mock('../../hooks/useAcompanharJob', () => ({
  useAcompanharJob: (inicial, _base, aoTerminar) => {
    useEffect(() => {
      if (estadoFinal) aoTerminar({ ...inicial, estado: estadoFinal, mensagem: estadoFinal === 'confirmado' ? 'Reconectou as 14:32' : null });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return { job: estadoFinal ? { ...inicial, estado: estadoFinal } : inicial, segundos: 0 };
  },
}));

import { ConexaoAgora } from './ConexaoAgora';
import { EVENTO_TOAST } from '../../utils/toast';

const PREVIA = {
  ok: true,
  contrato: { id: '101', pop: 'JME', popId: '1', cliente: 'Ana Souza' },
  login: 'ana.souza', logins: ['ana.souza'],
  onu: { onuId: '77', serial: '485754430A1B2C3D', slot: 0, pon: 3, login: 'ana.souza', rx: -19.9 },
  sessao: { disponivel: true, online: true, desde: '2026-12-06T13:02:00Z', ip: '100.64.0.9', mac: 'AA:AA:AA:AA:AA:AA', nas: 'nas-jme', sessoes: 1 },
  servico: { disponivel: true, id: '555', mac: '11:22:33:44:55:66' },
  acoes: {
    derrubar: { estado: 'pode', motivo: null },
    reset: { estado: 'pedir', motivo: null },
    mac: { estado: 'pode', motivo: null },
    desautorizar: { estado: 'pode', motivo: null },
    autorizar: { estado: 'nao', motivo: 'ja_tem_onu' },
    senha: { estado: 'nao', motivo: 'sem_permissao' },
  },
};

const erroHttp = (status, corpo, msg = 'erro') => Object.assign(new Error(msg), { status, corpo });

function previa(extra = {}) {
  getMock.mockImplementation((url) => (url.startsWith('/api/rede/servico/') ? Promise.resolve({ ...PREVIA, ...extra }) : Promise.resolve(null)));
}

async function abrirFolha(nome) {
  fireEvent.click(await screen.findByRole('button', { name: nome }));
  return screen.getByRole('dialog');
}

describe('ConexaoAgora (bloco da ficha)', () => {
  let toasts;
  const aoToast = (e) => toasts.push(e.detail);
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    estadoFinal = null;
    toasts = [];
    window.addEventListener(EVENTO_TOAST, aoToast);
  });
  afterEach(() => { cleanup(); window.removeEventListener(EVENTO_TOAST, aoToast); });

  it('backend antigo (404) ou resposta vazia: o bloco some sem aviso', async () => {
    getMock.mockRejectedValue(erroHttp(404, { erro: 'Rota nao encontrada' }));
    const { container } = render(<ConexaoAgora contratoId="101" />);
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/rede/servico/101', 20000));
    await waitFor(() => expect(container.innerHTML).toBe(''));
    cleanup();

    getMock.mockReset();
    getMock.mockResolvedValue(null);
    const r2 = render(<ConexaoAgora contratoId="101" />);
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    await waitFor(() => expect(r2.container.innerHTML).toBe(''));
  });

  it('erro de verdade (502) mostra aviso curto com Tentar de novo', async () => {
    getMock.mockRejectedValueOnce(erroHttp(502, { codigo: 'sgp_indisponivel' }));
    render(<ConexaoAgora contratoId="101" />);
    expect(await screen.findByText(/O SGP não respondeu/)).toBeTruthy();
    previa();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Online')).toBeTruthy();
  });

  it('desenha estado, campos e só os botões que a prévia mandou', async () => {
    previa({ acoes: { ...PREVIA.acoes, derrubar: { estado: 'nao', motivo: 'cedo_demais', esperaS: 45 } } });
    render(<ConexaoAgora contratoId="101" />);
    expect(await screen.findByText('Online')).toBeTruthy();
    expect(screen.getByText('100.64.0.9')).toBeTruthy();
    expect(screen.getByText('11:22:33:44:55:66')).toBeTruthy();
    expect(screen.getByText('-19.9 dBm')).toBeTruthy();

    const derrubar = screen.getByRole('button', { name: 'Derrubar sessão' });
    expect(derrubar.disabled).toBe(true);
    expect(screen.getByText('Feito agora há pouco. Espere 45 s.')).toBeTruthy();

    const reset = screen.getByRole('button', { name: /Reiniciar ONU/ });
    expect(within(reset).getByText('pede permissão')).toBeTruthy();
    expect(reset.className).toContain('acao-btn--reversivel');
    expect(screen.getByRole('button', { name: 'Desautorizar ONU' }).className).toContain('acao-btn--definitivo');
    expect(screen.queryByRole('button', { name: /Autorizar ONU/ })).toBeNull(); // nao/ja_tem_onu
    expect(screen.queryByRole('button', { name: /Ver senha/ })).toBeNull(); // nao/sem_permissao
  });

  it('trava do sistema: botões somem e a frase aparece uma vez', async () => {
    const off = { estado: 'nao', motivo: 'rede_desligada' };
    previa({ acoes: { derrubar: off, mac: off, senha: off, reset: { estado: 'nao', motivo: 'sem_onu' } } });
    render(<ConexaoAgora contratoId="101" />);
    expect(await screen.findAllByText(/desligados no servidor/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Derrubar|MAC|senha|Reiniciar/ })).toBeNull();
  });

  it('derrubar: um toque confirma; chave reaproveitada no toque repetido e depois de erro de rede', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Derrubar sessão');
    expect(within(folha).getByText(/reconecta sozinho/)).toBeTruthy();

    let rejeitar;
    postMock.mockImplementationOnce(() => new Promise((_, rej) => { rejeitar = rej; }));
    const confirmar = within(folha).getByRole('button', { name: 'Derrubar sessão' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar); // duplo toque
    expect(postMock).toHaveBeenCalledTimes(1);
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/rede/sessao/derrubar');
    expect(corpo).toMatchObject({ contratoId: '101', login: 'ana.souza', motivo: null });
    expect(corpo.chave).toBeTruthy();

    await act(async () => { rejeitar(new Error('O servidor demorou demais para responder.')); });
    expect(await within(folha).findByText('O servidor demorou demais para responder.')).toBeTruthy();

    postMock.mockResolvedValueOnce({ ok: true, job: { id: 'j1', estado: 'aceito' } });
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Derrubar sessão' })); });
    expect(postMock).toHaveBeenCalledTimes(2);
    expect(postMock.mock.calls[1][1].chave).toBe(corpo.chave); // mesma intencao, mesma chave

    // folha fecha e a linha de estado aparece
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('status').textContent).toMatch(/Derrubar sessão.*Na fila/);
  });

  it('nova intenção (fechar e abrir de novo) gera chave nova', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    postMock.mockRejectedValue(erroHttp(409, { codigo: 'ja_offline' }));
    let folha = await abrirFolha('Derrubar sessão');
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Derrubar sessão' })); });
    expect(await within(folha).findByText('O login já está offline — nada foi enviado.')).toBeTruthy();
    fireEvent.click(within(folha).getByRole('button', { name: 'Cancelar' }));
    folha = await abrirFolha('Derrubar sessão');
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Derrubar sessão' })); });
    expect(postMock.mock.calls[1][1].chave).not.toBe(postMock.mock.calls[0][1].chave);
  });

  it('job final: aviso curto, relê a prévia e a linha mostra o resultado', async () => {
    previa();
    estadoFinal = 'confirmado';
    render(<ConexaoAgora contratoId="101" />);
    postMock.mockResolvedValueOnce({ ok: true, job: { id: 'j1', estado: 'aceito' } });
    const folha = await abrirFolha('Derrubar sessão');
    const lidas = getMock.mock.calls.length;
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Derrubar sessão' })); });
    await waitFor(() => expect(toasts).toEqual([{ texto: 'Derrubar sessão: Reconectou as 14:32', tom: 'ok' }]));
    await waitFor(() => expect(getMock.mock.calls.length).toBeGreaterThan(lidas));
    expect(screen.getByRole('status').className).toContain('acao-status--ok');
  });

  it('MAC: confirmação digitada e motivo liberam o botão; depois oferece restaurar o anterior', async () => {
    previa();
    estadoFinal = 'confirmado';
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Trocar ou limpar MAC');
    const gravar = within(folha).getByRole('button', { name: 'Gravar MAC' });
    expect(gravar.disabled).toBe(true);

    fireEvent.change(within(folha).getByLabelText('MAC novo'), { target: { value: 'aa-bb-cc-dd-1e-2f' } });
    fireEvent.change(within(folha).getByLabelText('Motivo (obrigatório)'), { target: { value: 'roteador novo' } });
    fireEvent.change(within(folha).getByLabelText('Digite os 4 últimos do MAC novo'), { target: { value: '1E2E' } });
    expect(gravar.disabled).toBe(true);
    fireEvent.change(within(folha).getByLabelText('Digite os 4 últimos do MAC novo'), { target: { value: '1e2f' } });
    expect(gravar.disabled).toBe(false);

    postMock.mockResolvedValueOnce({ ok: true, job: { id: 'm1', estado: 'aceito' }, antes: { mac: '11:22:33:44:55:66' } });
    await act(async () => { fireEvent.click(gravar); });
    expect(postMock).toHaveBeenCalledWith('/api/rede/servico/mac', expect.objectContaining({
      contratoId: '101', login: 'ana.souza', mac: 'AA:BB:CC:DD:1E:2F', confirmacao: '1E2F', motivo: 'roteador novo', derrubarDepois: true,
    }), 30000);

    const restaurar = await screen.findByRole('button', { name: /Restaurar MAC anterior \(11:22:33:44:55:66\)/ });
    fireEvent.click(restaurar);
    const folha2 = screen.getByRole('dialog');
    expect(within(folha2).getByLabelText('MAC novo').value).toBe('11:22:33:44:55:66');
    expect(within(folha2).getByLabelText('Motivo (obrigatório)').value).toBe('Voltar ao MAC anterior');
  });

  it('MAC limpar pede LIMPAR', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Trocar ou limpar MAC');
    fireEvent.click(within(folha).getByRole('button', { name: 'Limpar' }));
    fireEvent.change(within(folha).getByLabelText('Motivo (obrigatório)'), { target: { value: 'tirar amarra' } });
    fireEvent.change(within(folha).getByLabelText('Digite LIMPAR para confirmar'), { target: { value: 'limpar' } });
    postMock.mockResolvedValueOnce({ ok: true, job: { id: 'm2', estado: 'aceito' }, antes: { mac: null } });
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Gravar MAC' })); });
    const corpo = postMock.mock.calls[0][1];
    expect(corpo).toMatchObject({ limpar: true, confirmacao: 'LIMPAR' });
    expect('mac' in corpo).toBe(false);
  });

  it('desautorizar vai para /api/fttx/operacao com motivo e os 4 últimos do serial', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Desautorizar ONU');
    fireEvent.change(within(folha).getByLabelText('Motivo (obrigatório)'), { target: { value: 'cancelou o contrato' } });
    fireEvent.change(within(folha).getByLabelText('Digite os 4 últimos do serial'), { target: { value: '2c3d' } });
    postMock.mockResolvedValueOnce({ ok: true, job: { id: 'f1', estado: 'aceito' } });
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Desautorizar ONU' })); });
    expect(postMock).toHaveBeenCalledWith('/api/fttx/operacao', expect.objectContaining({
      comando: 'desautorizar', onuId: '77', phyAddr: '485754430A1B2C3D', confirmacao: '2C3D', motivo: 'cancelou o contrato',
    }), 30000);
  });

  it('reiniciar ONU (pedir) manda motivo; 403 de permissão fecha a folha para o diálogo', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha(/Reiniciar ONU/);
    expect(within(folha).getByText(/painel abre o pedido para o dono/)).toBeTruthy();
    fireEvent.change(within(folha).getByLabelText('Motivo (opcional)'), { target: { value: 'sem navegar' } });
    postMock.mockRejectedValueOnce(erroHttp(403, { codigo: 'precisa_permissao', permissao: 'rede.reset_onu' }));
    await act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Reiniciar ONU' })); });
    expect(postMock.mock.calls[0][1]).toMatchObject({ comando: 'resetar', motivo: 'sem navegar', onuId: '77' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('login escolhido: mostra o pedido e trava as ações até a prévia DELE chegar; falhou, mostra Tentar de novo', async () => {
    let soltar;
    getMock.mockImplementation((url) => {
      if (url === '/api/rede/servico/101') return Promise.resolve({ ...PREVIA, logins: ['ana.souza', 'ana.loja'] });
      if (url === '/api/rede/servico/101?login=ana.loja') return new Promise((res, rej) => { soltar = { res, rej }; });
      return Promise.resolve(null);
    });
    render(<ConexaoAgora contratoId="101" />);
    const seletor = await screen.findByLabelText('Login PPPoE');
    expect(screen.getByRole('button', { name: 'Derrubar sessão' }).disabled).toBe(false);

    fireEvent.change(seletor, { target: { value: 'ana.loja' } });
    expect(seletor.value).toBe('ana.loja'); // mostra o login pedido, não o da prévia velha
    expect(screen.getByText(/Lendo o login ana.loja/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Derrubar sessão' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Derrubar sessão' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () => { soltar.rej(erroHttp(502, { codigo: 'sgp_indisponivel' })); });
    expect(screen.getByText(/Não consegui ler o login ana.loja/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Derrubar sessão' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await act(async () => { soltar.res({ ...PREVIA, login: 'ana.loja', logins: ['ana.souza', 'ana.loja'] }); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Derrubar sessão' }).disabled).toBe(false));
    const folha = await abrirFolha('Derrubar sessão');
    expect(within(folha).getByText('ana.loja')).toBeTruthy();
  });

  it('MAC trocado dentro da folha = chave nova; mesmo MAC no retry = mesma chave; chave_reutilizada renova e avisa', async () => {
    previa();
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Trocar ou limpar MAC');
    const preencher = (mac, conf) => {
      fireEvent.change(within(folha).getByLabelText('MAC novo'), { target: { value: mac } });
      fireEvent.change(within(folha).getByLabelText('Digite os 4 últimos do MAC novo'), { target: { value: conf } });
    };
    fireEvent.change(within(folha).getByLabelText('Motivo (obrigatório)'), { target: { value: 'roteador novo' } });
    const gravar = () => act(async () => { fireEvent.click(within(folha).getByRole('button', { name: 'Gravar MAC' })); });
    postMock.mockRejectedValue(new Error('O servidor demorou demais para responder.'));

    preencher('aa:bb:cc:dd:ee:01', 'EE01');
    await gravar();
    await gravar();
    preencher('aa:bb:cc:dd:ee:02', 'EE02');
    await gravar();
    const chaves = postMock.mock.calls.map((c) => c[1].chave);
    expect(chaves[1]).toBe(chaves[0]);
    expect(chaves[2]).not.toBe(chaves[1]);

    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'chave_reutilizada' }));
    await gravar();
    expect(within(folha).getByRole('alert').textContent).toMatch(/gerou uma confirmação nova/);
    await gravar();
    const c = postMock.mock.calls.map((x) => x[1].chave);
    expect(c[3]).toBe(c[2]);
    expect(c[4]).not.toBe(c[3]); // renovada sozinha depois do 409
  });

  it('Escape fecha só a folha', async () => {
    previa();
    const fora = vi.fn();
    document.addEventListener('keydown', fora);
    render(<ConexaoAgora contratoId="101" />);
    const folha = await abrirFolha('Derrubar sessão');
    fireEvent.keyDown(within(folha).getByLabelText('Motivo (opcional)'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fora).not.toHaveBeenCalled();
    document.removeEventListener('keydown', fora);
  });
});
