// Fatia A4: o dinheiro do contrato no bloco "Plano e cobranca".
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getMock = vi.fn();
const postMock = vi.fn();
const patchMock = vi.fn();
vi.mock('../../api/client', () => ({
  api: { get: (...a) => getMock(...a), post: (...a) => postMock(...a), patch: (...a) => patchMock(...a) },
  getToken: () => 'tk',
}));

import { BlocoFinanceiro } from './BlocoFinanceiro';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const esp = (s) => String(s).replace(/\s/g, ' ');

const CONTRATO = {
  id: '101', cliente_id: '55', versao: 3, status: 'ativo', autoridade_registro: 'nosso', pop_id: '1',
  plano_id: '7', plano_nome: 'Fibra 300', valor_centavos: 9990, vencimento_dia: 10, forma_cobranca: 'boleto_pix',
  ajustes: [{ id: 'aj1', tipo: 'desconto', valor_centavos: 1000, inicio: '2026-12', fim: null, motivo: 'fidelidade' }],
  valores: { competencia: '2026-12', efetivo_centavos: 8990 },
};

const recarregar = vi.fn();
const todas = () => true;
const semDinheiro = (p) => p !== 'financeiro.ver';

function Casca({ contrato = CONTRATO, children }) {
  const [k, setK] = useState(contrato);
  const cad = { estado: 'ok', cliente: { id: '55', nome: 'Ana' }, contrato: k, erro: '', recarregar, atualizarContrato: (a) => setK((x) => ({ ...x, ...a })) };
  return <MemoryRouter>{children(cad)}</MemoryRouter>;
}

const abrir = () => fireEvent.click(screen.getByRole('button', { name: 'Editar Plano e cobrança' }));
const campo = (rotulo) => screen.getByLabelText(rotulo, { exact: false });

beforeEach(() => {
  getMock.mockReset(); postMock.mockReset(); patchMock.mockReset(); recarregar.mockReset();
  getMock.mockImplementation((url) => (url === '/api/planos'
    ? Promise.resolve({ planos: [{ id: '7', nome: 'Fibra 300', valor_centavos: 9990 }] })
    : Promise.reject(erroHttp(404))));
});
afterEach(cleanup);

