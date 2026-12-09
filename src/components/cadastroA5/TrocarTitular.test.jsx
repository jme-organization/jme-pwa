import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

import { BlocoTitular } from './TrocarTitular';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const CONTRATO = {
  id: '101', status: 'ativo', autoridade_registro: 'nosso', versao: 4,
  titulares_hist: [{ de_nome: 'Pedro', para_nome: 'Maria', motivo: 'venda', por: 'Dono', em: '2026-11-01T10:00:00Z' }],
};
const PREVIA = {
  ok: true, pode_trocar: true, versao: 4, avisos: [],
  previa: { para: { cliente_id: 'c2', nome: 'Joana', novo_cadastro: false }, cobranca: { cliente_id: 'cob1', campos: ['nome'] }, aplicar_no_sgp: [], comodato_movido: [], nao_migram: ['anotacoes', 'documentos'] },
};

let permissoes;
const pode = (p) => permissoes === null || permissoes.includes(p);
const recarregar = vi.fn();
const cad = (contrato = CONTRATO) => ({ contrato, cliente: { id: 'c1', nome: 'Maria', cpfcnpj: '52998224725' }, recarregar });
const desenhar = (c = cad(), onMudou = vi.fn()) => render(<MemoryRouter><BlocoTitular cad={c} pode={pode} onMudou={onMudou} /></MemoryRouter>);

const folha = () => within(screen.getByRole('dialog'));
async function abrirComExistente(numero = 'c2') {
  fireEvent.click(screen.getByRole('button', { name: /Trocar titular/ }));
  fireEvent.change(await screen.findByLabelText('CPF/CNPJ ou número do cliente'), { target: { value: numero } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
  fireEvent.change(screen.getByLabelText('Motivo da troca'), { target: { value: 'venda do imóvel' } });
}

beforeEach(() => {
  getMock.mockReset();
  // escolhido pelo numero: o documento vem do cadastro da pessoa
  getMock.mockImplementation((url) => (url === '/api/cadastro/clientes/c2'
    ? Promise.resolve({ ok: true, cliente: { id: 'c2', nome: 'Joana', cpfcnpj: '11144477735' } })
    : Promise.reject(erroHttp(404))));
  postMock.mockReset();
  recarregar.mockReset();
  permissoes = null;
});
afterEach(cleanup);

describe('Titular — bloco', () => {
  it('mostra o titular e as trocas anteriores; botão só com contrato.financeiro em contrato nosso ativo', () => {
    desenhar();
    expect(screen.getByText('Maria')).toBeTruthy();
    expect(screen.getByText('Pedro → Maria')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Trocar titular/ })).toBeTruthy();
    cleanup();
    permissoes = ['clientes.ver'];
    desenhar();
    expect(screen.queryByRole('button', { name: /Trocar titular/ })).toBeNull();
    cleanup();
    permissoes = null;
    desenhar(cad({ ...CONTRATO, status: 'cancelado' }));
    expect(screen.queryByRole('button', { name: /Trocar titular/ })).toBeNull();
  });

  it('pessoa nova só aparece com cliente.cadastrar', () => {
    permissoes = ['contrato.financeiro'];
    desenhar();
    fireEvent.click(screen.getByRole('button', { name: /Trocar titular/ }));
    expect(screen.queryByRole('radio', { name: 'Pessoa nova' })).toBeNull();
    expect(screen.getByText(/Cadastrar pessoa nova pede/)).toBeTruthy();
  });
});

