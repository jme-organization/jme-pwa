import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
const patchMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), patch: (...a) => patchMock(...a) },
  getToken: () => 'tk',
}));

import { BlocoDados, BlocoContatos, BlocoEndereco } from './BlocosCliente';
import { BlocoContrato } from './BlocoContrato';
import { BlocoFinanceiro } from './BlocoFinanceiro';
import { BlocosServico } from './BlocoServico';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const CLIENTE = {
  id: '55', versao: 4, nome: 'Ana Souza', tipo: 'PF', cpfcnpj: '52998224725', registro_editavel: true,
  contatos_lista: [
    { tipo: 'celular', valor: '81999990000', nome: null, avisos: ['cobranca', 'os'] },
    { tipo: 'whatsapp', valor: '81988881111', nome: null, avisos: ['cobranca'] },
  ],
  endereco: { cep: '50000000', logradouro: 'Rua A', numero: '12', bairro: 'Centro', cidade: 'Recife', uf: 'PE' },
};
const CONTRATO = {
  id: '101', cliente_id: '55', versao: 3, status: 'ativo', autoridade_registro: 'nosso', autoridade_rede: 'sgp', pop_id: '1',
  plano_id: '7', plano_nome: 'Fibra 300', valor_centavos: 9990, vencimento_dia: 10, forma_cobranca: 'boleto_pix',
  endereco_instalacao: CLIENTE.endereco, endereco_cobranca: null,
  servicos: [{ id: 's1', versao: 2, login: 'ana.souza', login_min: 'ana.souza', autoridade_rede: 'sgp', cto: 'CTO-3', cto_porta: 4 }],
};

const recarregar = vi.fn();
const todas = () => true;
const so = (...perms) => (p) => perms.includes(p);

/** Guarda cliente/contrato em estado, como o useCadastroFicha (409 versao atualiza). */
let mexerDeFora = null; // simula outro bloco/pessoa mudando o registro na ficha
function Casca({ cliente = CLIENTE, contrato = CONTRATO, children }) {
  const [c, setC] = useState(cliente);
  mexerDeFora = (a) => setC((x) => ({ ...x, ...a }));
  const [k, setK] = useState(contrato);
  const cad = {
    estado: 'ok', cliente: c, contrato: k, erro: '', recarregar,
    atualizarCliente: (a) => setC((x) => ({ ...x, ...a })),
    atualizarContrato: (a) => setK((x) => ({ ...x, ...a, servicos: x.servicos })),
    atualizarServico: (sid, a) => setK((x) => ({ ...x, servicos: x.servicos.map((s) => (s.id === sid ? { ...s, ...a } : s)) })),
  };
  return <MemoryRouter>{children(cad)}</MemoryRouter>;
}

const editar = (nome) => fireEvent.click(screen.getByRole('button', { name: `Editar ${nome}` }));
const campo = (rotulo) => screen.getByLabelText(rotulo, { exact: false });

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); patchMock.mockReset(); recarregar.mockReset();
  getMock.mockImplementation((url) => (url === '/api/planos'
    ? Promise.resolve({ planos: [{ id: '7', nome: 'Fibra 300', valor_centavos: 9990 }, { id: '8', nome: 'Fibra 500', valor_centavos: 12990 }] })
    : Promise.reject(erroHttp(404))));
});
afterEach(cleanup);

