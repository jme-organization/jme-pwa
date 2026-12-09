import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a) },
}));

let permissoes = null; // null = pode tudo
vi.mock('../../contexts/AuthContext', () => ({
  usePode: () => (p) => (permissoes === null ? true : permissoes.includes(p)),
}));

const tentarEstado = vi.fn();
let estadoCadastro = { estado: 'ligado', dados: null, tentar: tentarEstado };
vi.mock('../../hooks/useCadastroEstado', () => ({
  useCadastroEstado: () => estadoCadastro,
}));

import { ContratoCadastro } from './ContratoCadastro';

const ESTADO = {
  ok: true, ligado: true, ponte_sgp_status: false, ponte_status: ['suspenso', 'ativo', 'cancelado'],
  transicoes: { ativo: ['reduzido', 'suspenso', 'inativo', 'cancelado'], suspenso: ['ativo', 'inativo', 'cancelado'], cancelado: [] },
};

const CONTRATO = {
  id: '101', cliente_id: '55', status: 'ativo', status_desde: '2026-12-01T13:00:00Z', motivo_status: null,
  autoridade_registro: 'nosso', autoridade_rede: 'sgp', versao: 3, plano_nome: 'Fibra 300', vencimento_dia: 10,
  transicoes_possiveis: ['reduzido', 'suspenso', 'inativo', 'cancelado'],
};
const HIST = [{ id: 'h1', de: 'suspenso', para: 'ativo', motivo: 'Pagamento confirmado', modo: 'manual', usuario_nome: 'Dono', quando: '2026-12-01T13:00:00Z' }];
const MOTIVOS = [
  { id: 'inadimplencia', descricao: 'Inadimplência', para: ['suspenso', 'cancelado'] },
  { id: 'obito', descricao: 'Óbito do titular', para: ['cancelado'] },
  { id: 'pagamento_confirmado', descricao: 'Pagamento confirmado', para: ['ativo'] },
];

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

let contratoAtual;
function servir({ contrato = CONTRATO, erroContrato = null, historico = HIST } = {}) {
  contratoAtual = contrato;
  getMock.mockImplementation((url) => {
    if (url === '/api/cadastro/contratos/101') return erroContrato ? Promise.reject(erroContrato) : Promise.resolve({ ok: true, contrato: contratoAtual });
    if (url.startsWith('/api/cadastro/contratos/101/status')) return Promise.resolve({ ok: true, historico });
    if (url === '/api/cadastro/motivos') return Promise.resolve({ ok: true, motivos: MOTIVOS });
    return Promise.reject(erroHttp(404));
  });
}

const desenhar = () => render(<MemoryRouter><ContratoCadastro contratoId="101" /></MemoryRouter>);
const leiturasDoContrato = () => getMock.mock.calls.filter(([u]) => u === '/api/cadastro/contratos/101').length;

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
  permissoes = null;
  tentarEstado.mockReset();
  estadoCadastro = { estado: 'ligado', dados: ESTADO, tentar: tentarEstado };
});
afterEach(cleanup);

describe('ContratoCadastro — some com o backend que nao tem', () => {
  it('503 (cadastro desligado): o bloco nao aparece', async () => {
    servir({ erroContrato: erroHttp(503, { codigo: 'cadastro_desligado' }) });
    const { container } = desenhar();
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector('.cad-bloco')).toBeNull());
    expect(screen.queryByText(/Não consegui ler/)).toBeNull();
  });
  it('404 (backend antigo): o bloco nao aparece', async () => {
    servir({ erroContrato: erroHttp(404) });
    const { container } = desenhar();
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector('.cad-bloco')).toBeNull());
  });
  it('erro de verdade (500): aviso com "Tentar de novo"', async () => {
    servir({ erroContrato: erroHttp(500, { erro: 'Firestore fora' }) });
    desenhar();
    expect(await screen.findByText('Firestore fora')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });
  it('resposta sem contrato (campo faltando) nao quebra: some', async () => {
    getMock.mockResolvedValue({ ok: true });
    const { container } = desenhar();
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector('.cad-bloco')).toBeNull());
  });
});