describe('bloco Plano e cobranca — dinheiro do contrato (A4)', () => {
  it('leitura mostra o valor do mes em verde, os ajustes e a isencao', () => {
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    const valor = screen.getByText((t, el) => el?.tagName === 'DD' && esp(t) === 'R$ 89,90');
    expect(valor.className).toMatch(/din/);
    expect(screen.getByText('Valor do mês (12/2026)')).toBeTruthy();
    expect(screen.getByText((t) => esp(t) === 'Desconto R$ 10,00 · fixo desde 12/2026')).toBeTruthy();
  });

  it('valor diferenciado pede motivo antes de simular (nem chama o servidor)', () => {
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.change(campo('Valor diferenciado'), { target: { value: '79,90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(screen.getByText(/Diga o motivo/)).toBeTruthy();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('diferenciado + motivo: simula, mostra o valor do mes antes → depois e salva com chave e versao', async () => {
    postMock.mockResolvedValue({
      ok: true, simulacao: true, pode_salvar: true,
      mudaria: [{ campo: 'valor_diferenciado_centavos', antes: null, depois: 7990 }],
      valores: { competencia: '2026-12', antes: { efetivo_centavos: 8990 }, depois: { efetivo_centavos: 6990 }, constante: true, proximos: [] },
      cobranca: { cliente_id: 'c1', campos: ['valor_centavos'] }, aplicar_no_sgp: [], avisos: [],
    });
    patchMock.mockResolvedValue({ ok: true, versao: 4, mudou: [], cobranca: { cliente_id: 'c1', campos: ['valor_centavos'] }, aplicar_no_sgp: [] });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.change(campo('Valor diferenciado'), { target: { value: '79,90' } });
    fireEvent.change(campo('Motivo da mudança de valor'), { target: { value: 'acordo com o cliente' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0]).toEqual(['/api/cadastro/contratos/101/financeiro/simular', { valor_diferenciado_centavos: 7990, motivo: 'acordo com o cliente' }]);
    const mes = await screen.findByText(/Valor do mês \(12\/2026\):/);
    expect(esp(mes.textContent)).toBe('Valor do mês (12/2026): R$ 89,90 → R$ 69,90');
    expect(screen.getByText((t) => esp(t) === 'sem diferenciado → R$ 79,90')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar mudança' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1]).toEqual({ valor_diferenciado_centavos: 7990, motivo: 'acordo com o cliente', chave: expect.stringMatching(/^ed-/), versao: 3 });
  });

  it('isencao em mes vencido: pergunta, simula de novo confirmado, mostra a serie e oferece cancelar so as parcelas dos meses isentos', async () => {
    const previa = {
      ok: true, simulacao: true, pode_salvar: true,
      mudaria: [{ campo: 'isencao', antes: null, depois: { percentual: 100, inicio: '2026-11', fim: '2027-01' } }],
      valores: {
        competencia: '2026-12', antes: { efetivo_centavos: 8990 }, depois: { efetivo_centavos: 0 }, constante: false,
        proximos: [{ competencia: '2026-12', efetivo_centavos: 0 }, { competencia: '2027-01', efetivo_centavos: 0 }, { competencia: '2027-02', efetivo_centavos: 8990 }],
      },
      avisos: ['isencao_total_marcada: 2026-11, 2026-12, 2027-01 marcado(s) como isento na lista de cobranca (o bot nao cobra esses meses).'],
    };
    postMock
      .mockRejectedValueOnce(erroHttp(409, { codigo: 'confirmar_isencao_mes_vencido', meses: ['2026-11'] }))
      .mockResolvedValueOnce(previa)
      .mockResolvedValue({ cliente_id: 'c1', carnes: [{ carne_id: 'k1', cancelar: [{ parcela: 2, competencia: '2026-12', valor_centavos: 8990 }], manter_vencidas: [] }], total_a_cancelar: 1 });
    patchMock.mockResolvedValue({
      ok: true, versao: 4, mudou: [], cobranca: { cliente_id: 'c1', campos: ['status'] }, aplicar_no_sgp: [],
      isencao_total: {
        marcadas: ['2026-11', '2026-12', '2027-01'], removidas: [], puladas: [],
        carne: { oferta: 'cancelar_parcelas_isentas', competencias: ['2026-12', '2027-01'], carnes: ['k1'], cancelar: { rota: 'POST /api/efi/cliente/c1/cancelar-parcelas' } },
      },
    });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.click(screen.getByRole('radio', { name: 'Dar isenção' }));
    fireEvent.change(campo('Último mês isento'), { target: { value: '2027-01' } });
    fireEvent.change(campo('Começa em', { selector: 'input' }), { target: { value: '2026-11' } });
    const motivos = screen.getAllByLabelText('Motivo');
    fireEvent.change(motivos[motivos.length - 1], { target: { value: 'enchente na rua' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(await screen.findByText('A isenção cobre mês já vencido: 11/2026.')).toBeTruthy();
    expect(postMock.mock.calls[0][1]).toEqual({ isencao: { percentual: 100, motivo: 'enchente na rua', inicio: '2026-11', fim: '2027-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Incluir os meses vencidos' }));
    expect(await screen.findByText('O valor muda de um mês para outro')).toBeTruthy();
    expect(postMock.mock.calls[1][1]).toMatchObject({ confirmar_retroativo: true });
    const serie = screen.getByRole('table', { name: 'Valor do contrato nos próximos meses' });
    expect(within(serie).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByText('Vão ficar isentos na lista de cobrança (o bot não cobra): 11/2026, 12/2026, 01/2027.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar mudança' }));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    expect(patchMock.mock.calls[0][1]).toMatchObject({ confirmar_retroativo: true, versao: 3 });
    fireEvent.click(await screen.findByRole('button', { name: /Cancelar parcelas dos meses isentos \(12\/2026, 01\/2027\)/ }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(3));
    expect(postMock.mock.calls[2]).toEqual(['/api/efi/cliente/c1/cancelar-parcelas/simular', { competencias: ['2026-12', '2027-01'], motivo: 'isencao' }]);
    expect(await screen.findByText(/Só as parcelas em aberto de 12\/2026, 01\/2027/)).toBeTruthy();
  });

  it('desconto temporario e tirar um ajuste: o corpo leva os dois', async () => {
    postMock.mockResolvedValue({ ok: true, pode_salvar: true, mudaria: [], avisos: [] });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.click(screen.getByRole('button', { name: /Tirar Desconto/ }));
    expect(screen.getByText(/Vai sair: o que já valeu fica no histórico/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Adicionar desconto ou acréscimo/ }));
    fireEvent.change(campo('Valor (R$)'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Temporário' }));
    fireEvent.change(campo('Último mês', { selector: '#nc-ed-aj-0-fim' }), { target: { value: '2027-03' } });
    fireEvent.change(document.getElementById('nc-ed-aj-0-motivo'), { target: { value: 'promoção de verão' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0][1]).toEqual({
      ajustes_remover: ['aj1'],
      ajustes_adicionar: [{ tipo: 'desconto', valor_centavos: 1500, inicio: null, fim: '2027-03', motivo: 'promoção de verão' }],
    });
  });

  it('sem financeiro.ver: nenhum valor na leitura nem no formulario; excecoes continuam', () => {
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={semDinheiro} />}</Casca>);
    expect(screen.queryByText('Valor do mês (12/2026)')).toBeNull();
    expect(screen.queryByText('Valor de tabela')).toBeNull();
    expect(screen.getByText('Exceções')).toBeTruthy();
    abrir();
    expect(screen.queryByLabelText('Valor de tabela (R$)', { exact: false })).toBeNull();
    expect(screen.queryByText('Isenção')).toBeNull();
    fireEvent.click(screen.getByLabelText('Não suspende automaticamente'));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(postMock.mock.calls[0][1]).toEqual({ nao_suspende_auto: true });
  });

  it('revisao do PR #50: enquanto simula os campos travam, e a resposta chega na previa certa', async () => {
    let soltar;
    postMock.mockImplementationOnce(() => new Promise((r) => { soltar = r; }));
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.click(screen.getByLabelText('Não cancela automaticamente'));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    expect(screen.getByRole('button', { name: 'Conferindo…' })).toBeTruthy();
    expect(campo('Valor diferenciado').matches(':disabled')).toBe(true);
    expect(screen.getByLabelText('Não suspende automaticamente').matches(':disabled')).toBe(true);
    expect(screen.getByRole('radio', { name: 'Dar isenção' }).matches(':disabled')).toBe(true);
    soltar({ ok: true, pode_salvar: true, mudaria: [{ campo: 'nao_cancela_auto', antes: false, depois: true }], avisos: [] });
    expect(await screen.findByText(/desmarcado → marcado/)).toBeTruthy();
  });

  it('revisao do PR #50: com a oferta dos meses isentos, nunca "Cancelar parcelas futuras"', async () => {
    postMock.mockResolvedValue({ ok: true, pode_salvar: true, mudaria: [], avisos: [] });
    patchMock.mockResolvedValue({
      ok: true, versao: 4, mudou: [], aplicar_no_sgp: [], cobranca: { cliente_id: 'c1', campos: [] },
      valores: { competencia: '2026-12', antes: { efetivo_centavos: 8990 }, depois: { efetivo_centavos: 0 }, constante: false, proximos: [] },
      carne: { oferta: 'revisar_carne_manual', carnes: ['k1'], simular: [], cancelar_parcelas: { cancelar: { rota: 'POST /api/efi/cliente/c1/cancelar-parcelas' } } },
      isencao_total: { marcadas: ['2026-12'], removidas: [], puladas: [], carne: { oferta: 'cancelar_parcelas_isentas', competencias: ['2026-12'], carnes: ['k1'], cancelar: { rota: 'POST /api/efi/cliente/c1/cancelar-parcelas' } } },
    });
    render(<Casca>{(cad) => <BlocoFinanceiro cad={cad} pode={todas} />}</Casca>);
    abrir();
    fireEvent.click(screen.getByLabelText('Não cancela automaticamente'));
    fireEvent.click(screen.getByRole('button', { name: 'Ver o que muda' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar mudança' }));
    expect(await screen.findByRole('button', { name: /Cancelar parcelas dos meses isentos \(12\/2026\)/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cancelar parcelas futuras/ })).toBeNull();
  });
});