describe('bloco Dados', () => {
  it('Salvar manda so o que mudou, com chave da sessao e a versao lida', async () => {
    patchMock.mockResolvedValue({ ok: true, versao: 5, mudou: [{ campo: 'nome' }], cobranca: null, aplicar_no_sgp: [] });
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(1));
    const [url, corpo] = patchMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/clientes/55');
    expect(corpo).toEqual({ nome: 'Ana Lima', chave: expect.stringMatching(/^ed-/), versao: 4 });
    await waitFor(() => expect(recarregar).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Editar Dados pessoais' })).toBeTruthy();
  });

  it('CPF: sem acesso total fica fixo (com a frase); com acesso total vira campo', () => {
    const { unmount } = render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    expect(screen.getByText(/só para dono ou administrador/)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'CPF' })).toBeNull();
    unmount();
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal />}</Casca>);
    editar('Dados pessoais');
    expect(screen.getByRole('textbox', { name: 'CPF' })).toBeTruthy();
  });

  it('nada mudou: nao chama o servidor', () => {
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText(/Nada mudou/)).toBeTruthy();
    expect(patchMock).not.toHaveBeenCalled();
  });

  it('409 versao: mostra quem mudou o que; Salvar de novo usa a MESMA chave e a versao nova', async () => {
    patchMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...CLIENTE, versao: 5, nome: 'Ana S.' } }))
      .mockResolvedValueOnce({ ok: true, versao: 6, mudou: [] });
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const alerta = await screen.findByText(/Alguém mudou este registro/);
    const caixa = alerta.closest('.ed-conflito');
    expect(within(caixa).getByText(/Ana Souza → Ana S\./)).toBeTruthy();
    expect(within(caixa).getByText(/você também mudou: vale o seu/)).toBeTruthy();
    // o que a pessoa digitou continua no campo
    expect(campo('Nome').value).toBe('Ana Lima');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    const [c1, c2] = patchMock.mock.calls.map((x) => x[1]);
    expect(c2.chave).toBe(c1.chave);
    expect(c1.versao).toBe(4);
    expect(c2.versao).toBe(5);
  });

  it('sem resposta (rede): avisa e o retry manda a mesma chave; depois de salvar, a proxima sessao nasce com outra', async () => {
    patchMock.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue({ ok: true, versao: 5, mudou: [] });
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/nada sai em dobro/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Editar Dados pessoais' });
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima Souza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(3));
    const chaves = patchMock.mock.calls.map((x) => x[1].chave);
    expect(chaves[1]).toBe(chaves[0]);
    expect(chaves[2]).not.toBe(chaves[0]);
  });

  it('erro por campo do servidor aparece no campo', async () => {
    patchMock.mockRejectedValue(erroHttp(400, { codigo: 'dados_invalidos', erros: [{ campo: 'nome', mensagem: 'nome: 3 a 120 caracteres' }] }));
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('nome: 3 a 120 caracteres')).toBeTruthy();
    expect(campo('Nome').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('permissao e registro do SGP', () => {
  it('sem cliente.editar: nenhum Editar nos blocos do cliente', () => {
    render(<Casca>{(cad) => (
      <>
        <BlocoDados cad={cad} pode={so('clientes.ver')} acessoTotal={false} />
        <BlocoContatos cad={cad} pode={so('clientes.ver')} />
        <BlocoEndereco cad={cad} pode={so('clientes.ver')} />
      </>
    )}</Casca>);
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getByText('Ana Souza')).toBeTruthy();
  });

  it('cliente do SGP (POP do socio): leitura com a frase, sem Editar', () => {
    render(<Casca cliente={{ ...CLIENTE, registro_editavel: false }}>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal />}</Casca>);
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getByText(/Registro no SGP \(POP do sócio\)/)).toBeTruthy();
  });

  it('contrato do SGP: Contrato, Plano e Servico em leitura', () => {
    render(<Casca contrato={{ ...CONTRATO, autoridade_registro: 'sgp' }}>{(cad) => (
      <>
        <BlocoContrato cad={cad} pode={todas} />
        <BlocoFinanceiro cad={cad} pode={todas} />
        <BlocosServico cad={cad} pode={todas} />
      </>
    )}</Casca>);
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
    expect(screen.getAllByText(/Registro no SGP \(POP do sócio\)/)).toHaveLength(3);
  });

  it('Plano e cobranca so com contrato.financeiro', () => {
    const { unmount } = render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={so('cliente.editar')} />}</Casca>);
    expect(screen.queryByRole('button', { name: 'Editar Plano e cobrança' })).toBeNull();
    unmount();
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={so('contrato.financeiro')} />}</Casca>);
    expect(screen.getByRole('button', { name: 'Editar Plano e cobrança' })).toBeTruthy();
  });

  it('Servico: sem servico.rede_editar so CTO/porta; com ela, login e a nota do "Aplicar no SGP"', async () => {
    const { unmount } = render(<Casca>{(cad) => <BlocosServico cad={cad} pode={so('cliente.editar')} />}</Casca>);
    editar('Serviço e rede');
    expect(screen.queryByLabelText(/Login PPPoE/)).toBeNull();
    fireEvent.change(campo('Porta da CTO'), { target: { value: '9' } });
    patchMock.mockResolvedValue({ ok: true, versao: 3, mudou: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][0]).toBe('/api/cadastro/servicos/s1');
    expect(patchMock.mock.calls[0][1]).toMatchObject({ cto_porta: 9, versao: 2 });
    expect(patchMock.mock.calls[0][1].login).toBeUndefined();
    unmount();
    patchMock.mockReset();
    render(<Casca>{(cad) => <BlocosServico cad={cad} pode={so('servico.rede_editar')} />}</Casca>);
    editar('Serviço e rede');
    expect(campo('Login PPPoE')).toBeTruthy();
    expect(screen.getAllByText(/vira tarefa em “Aplicar no SGP”/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/Porta da CTO/)).toBeNull();
  });
});