describe('ContratoCadastro — registro e historico', () => {
  it('mostra status com cor, de quem e o registro, a nota da rede e o historico', async () => {
    servir();
    const { container } = desenhar();
    expect(await screen.findByText('registro nosso')).toBeTruthy();
    const badge = container.querySelector('.cad-status .badge-st-ativo');
    expect(badge.textContent).toBe('Ativo');
    expect(screen.getByText(/a mudança vira tarefa em "Aplicar no SGP"/)).toBeTruthy();
    expect(await screen.findByText('Pagamento confirmado')).toBeTruthy();
    expect(screen.getByText('pelo painel')).toBeTruthy();
    expect(container.querySelector('.cad-hist-item.cli-st--ativo')).toBeTruthy();
  });
  it('registro no SGP com a ponte desligada: sem botao de status, frase manda mudar no SGP', async () => {
    servir({ contrato: { ...CONTRATO, autoridade_registro: 'sgp' } });
    desenhar();
    expect(await screen.findByText('registro no SGP')).toBeTruthy();
    expect(screen.getByText(/mude o status lá/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Suspender/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancelar contrato/ })).toBeNull();
  });
  it('sem contrato.cancelar: Suspender aparece, Cancelar nao', async () => {
    permissoes = ['cliente.status'];
    servir();
    desenhar();
    expect(await screen.findByRole('button', { name: /Suspender/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cancelar contrato/ })).toBeNull();
  });
});

async function escolherMotivo(texto) {
  const select = await screen.findByLabelText('Motivo (obrigatório)');
  await waitFor(() => expect(select.disabled).toBe(false));
  const opcao = within(select).getByText(texto);
  fireEvent.change(select, { target: { value: opcao.value } });
}