describe('Titular — simular e trocar', () => {
  it('pessoa existente pelo número: simula, mostra o efeito e troca com versão e chave', async () => {
    postMock.mockImplementation((url) => Promise.resolve(url.endsWith('/simular') ? PREVIA : { ok: true, para: { nome: 'Joana' }, cobranca: { cliente_id: 'cob1' } }));
    const onMudou = vi.fn();
    desenhar(cad(), onMudou);
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/mesmo registro da lista de cobrança \(cob1\)/)).toBeTruthy();
    expect(postMock.mock.calls[0]).toEqual(['/api/cadastro/contratos/101/titular/simular', { motivo: 'venda do imóvel', novo_titular: { cliente_id: 'c2' } }, 30000]);
    fireEvent.click(folha().getByRole('button', { name: 'Trocar titular' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    const [url, corpo] = postMock.mock.calls[1];
    expect(url).toBe('/api/cadastro/contratos/101/titular');
    expect(corpo).toMatchObject({ motivo: 'venda do imóvel', novo_titular: { cliente_id: 'c2' }, versao: 4 });
    expect(corpo.confirmar_debito_atual).toBeUndefined();
    expect(corpo.chave).toMatch(/^tit-/);
    await waitFor(() => expect(recarregar).toHaveBeenCalled());
    expect(onMudou).toHaveBeenCalled();
  });

  it('busca por CPF usa /verificar e escolhe o cadastro; bloqueado não se escolhe', async () => {
    getMock.mockResolvedValue({ ok: true, existentes: [{ cliente_id: 'c5', nome: 'Joana Lima', onde: 'cadastro' }, { cliente_id: 'c6', nome: 'Caloteiro', bloqueado_cadastro: true }] });
    postMock.mockResolvedValue(PREVIA);
    desenhar();
    await abrirComExistente('529.982.247-25');
    expect(getMock).toHaveBeenCalledWith('/api/cadastro/clientes/verificar?doc=52998224725');
    expect(await screen.findByText('Joana Lima')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Escolher' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Escolher' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][1].novo_titular).toEqual({ cliente_id: 'c5' });
  });

  it('dívida em aberto: lista os meses e só troca com a caixa marcada', async () => {
    postMock.mockImplementation((url) => Promise.resolve(url.endsWith('/simular')
      ? { ...PREVIA, avisos: ['confirmar_debito_titular: passa para o novo titular (status pendente; meses em aberto: 10-2026, 11-2026).'] }
      : { ok: true }));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('Dívida em aberto passa para o novo titular')).toBeTruthy();
    expect(screen.getByText('10/2026')).toBeTruthy();
    expect(screen.getByText('11/2026')).toBeTruthy();
    const trocar = folha().getByRole('button', { name: 'Trocar titular' });
    expect(trocar.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/o novo titular assume estes meses/));
    expect(trocar.disabled).toBe(false);
    fireEvent.click(trocar);
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1].confirmar_debito_atual).toBe(true);
  });

  it('409 confirmar_debito_titular no trocar: mostra os meses e pede a caixa', async () => {
    postMock.mockImplementation((url) => (url.endsWith('/simular')
      ? Promise.resolve(PREVIA)
      : Promise.reject(erroHttp(409, { codigo: 'confirmar_debito_titular', status: 'promessa', meses_em_aberto: [{ mes: '12-2026', status: 'promessa' }] }))));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Trocar titular' }));
    expect(await screen.findByText('12/2026')).toBeTruthy();
    expect(screen.getByText(/Mês atual com promessa/)).toBeTruthy();
    expect(folha().getByRole('button', { name: 'Trocar titular' }).disabled).toBe(true);
  });

  it('recusa na prévia (já na lista de cobrança) vira frase; mudar campo apaga a prévia', async () => {
    postMock.mockResolvedValueOnce({ ok: true, pode_trocar: false, recusa: { codigo: 'titular_ja_na_lista' } });
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/Nunca dois registros da mesma pessoa/)).toBeTruthy();
    expect(folha().queryByRole('button', { name: 'Trocar titular' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Motivo da troca'), { target: { value: 'outra coisa' } });
    expect(screen.queryByText(/Nunca dois registros/)).toBeNull();
  });

  it('pessoa nova: valida o mini-formulário e manda `quem`', async () => {
    postMock.mockResolvedValue({ ...PREVIA, previa: { ...PREVIA.previa, para: { nome: 'Joana', novo_cadastro: true } } });
    desenhar();
    fireEvent.click(screen.getByRole('button', { name: /Trocar titular/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pessoa nova' }));
    fireEvent.change(screen.getByLabelText('Motivo da troca'), { target: { value: 'falecimento' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('Nome com pelo menos 3 letras.')).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Joana Souza' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '529.982.247-25' } });
    fireEvent.change(screen.getByLabelText('Celular com DDD'), { target: { value: '81999990000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/Vai nascer um cadastro novo para Joana/)).toBeTruthy();
    expect(postMock.mock.calls[0][1].novo_titular).toEqual({ quem: { tipo: 'PF', nome: 'Joana Souza', cpfcnpj: '52998224725', celulares: ['81999990000'], emails: [], avancado: {} } });
  });

  it('409 versão fecha a folha, relê e avisa', async () => {
    postMock.mockImplementation((url) => (url.endsWith('/simular') ? Promise.resolve(PREVIA) : Promise.reject(erroHttp(409, { codigo: 'versao' }))));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Trocar titular' }));
    expect(await screen.findByText(/Alguém mudou este contrato agora/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(recarregar).toHaveBeenCalled();
  });
});

describe('Titular — revisão do PR #52', () => {
  const adiado = () => { let r; const p = new Promise((ok) => { r = ok; }); return { p, r }; };

  it('o topo da prévia diz quem vira titular (nome + documento); sem nome, a troca trava', async () => {
    postMock.mockResolvedValueOnce(PREVIA);
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    const topo = await screen.findByLabelText('Novo titular');
    expect(within(topo).getByText('Joana')).toBeTruthy();
    expect(within(topo).getByText('111.444.777-35')).toBeTruthy();
    expect(folha().getByRole('button', { name: 'Trocar titular' }).disabled).toBe(false);
    cleanup();
    postMock.mockResolvedValueOnce({ ...PREVIA, previa: { ...PREVIA.previa, para: { cliente_id: 'c2', nome: null } } });
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/a troca fica travada/)).toBeTruthy();
    expect(folha().getByRole('button', { name: 'Trocar titular' }).disabled).toBe(true);
  });

  it('documento que não se confirma (cadastro não lido) também trava', async () => {
    getMock.mockRejectedValue(erroHttp(500));
    postMock.mockResolvedValueOnce(PREVIA);
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('documento não confirmado')).toBeTruthy();
    expect(folha().getByRole('button', { name: 'Trocar titular' }).disabled).toBe(true);
  });

  it('/verificar: a resposta velha é descartada', async () => {
    const velho = adiado();
    getMock.mockReset();
    getMock.mockImplementationOnce(() => velho.p)
      .mockImplementationOnce(() => Promise.resolve({ ok: true, existentes: [{ cliente_id: 'c7', nome: 'Nova Busca' }] }));
    desenhar();
    fireEvent.click(screen.getByRole('button', { name: /Trocar titular/ }));
    const campo = await screen.findByLabelText('CPF/CNPJ ou número do cliente');
    fireEvent.change(campo, { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    fireEvent.change(campo, { target: { value: '111.444.777-35' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Nova Busca')).toBeTruthy();
    velho.r({ ok: true, existentes: [{ cliente_id: 'c1', nome: 'Busca Velha' }] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('Busca Velha')).toBeNull();
    expect(screen.getByText('Nova Busca')).toBeTruthy();
  });

  it('mexer na busca apaga a prévia', async () => {
    postMock.mockResolvedValue(PREVIA);
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('O que vai acontecer')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('CPF/CNPJ ou número do cliente'), { target: { value: 'c3' } });
    expect(screen.queryByText('O que vai acontecer')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver o que muda' })).toBeTruthy();
  });

  it('prévia: só a última resposta vale, e trocar manda o destino e o motivo congelados na prévia', async () => {
    const velha = adiado();
    postMock.mockImplementationOnce(() => velha.p)
      .mockImplementationOnce(() => Promise.resolve(PREVIA))
      .mockImplementationOnce(() => Promise.resolve({ ok: true, para: { nome: 'Joana' } }));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    // mudou o motivo com a 1a previa no ar: ela fica velha
    fireEvent.change(screen.getByLabelText('Motivo da troca'), { target: { value: 'falecimento do titular' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    await screen.findByLabelText('Novo titular');
    velha.r({ ok: true, pode_trocar: false, recusa: { codigo: 'mesmo_titular' } });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/já é a titular/)).toBeNull();
    fireEvent.click(folha().getByRole('button', { name: 'Trocar titular' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(3));
    expect(postMock.mock.calls[2][1]).toMatchObject({ motivo: 'falecimento do titular', novo_titular: { cliente_id: 'c2' } });
    expect(postMock.mock.calls[2][1]).toMatchObject({ motivo: postMock.mock.calls[1][1].motivo, novo_titular: postMock.mock.calls[1][1].novo_titular });
  });

  it('chave_reusada: não diz que recarregou e o próximo toque é pedido novo', async () => {
    postMock.mockImplementation((url) => (url.endsWith('/simular') ? Promise.resolve(PREVIA) : Promise.reject(erroHttp(409, { codigo: 'chave_reusada' }))));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Trocar titular' }));
    const aviso = await screen.findByText(/Confira na ficha se a troca já aconteceu/);
    expect(aviso.textContent).not.toMatch(/Recarreguei/);
    fireEvent.click(folha().getByRole('button', { name: 'Trocar titular' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(3));
    expect(postMock.mock.calls[2][1].chave).not.toBe(postMock.mock.calls[1][1].chave);
  });
});

describe('Titular — revisão 2 do PR #52', () => {
  it('enquanto envia: campos travados e mexer não apaga a prévia', async () => {
    let soltar;
    postMock.mockImplementation((url) => (url.endsWith('/simular') ? Promise.resolve(PREVIA) : new Promise((r) => { soltar = r; })));
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Trocar titular' }));
    await waitFor(() => expect(screen.getByLabelText('Motivo da troca').matches(':disabled')).toBe(true));
    expect(screen.getByLabelText('CPF/CNPJ ou número do cliente').matches(':disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo da troca'), { target: { value: 'outra coisa' } });
    expect(screen.getByText('O que vai acontecer')).toBeTruthy();
    soltar({ ok: true, para: { nome: 'Joana' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('403 ao ler o cadastro sem cliente.cadastrar: manda pedir a quem tem acesso', async () => {
    permissoes = ['contrato.financeiro'];
    getMock.mockRejectedValue(erroHttp(403, { codigo: 'sem_permissao' }));
    postMock.mockResolvedValue(PREVIA);
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('Sem permissão para conferir o titular — peça a quem tem acesso.')).toBeTruthy();
    expect(screen.queryByText(/Busque a pessoa pelo CPF\/CNPJ/)).toBeNull();
    expect(folha().getByRole('button', { name: 'Trocar titular' }).disabled).toBe(true);
  });

  it('403 com cliente.cadastrar: continua sugerindo a busca por CPF', async () => {
    getMock.mockRejectedValue(erroHttp(403, { codigo: 'sem_permissao' }));
    postMock.mockResolvedValue(PREVIA);
    desenhar();
    await abrirComExistente('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/Busque a pessoa pelo CPF\/CNPJ/)).toBeTruthy();
  });
});