describe('bloco Contatos — telefones que saem da cobranca', () => {
  it('409 confirmar_remocao_telefones: folha com os numeros; confirmar reenvia com remover_telefones e a mesma chave', async () => {
    patchMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'confirmar_remocao_telefones', telefones: ['81988881111'] }))
      .mockResolvedValueOnce({
        ok: true, versao: 5, mudou: [{ campo: 'contatos_lista' }],
        cobranca: { atualizados: ['c1'], campos: ['telefones'], pulados: [], telefones: { c1: { removidos: ['81988881111'], mantidos: [] } } },
        aplicar_no_sgp: [],
      });
    render(<Casca>{(cad) => <BlocoContatos cad={cad} pode={todas} />}</Casca>);
    editar('Contatos');
    const contato2 = screen.getByRole('group', { name: 'Avisos do contato 2' });
    fireEvent.click(within(contato2).getByRole('checkbox', { name: /Cobrança/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const folha = await screen.findByRole('dialog', { name: 'Tirar telefones da cobrança?' });
    expect(within(folha).getByText('(81) 98888-1111')).toBeTruthy();
    fireEvent.click(within(folha).getByRole('button', { name: 'Tirar da cobrança e salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    const [c1, c2] = patchMock.mock.calls.map((x) => x[1]);
    expect(c1.remover_telefones).toBeUndefined();
    expect(c2.remover_telefones).toEqual(['81988881111']);
    expect(c2.chave).toBe(c1.chave);
    expect(c2.contatos[1]).toEqual({ tipo: 'whatsapp', valor: '81988881111', nome: null, avisos: [] });
    expect(await screen.findByText(/Saíram da lista de cobrança: \(81\) 98888-1111/)).toBeTruthy();
  });

  it('adicionar e tirar contato; telefone curto barra antes de enviar', () => {
    render(<Casca>{(cad) => <BlocoContatos cad={cad} pode={todas} />}</Casca>);
    editar('Contatos');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar contato/ }));
    expect(screen.getByRole('group', { name: 'Avisos do contato 3' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    expect(screen.getByText(/Telefone com DDD/)).toBeTruthy();
    expect(patchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Tirar contato 3/ }));
    expect(screen.queryByRole('group', { name: 'Avisos do contato 3' })).toBeNull();
  });
});

describe('bloco Plano e cobranca — simular primeiro', () => {
  it('troca de ciclo: confirma na previa, mostra o que muda, salva com confirmar_ciclo; oferta do carne vira botao', async () => {
    postMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'confirmar_mudanca_ciclo', ciclo: { de: '2026-12', para: '2027-01' }, status_atual: 'pago', status_novo: 'pendente' }))
      .mockResolvedValueOnce({
        ok: true, simulacao: true, versao: 3, pode_salvar: true,
        mudaria: [{ campo: 'vencimento_dia', antes: 10, depois: 20 }],
        cobranca: { cliente_id: 'c1', campos: ['dia_vencimento', 'status'] }, aplicar_no_sgp: [], avisos: ['ciclo_mudou: ciclo atual 2026-12 -> 2027-01; status pago -> pendente'],
      });
    patchMock.mockResolvedValue({
      ok: true, versao: 4, mudou: [{ campo: 'vencimento_dia', antes: 10, depois: 20 }], cobranca: { cliente_id: 'c1', campos: [] },
      carne: { oferta: 'substituir_carne', motivo: 'troca_vencimento', carnes: [{ carne_id: 'k1', simular: { corpo: { motivo: 'troca_vencimento', cliente_id: 'c1', parcelas: 6, dia_vencimento: 20 } } }] },
      aplicar_no_sgp: [], avisos: ['dia_aguarda_carne: o dia...'],
    });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    editar('Plano e cobrança');
    await waitFor(() => expect(getMock).toHaveBeenCalledWith('/api/planos'));
    fireEvent.click(screen.getByRole('radio', { name: 'Dia 20' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText(/muda o ciclo atual da cobrança de 2026-12 para 2027-01/)).toBeTruthy();
    expect(screen.getByText(/está “pago” no ciclo de agora e no ciclo novo fica “pendente”/)).toBeTruthy();
    expect(postMock.mock.calls[0]).toEqual(['/api/cadastro/contratos/101/financeiro/simular', { vencimento_dia: 20 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Entendi, ver o resto' }));
    expect(await screen.findByText('O que muda')).toBeTruthy();
    expect(postMock.mock.calls[1][1]).toEqual({ vencimento_dia: 20, confirmar_ciclo: true });
    expect(screen.getByText(/dia 10 → dia 20/)).toBeTruthy();
    expect(screen.getByText('Lista de cobrança vai receber: dia de vencimento, status do ciclo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar mudança' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0]).toEqual(['/api/cadastro/contratos/101/financeiro', { vencimento_dia: 20, confirmar_ciclo: true, chave: expect.stringMatching(/^ed-/), versao: 3 }]);
    expect(await screen.findByRole('button', { name: /Substituir carnê/ })).toBeTruthy();
    expect(screen.getByText(/O dia na lista de cobrança continua o antigo/)).toBeTruthy();
  });

  it('409 de ciclo no salvar (mudou entre a previa e o salvar): confirma e reenvia com a mesma chave', async () => {
    postMock.mockResolvedValue({ ok: true, pode_salvar: true, mudaria: [{ campo: 'vencimento_dia', antes: 10, depois: 20 }] });
    patchMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'confirmar_mudanca_ciclo', ciclo: { de: 'a', para: 'b' }, status_atual: 'promessa' }))
      .mockResolvedValueOnce({ ok: true, versao: 4, mudou: [] });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    editar('Plano e cobrança');
    fireEvent.click(screen.getByRole('radio', { name: 'Dia 20' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar mudança' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Trocar o ciclo e salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    const [c1, c2] = patchMock.mock.calls.map((x) => x[1]);
    expect(c1.confirmar_ciclo).toBeUndefined();
    expect(c2.confirmar_ciclo).toBe(true);
    expect(c2.chave).toBe(c1.chave);
  });

  it('nada mudou: a previa nem chama o servidor', () => {
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    editar('Plano e cobrança');
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(screen.getByText(/Nada mudou/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
  });
});

describe('bloco Contrato', () => {
  it('endereco de instalacao: manda o endereco inteiro e mostra a tarefa do SGP', async () => {
    patchMock.mockResolvedValue({
      ok: true, versao: 4, mudou: [{ campo: 'endereco_instalacao' }], cobranca: { cliente_id: 'c1', campos: ['endereco', 'numero'] },
      aplicar_no_sgp: [{ estado: 'aplicar_no_sgp', pendencia_id: 'p1', tipo: 'endereco', mensagem: 'Mude no SGP: No contrato 101 do SGP: endereco de instalacao Rua A, 13.' }],
    });
    render(<Casca>{(cad) => <BlocoContrato cad={cad} pode={todas} />}</Casca>);
    editar('Contrato');
    fireEvent.change(screen.getAllByLabelText('Número')[0], { target: { value: '13' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][0]).toBe('/api/cadastro/contratos/101');
    expect(Object.keys(patchMock.mock.calls[0][1]).sort()).toEqual(['chave', 'endereco_instalacao', 'versao']);
    expect(patchMock.mock.calls[0][1].endereco_instalacao).toMatchObject({ numero: '13', cep: '50000000' });
    expect(await screen.findByText(/Ficou como tarefa em "Aplicar no SGP"/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir Aplicar no SGP' }).getAttribute('href')).toBe('/painel/cadastro?aba=aplicar');
  });
});

describe('revisao do PR #47 — 409 versao junta, nunca reenvia o que a pessoa nao tocou', () => {
  it('outra pessoa mudou o RG, eu mudei o nome: o RG novo fica e o corpo leva so o nome', async () => {
    const cli = { ...CLIENTE, rg: '123' };
    patchMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...cli, versao: 5, rg: '999' } }))
      .mockResolvedValueOnce({ ok: true, versao: 6, mudou: [] });
    render(<Casca cliente={cli}>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const caixa = (await screen.findByText(/Juntei as duas coisas/)).closest('.ed-conflito');
    expect(within(caixa).getByText(/123 → 999/).textContent).toMatch(/mantido/);
    fireEvent.click(screen.getByRole('button', { name: /Avançado/ }));
    expect(document.getElementById('nc-ed-dados-rg').value).toBe('999');
    expect(document.getElementById('nc-ed-dados-nome').value).toBe('Ana Lima');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    expect(patchMock.mock.calls[1][1]).toEqual({ nome: 'Ana Lima', chave: patchMock.mock.calls[0][1].chave, versao: 5 });
  });

  it('contatos: no 409 recomeca da lista nova (nao sobrescreve) e pede para refazer', async () => {
    const nova = [...CLIENTE.contatos_lista, { tipo: 'fixo', valor: '8133334444', nome: 'loja', avisos: ['os'] }];
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...CLIENTE, versao: 5, contatos_lista: nova } }));
    render(<Casca>{(cad) => <BlocoContatos cad={cad} pode={todas} />}</Casca>);
    editar('Contatos');
    fireEvent.click(screen.getByRole('button', { name: /Tirar contato 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/recomecei com a lista nova/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Avisos do contato 3' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Avisos do contato 2' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Desistir da edição' })).toBeNull();
    expect(patchMock).toHaveBeenCalledTimes(1);
  });

  it('endereco: outra pessoa mudou a referencia, eu mudei o numero — vale o MEU endereco inteiro (nunca misturado) e a tela diz', async () => {
    patchMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...CLIENTE, versao: 5, endereco: { ...CLIENTE.endereco, referencia: 'perto da praça' } } }))
      .mockResolvedValueOnce({ ok: true, versao: 6, mudou: [] });
    render(<Casca>{(cad) => <BlocoEndereco cad={cad} pode={todas} />}</Casca>);
    editar('Endereço do cliente');
    fireEvent.change(campo('Número'), { target: { value: '13' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const caixa = (await screen.findByText(/Juntei as duas coisas/)).closest('.ed-conflito');
    expect(within(caixa).getByText(/Ponto de referência/).closest('li').textContent).toMatch(/perto da praça · você também mudou: vale o seu/);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    expect(patchMock.mock.calls[1][1].endereco).toMatchObject({ numero: '13', referencia: null });
    expect(patchMock.mock.calls[1][1].versao).toBe(5);
  });

  it('outro bloco salvou (versao subiu, campos deste iguais): base e formulario acompanham, sem conflito', async () => {
    patchMock.mockResolvedValue({ ok: true, versao: 6, mudou: [] });
    render(<Casca>{(cad) => <BlocoEndereco cad={cad} pode={todas} />}</Casca>);
    editar('Endereço do cliente');
    fireEvent.change(campo('Número'), { target: { value: '13' } });
    act(() => mexerDeFora({ versao: 5, nome: 'Ana S.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1].versao).toBe(5);
    expect(screen.queryByText(/Juntei/)).toBeNull();
  });

  it('outra pessoa mudou um subcampo do endereco: nao rebaseia calado (o 409 mostra)', async () => {
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...CLIENTE, versao: 5 } }));
    render(<Casca>{(cad) => <BlocoEndereco cad={cad} pode={todas} />}</Casca>);
    editar('Endereço do cliente');
    fireEvent.change(campo('Número'), { target: { value: '13' } });
    act(() => mexerDeFora({ versao: 5, endereco: { ...CLIENTE.endereco, condominio: 'Sol' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1].versao).toBe(4);
  });
});

describe('revisao do PR #47 — ciclo e validacao', () => {
  it('pergunta de ciclo do salvar some ao voltar para mudar (nao fica pendurada)', async () => {
    postMock.mockResolvedValue({ ok: true, pode_salvar: true, mudaria: [{ campo: 'vencimento_dia', antes: 10, depois: 20 }] });
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'confirmar_mudanca_ciclo', ciclo: { de: 'a', para: 'b' }, status_atual: 'pago' }));
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    editar('Plano e cobrança');
    fireEvent.click(screen.getByRole('radio', { name: 'Dia 20' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar mudança' }));
    expect(await screen.findByRole('button', { name: 'Trocar o ciclo e salvar' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar e mudar' }));
    expect(screen.queryByRole('button', { name: 'Trocar o ciclo e salvar' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Dia 30' }));
    expect(screen.queryByText(/muda o ciclo atual/)).toBeNull();
  });

  it('servico com MAC antigo torto: mudar so a CTO salva (nao barra no MAC que ninguem mexeu)', async () => {
    patchMock.mockResolvedValue({ ok: true, versao: 3, mudou: [] });
    const k = { ...CONTRATO, servicos: [{ ...CONTRATO.servicos[0], mac: 'lixo' }] };
    render(<Casca contrato={k}>{(cad) => <BlocosServico cad={cad} pode={todas} />}</Casca>);
    editar('Serviço e rede');
    fireEvent.change(campo('Porta da CTO'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1]).toMatchObject({ cto_porta: 9 });
    expect(patchMock.mock.calls[0][1].mac).toBeUndefined();
  });
});

describe('revisao 2 do PR #47', () => {
  const comCob = { ...CONTRATO, endereco_cobranca: { ...CLIENTE.endereco, logradouro: 'Rua da Cobrança' } };

  it('cobranca, caso A: o outro desligou enquanto eu editava o endereco dela — volta ligado com o meu, com aviso', async () => {
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...comCob, versao: 4, endereco_cobranca: null } }))
      .mockResolvedValueOnce({ ok: true, versao: 5, mudou: [] });
    render(<Casca contrato={comCob}>{(cad) => <BlocoContrato cad={cad} pode={todas} />}</Casca>);
    editar('Contrato');
    fireEvent.change(screen.getAllByLabelText('Número')[1], { target: { value: '77' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/tirou o endereço de cobrança, mas você estava editando/)).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Cobrança em outro endereço' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    expect(patchMock.mock.calls[1][1].endereco_cobranca).toMatchObject({ logradouro: 'Rua da Cobrança', numero: '77' });
    expect(patchMock.mock.calls[1][1].versao).toBe(4);
  });

  it('cobranca, caso B: eu desliguei enquanto o outro mudava — as mudancas dele aparecem como "será removido"', async () => {
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...comCob, versao: 4, endereco_cobranca: { ...comCob.endereco_cobranca, numero: '90' } } }));
    render(<Casca contrato={comCob}>{(cad) => <BlocoContrato cad={cad} pode={todas} />}</Casca>);
    editar('Contrato');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cobrança em outro endereço' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const caixa = (await screen.findByText(/ao salvar, ele será removido/)).closest('.ed-conflito');
    expect(within(caixa).getByText(/Cobrança · Número/).closest('li').textContent).toMatch(/12 → 90 · será removido/);
  });

  it('fidelidade: o outro mudou a multa, eu mudei os meses — multa nova fica e o corpo leva a fidelidade juntada', async () => {
    const k = { ...CONTRATO, fidelidade: { inicio: null, fim: null, meses: 12, multa: 100 } };
    patchMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', atual: { ...k, versao: 4, fidelidade: { ...k.fidelidade, multa: 150 } } }))
      .mockResolvedValueOnce({ ok: true, versao: 5, mudou: [] });
    render(<Casca contrato={k}>{(cad) => <BlocoContrato cad={cad} pode={todas} />}</Casca>);
    editar('Contrato');
    fireEvent.click(screen.getByRole('button', { name: /Avançado · 10 campos/ }));
    fireEvent.change(campo('Meses'), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const caixa = (await screen.findByText(/Juntei as duas coisas/)).closest('.ed-conflito');
    expect(within(caixa).getByText(/Fidelidade · multa/).closest('li').textContent).toMatch(/100 → 150 · mantido/);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(2));
    expect(patchMock.mock.calls[1][1].fidelidade).toEqual({ inicio: null, fim: null, meses: 24, multa: 150 });
  });

  it('enviando: campos travados; o 409 junta com o formulario de agora', async () => {
    let rejeitar;
    patchMock.mockImplementationOnce(() => new Promise((_, r) => { rejeitar = r; }));
    render(<Casca>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.change(campo('Nome'), { target: { value: 'Ana Lima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(document.getElementById('nc-ed-dados-nome').matches(':disabled')).toBe(true));
    await act(async () => { rejeitar(erroHttp(409, { codigo: 'versao', atual: { ...CLIENTE, versao: 5 } })); });
    expect(document.getElementById('nc-ed-dados-nome').matches(':disabled')).toBe(false);
    expect(document.getElementById('nc-ed-dados-nome').value).toBe('Ana Lima');
  });

  it('valida so o que mudou: nome antigo curto nao barra trocar o RG', async () => {
    patchMock.mockResolvedValue({ ok: true, versao: 5, mudou: [] });
    render(<Casca cliente={{ ...CLIENTE, nome: 'Al' }}>{(cad) => <BlocoDados cad={cad} pode={todas} acessoTotal={false} />}</Casca>);
    editar('Dados pessoais');
    fireEvent.click(screen.getByRole('button', { name: /Avançado/ }));
    fireEvent.change(document.getElementById('nc-ed-dados-rg'), { target: { value: '555' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1]).toMatchObject({ rg: '555' });
  });
});