describe('ContratoCadastro — Suspender / Reativar', () => {
  it('suspende com motivo e versao, e mostra o que a resposta disse (cobranca.aviso, falhou_abrir_item)', async () => {
    servir();
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Suspender/ }));
    const folha = await screen.findByRole('dialog', { name: 'Suspender contrato' });
    const confirmar = within(folha).getByRole('button', { name: 'Suspender' });
    expect(confirmar.disabled).toBe(true); // sem motivo nao sai
    // a lista so oferece motivo que serve para "suspenso"
    expect(within(folha).queryByText('Pagamento confirmado')).toBeNull();
    await escolherMotivo('Inadimplência');
    postMock.mockResolvedValueOnce({
      ok: true, contrato_id: '101', de: 'ativo', para: 'suspenso', versao: 4,
      cobranca: { cliente_id: 'c1', antes: 'pendente', depois: 'pendente', mudou: false, aviso: 'A cobranca foi bloqueada/cancelada fora deste contrato: nao foi desbloqueada. Confira na lista.' },
      rede: { estado: 'falhou_abrir_item', erro: 'quota', mensagem: 'Mude no SGP a mao: contrato 101 para suspenso' },
    });
    fireEvent.click(confirmar);
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    const [url, corpo] = postMock.mock.calls[0];
    expect(url).toBe('/api/cadastro/contratos/101/status');
    expect(corpo).toEqual({ para: 'suspenso', motivo_id: 'inadimplencia', versao: 3 });
    expect(await screen.findByText(/fora deste contrato/)).toBeTruthy();
    expect(screen.getByText(/não consegui abrir a tarefa em "Aplicar no SGP"/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(leiturasDoContrato()).toBe(2)); // releu depois de escrever
  });

  it('409 de versao: fecha a folha, rele o contrato e diz o que aconteceu', async () => {
    servir();
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Suspender/ }));
    await escolherMotivo('Inadimplência');
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'versao', erro: 'Alguem mudou este contrato agora.', atual: { versao: 4, status: 'suspenso' } }));
    contratoAtual = { ...CONTRATO, status: 'suspenso', versao: 4, transicoes_possiveis: ['ativo', 'inativo', 'cancelado'] };
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Suspender' }));
    expect(await screen.findByText(/Alguém mudou este contrato agora\. Recarreguei/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(leiturasDoContrato()).toBe(2));
    // com o contrato relido, o botao certo e Reativar
    expect(await screen.findByRole('button', { name: /Reativar/ })).toBeTruthy();
  });

  it('erro que nao pede releitura fica na folha', async () => {
    servir();
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Suspender/ }));
    await escolherMotivo('Inadimplência');
    postMock.mockRejectedValueOnce(erroHttp(400, { codigo: 'motivo_invalido' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Suspender' }));
    expect(await within(screen.getByRole('dialog')).findByText(/Escolha um motivo que sirva/)).toBeTruthy();
  });

  it('403 de permissao: a folha sai da frente (o dialogo de pedir permissao e de outro componente)', async () => {
    servir();
    desenhar();
    fireEvent.click(await screen.findByRole('button', { name: /Suspender/ }));
    await escolherMotivo('Inadimplência');
    postMock.mockRejectedValueOnce(erroHttp(403, { codigo: 'precisa_permissao', permissao: 'cliente.status' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Suspender' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

const SIMULACAO = {
  ok: true, contrato_id: '101', status_atual: 'ativo', versao: 3, confirmacao: '101',
  autoridade_registro: 'nosso', autoridade_rede: 'sgp',
  cobranca: { cliente_id: 'c1', ficara: 'cancelado', em_revisao: false },
  efi: {
    cliente_id: 'c1', aviso: 'Prévia com os dados guardados.', total_a_cancelar: 2,
    carnes: [{ carne_id: 'k1', cancelar: [{ parcela: 5, competencia: '2027-01', valor_centavos: 9990 }, { parcela: 6, competencia: '2027-02', valor_centavos: 9990 }], manter_vencidas: [{ parcela: 4, competencia: '2026-12', valor_centavos: 9990 }] }],
  },
  onus: [{ onuId: '77', serial: 'ZTEG0A1B2C3D', login: 'ana' }],
  opcoes: { remover_onu: true, abrir_recolhimento: true, cancelar_parcelas_efi: true },
  rede: 'Vai para "Aplicar no SGP": cancele no SGP.',
};

describe('ContratoCadastro — Cancelar (previa -> numero digitado)', () => {
  it('previa mostra os efeitos; so confirma com motivo e o numero certo; manda as opcoes marcadas', async () => {
    servir();
    desenhar();
    postMock.mockResolvedValueOnce(SIMULACAO);
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar contrato/ }));
    const folha = await screen.findByRole('dialog', { name: 'Cancelar contrato' });
    expect(postMock).toHaveBeenCalledWith('/api/cadastro/contratos/101/cancelar/simular', {}, expect.any(Number));
    expect(await within(folha).findByText(/Futuras que podem ser canceladas \(2\)/)).toBeTruthy();
    expect(within(folha).getByText(/Ficam 1 vencida/)).toBeTruthy();
    expect(within(folha).getByText(/ZTEG0A1B2C3D/)).toBeTruthy();
    expect(within(folha).getByText(/Aplicar no SGP": cancele no SGP/)).toBeTruthy();

    const botao = within(folha).getByRole('button', { name: 'Cancelar contrato' });
    expect(botao.disabled).toBe(true);
    await escolherMotivo('Óbito do titular');
    const campo = within(folha).getByLabelText(/Digite o número do contrato/);
    fireEvent.change(campo, { target: { value: '10' } });
    expect(botao.disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '101' } });
    expect(botao.disabled).toBe(false);

    // opcoes desmarcadas por padrao (decisao 2: oferecidas, nunca automaticas)
    const efi = within(folha).getByLabelText(/Cancelar as 2 parcela/);
    const onu = within(folha).getByLabelText(/Remover a ONU da OLT/);
    expect(efi.checked).toBe(false);
    expect(onu.checked).toBe(false);
    fireEvent.click(efi);
    fireEvent.click(onu);

    postMock.mockResolvedValueOnce({
      ok: true, contrato_id: '101', de: 'ativo', para: 'cancelado', versao: 4,
      cobranca: { cliente_id: 'c1', antes: 'pendente', depois: 'cancelado', mudou: true, aviso: null },
      rede: { estado: 'aplicar_no_sgp', pendencia_id: '101-status', mensagem: 'Mude no SGP: contrato 101 para cancelado (ponte desligada)' },
      efi: { carnes: [{ carne_id: 'k1', cancelados: [5, 6], falhas: [] }] },
      onu: { pedido: true, executar: [{ rota: 'POST /api/fttx/operacao', corpo: { onuId: '77', phyAddr: 'ZTEG0A1B2C3D', comando: 'desautorizar' } }], sem_onu_na_copia: false },
      recolhimento: null,
      pendentes: { efi: false, onu: true, recolhimento: false },
    });
    fireEvent.click(botao);
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    const [url, corpo] = postMock.mock.calls[1];
    expect(url).toBe('/api/cadastro/contratos/101/cancelar');
    expect(corpo).toEqual({
      confirmacao: '101', motivo_id: 'obito', versao: 3,
      cancelar_parcelas_efi: true, remover_onu: true, abrir_recolhimento: false,
    });

    expect(await screen.findByText('Lista de cobrança: pendente → cancelado.')).toBeTruthy();
    expect(screen.getByText(/Mude no SGP: contrato 101 para cancelado/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir Aplicar no SGP' }).getAttribute('href')).toBe('/painel/cadastro?aba=aplicar');
    expect(screen.getByText(/Efí: 2 parcela/)).toBeTruthy();
    expect(screen.getByText(/Ainda falta: remover a ONU da OLT/)).toBeTruthy();
    // a ONU sai pela folha de ONU que ja existe (motivo + 4 ultimos do serial)
    fireEvent.click(screen.getByRole('button', { name: /Desautorizar ONU ZTEG0A1B2C3D/ }));
    const folhaOnu = await screen.findByRole('dialog', { name: 'Desautorizar ONU' });
    expect(within(folhaOnu).getByDisplayValue('Cancelamento do contrato 101')).toBeTruthy();
  });

  it('ligacao com a cobranca em revisao (409) fica na folha para desmarcar as parcelas', async () => {
    servir();
    desenhar();
    postMock.mockResolvedValueOnce(SIMULACAO);
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar contrato/ }));
    const folha = await screen.findByRole('dialog', { name: 'Cancelar contrato' });
    await within(folha).findByText(/Futuras que podem ser canceladas/);
    await escolherMotivo('Óbito do titular');
    fireEvent.change(within(folha).getByLabelText(/Digite o número do contrato/), { target: { value: '101' } });
    postMock.mockRejectedValueOnce(erroHttp(409, { codigo: 'ligacao_cobranca_em_revisao' }));
    fireEvent.click(within(folha).getByRole('button', { name: 'Cancelar contrato' }));
    expect(await within(folha).findByText(/Desmarque as parcelas/)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Cancelar contrato' })).toBeTruthy();
  });

  it('previa que falha mostra o erro e tenta de novo', async () => {
    servir();
    desenhar();
    postMock.mockRejectedValueOnce(erroHttp(500, { erro: 'Efi fora' }));
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar contrato/ }));
    expect(await screen.findByText('Efi fora')).toBeTruthy();
    postMock.mockResolvedValueOnce({ ...SIMULACAO, efi: null, onus: [], opcoes: { remover_onu: false, abrir_recolhimento: true, cancelar_parcelas_efi: false } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Sem carnê Efí ligado a este contrato no painel.')).toBeTruthy();
    expect(screen.queryByLabelText(/Remover a ONU/)).toBeNull();
  });
});

describe('ContratoCadastro — efeitos pendentes do cancelamento', () => {
  it('cancelado com pendencia: aviso + "Concluir efeitos pendentes" roda so a confirmacao', async () => {
    servir({ contrato: { ...CONTRATO, status: 'cancelado', transicoes_possiveis: [], efeitos_cancelamento: { efi_pendente: true, onu_pendente: false, recolhimento_pendente: false } } });
    desenhar();
    expect(await screen.findByText(/Cancelado, mas ainda falta: cancelar as parcelas futuras na Efí/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Suspender|Reativar/ })).toBeNull();
    postMock.mockResolvedValueOnce({ ok: true, ja_cancelado: true, contrato_id: '101', confirmacao: '101', pendentes: { efi: true, onu: false, recolhimento: false } });
    fireEvent.click(screen.getByRole('button', { name: /Concluir efeitos pendentes/ }));
    const folha = await screen.findByRole('dialog', { name: 'Concluir efeitos pendentes' });
    expect(await within(folha).findByText(/Falta: cancelar as parcelas futuras na Efí/)).toBeTruthy();
    expect(within(folha).queryByLabelText('Motivo (obrigatório)')).toBeNull();
    fireEvent.change(within(folha).getByLabelText(/Digite o número do contrato/), { target: { value: '101' } });
    postMock.mockResolvedValueOnce({ ok: true, ja_cancelado: true, efi: { carnes: [{ cancelados: [1] }] }, pendentes: { efi: false, onu: false, recolhimento: false } });
    fireEvent.click(within(folha).getByRole('button', { name: 'Concluir efeitos pendentes' }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
    expect(postMock.mock.calls[1][1]).toEqual({ confirmacao: '101' });
    expect(await screen.findByText(/Efí: 1 parcela/)).toBeTruthy();
  });
});

describe('revisao do PR #44', () => {
  it('releitura do contrato que falha: o historico antigo fica, sem spinner eterno', async () => {
    servir();
    const { container } = desenhar();
    expect(await screen.findByText('Pagamento confirmado')).toBeTruthy();
    getMock.mockImplementation((url) => (url === '/api/cadastro/contratos/101'
      ? Promise.reject(erroHttp(500, { erro: 'Firestore fora' }))
      : Promise.resolve({ ok: true, historico: HIST })));
    fireEvent.click(screen.getByRole('button', { name: /Atualizar/ }));
    expect(await screen.findByText('Firestore fora')).toBeTruthy();
    expect(screen.getByText('Pagamento confirmado')).toBeTruthy();
    expect(container.querySelector('.cad-bloco .spinner')).toBeNull();
  });

  it('sem historico e o contrato falha na releitura: aviso no lugar do spinner', async () => {
    servir();
    getMock.mockImplementation((url) => {
      if (url === '/api/cadastro/contratos/101') return Promise.resolve({ ok: true, contrato: CONTRATO });
      if (url.startsWith('/api/cadastro/contratos/101/status')) return Promise.reject(erroHttp(500, { erro: 'hist fora' }));
      return Promise.reject(erroHttp(404));
    });
    const { container } = desenhar();
    expect(await screen.findByText('hist fora')).toBeTruthy();
    getMock.mockImplementation(() => Promise.reject(erroHttp(500, { erro: 'tudo fora' })));
    fireEvent.click(screen.getByRole('button', { name: /Atualizar/ }));
    expect((await screen.findAllByText('tudo fora')).length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('.cad-bloco .spinner')).toBeNull();
  });

  it('/estado carregando: nenhum botao, so a frase de espera', async () => {
    estadoCadastro = { estado: 'carregando', dados: null, tentar: tentarEstado };
    servir();
    desenhar();
    expect(await screen.findByText(/Conferindo o que dá para fazer/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Suspender|Cancelar contrato/ })).toBeNull();
  });

  it('/estado com erro: nenhum botao nem nota de acao, e "Tentar de novo"', async () => {
    estadoCadastro = { estado: 'erro', dados: null, tentar: tentarEstado };
    servir({ contrato: { ...CONTRATO, autoridade_registro: 'sgp' } });
    desenhar();
    expect(await screen.findByText(/Não consegui conferir as regras do cadastro/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Suspender|Cancelar contrato/ })).toBeNull();
    expect(screen.queryByText(/mude o status lá/)).toBeNull();
    const bloco = screen.getByText(/Não consegui conferir/).closest('.aviso');
    fireEvent.click(within(bloco).getByRole('button', { name: 'Tentar de novo' }));
    expect(tentarEstado).toHaveBeenCalled();
  });

  const RESP_ONU = {
    ok: true, de: 'ativo', para: 'suspenso', versao: 4, cobranca: null, rede: null,
    onu: { executar: [{ corpo: { onuId: '77', phyAddr: 'ZTEG0A1B2C3D', comando: 'desautorizar' } }] },
  };

  async function suspender(resposta) {
    fireEvent.click(await screen.findByRole('button', { name: /Suspender/ }));
    await escolherMotivo('Inadimplência');
    postMock.mockResolvedValueOnce(resposta);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Suspender' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Suspender contrato' })).toBeNull());
  }

  it('cada escrita e um resultado novo: a ONU ja enviada no anterior volta a aparecer no proximo', async () => {
    servir();
    desenhar();
    await suspender(RESP_ONU);
    fireEvent.click(await screen.findByRole('button', { name: /Desautorizar ONU ZTEG0A1B2C3D/ }));
    const folhaOnu = await screen.findByRole('dialog', { name: 'Desautorizar ONU' });
    fireEvent.change(within(folhaOnu).getByLabelText(/4 últimos do serial/), { target: { value: '2C3D' } });
    postMock.mockResolvedValueOnce({ ok: true, job: null });
    fireEvent.click(within(folhaOnu).getByRole('button', { name: 'Desautorizar ONU' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Desautorizar ONU ZTEG0A1B2C3D/ })).toBeNull());
    await suspender(RESP_ONU);
    expect(await screen.findByRole('button', { name: /Desautorizar ONU ZTEG0A1B2C3D/ })).toBeTruthy();
  });

  it('sem rede.desautorizar_onu: a previa nao oferece remover a ONU e o resultado vira "Pedir para desautorizar"', async () => {
    permissoes = ['cliente.status', 'contrato.cancelar'];
    servir();
    desenhar();
    postMock.mockResolvedValueOnce(SIMULACAO);
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar contrato/ }));
    const folha = await screen.findByRole('dialog', { name: 'Cancelar contrato' });
    expect(await within(folha).findByText(/pede a permissão “Desautorizar ONU”/)).toBeTruthy();
    expect(within(folha).queryByLabelText(/Remover a ONU da OLT/)).toBeNull();
    fireEvent.click(within(folha).getByRole('button', { name: 'Voltar' }));
    await suspender(RESP_ONU);
    const botao = await screen.findByRole('button', { name: /Pedir para desautorizar ONU ZTEG0A1B2C3D/ });
    fireEvent.click(botao);
    const folhaOnu = await screen.findByRole('dialog', { name: 'Desautorizar ONU' });
    expect(within(folhaOnu).getByText(/abre o pedido para o dono/)).toBeTruthy();
  });

  it('ONU sem serial no resultado: linha ambar com link para ONUs', async () => {
    servir();
    desenhar();
    await suspender({ ...RESP_ONU, onu: { executar: [], onu_sem_serial: [{ login: 'ana' }] } });
    expect(await screen.findByText(/não tem serial na cópia do SGP/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir ONUs' }).getAttribute('href')).toBe('/painel/rede?aba=olt');
  });
});
