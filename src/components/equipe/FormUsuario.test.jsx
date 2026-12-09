import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { CATALOGO } from '../../utils/acesso.fixture';

const postMock = vi.fn();
const putMock = vi.fn();
vi.mock('../../api/client', () => ({ api: { post: (...a) => postMock(...a), put: (...a) => putMock(...a) } }));

import { FormUsuario } from './FormUsuario';

const DONO = { id: 'dono', dono: true, acesso_total: true };

function montar(props = {}) {
  const onSalvo = vi.fn();
  render(<FormUsuario usuario={null} catalogo={CATALOGO} eu={DONO} onFechar={() => {}} onSalvo={onSalvo} {...props} />);
  return onSalvo;
}

const digitar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const salvar = (nome) => act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); });

describe('FormUsuario', () => {
  beforeEach(() => { postMock.mockReset(); putMock.mockReset(); });
  afterEach(() => cleanup());

  it('permissao so de acesso total (ia.usar) nao aparece como ajuste avulso', () => {
    const catalogo = { ...CATALOGO, permissoes: [...CATALOGO.permissoes,
      { id: 'ia.usar', grupo: 'leitura', descricao: 'Usar o assistente de IA', filtra_pop: false, so_acesso_total: true, pedivel: false, reservada: null, limites: [] }] };
    montar({ catalogo, usuario: { id: 't', login: 't', nome: 'T', papeis: ['tecnico_campo'], pops: ['*'] } });
    expect(screen.getByText('Ver o painel')).toBeTruthy();
    expect(screen.queryByText('Usar o assistente de IA')).toBeNull();
  });

  it('papel fora do catalogo: avisa e salva so nome e telefone', async () => {
    putMock.mockResolvedValue({});
    montar({ usuario: { id: 'z', login: 'z', nome: 'Zé', papeis: ['papel_antigo'], pops: ['*'] } });
    expect(screen.getByText(/Papel atual não está no catálogo — só nome e telefone serão salvos/)).toBeTruthy();
    await salvar('Salvar');
    expect(putMock).toHaveBeenCalledWith('/api/usuarios/z', { nome: 'Zé', telefone: null });
  });

  it('ACESSO TOTAL: so nome/login/telefone + acesso_total:true; devolve a senha temporaria', async () => {
    postMock.mockResolvedValue({ usuario: { id: 'pedro', login: 'pedro' }, senha_temporaria: 'abcD3fg-H4jk' });
    const onSalvo = montar();
    digitar('Nome', 'Pedro');
    digitar('Login', 'Pedro Silva');
    digitar('Telefone (opcional)', '(82) 99999-0000');
    fireEvent.click(screen.getByRole('radio', { name: /Acesso total/ }));
    // limitado some: sem papel, sem permissoes
    expect(screen.queryByRole('radiogroup', { name: 'Papel' })).toBeNull();
    await salvar('Criar e gerar senha');
    expect(postMock).toHaveBeenCalledWith('/api/usuarios', {
      login: 'pedrosilva', nome: 'Pedro', telefone: '82999990000', acesso_total: true,
    });
    expect(onSalvo).toHaveBeenCalledWith({ usuario: { id: 'pedro', login: 'pedro' }, senha_temporaria: 'abcD3fg-H4jk' });
  });

  it('ACESSO LIMITADO: papel + ajuste fino vira extras/negadas, POP e limite', async () => {
    postMock.mockResolvedValue({ usuario: { id: 'joao' }, senha_temporaria: 'x' });
    montar();
    digitar('Nome', 'João');
    digitar('Login', 'joao');
    expect(screen.getByRole('radio', { name: /Acesso limitado/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Tecnico de campo/ }));

    // tira derrubar sessao (do papel), poe atendimento (fora do papel)
    fireEvent.click(screen.getByRole('checkbox', { name: /Derrubar sessao PPPoE/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Ver conversas/ }));
    expect(screen.getByText('a mais que o papel')).toBeTruthy();
    expect(screen.getByText('a menos que o papel')).toBeTruthy();

    // pedivel aparece marcado; usuarios.gerenciar nao se pede
    const gerenciar = screen.getByRole('checkbox', { name: /Criar e editar usuarios/ }).closest('label');
    expect(within(gerenciar).getByText('não se pede')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Todos os POPs' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'OURO' }));
    digitar('Baixa retroativa: até quantos dias para trás', '3');

    await salvar('Criar e gerar senha');
    expect(postMock).toHaveBeenCalledWith('/api/usuarios', {
      login: 'joao', nome: 'João', telefone: null,
      acesso_total: false, papel: 'tecnico_campo',
      extras: ['atendimento.ver'], negadas: ['rede.derrubar_sessao'],
      pops: ['OURO'], limites: { 'baixar.retroativo_dias': 3 },
    });
  });

  it('valida antes de mandar (login invalido nao chega no backend)', async () => {
    montar();
    digitar('Nome', 'X');
    digitar('Login', 'ab');
    await salvar('Criar e gerar senha');
    expect(screen.getByRole('alert').textContent).toMatch(/Login/);
    expect(postMock).not.toHaveBeenCalled();
  });

  it('quem nao e dono nao escolhe acesso total', () => {
    montar({ eu: { id: 'ana', dono: false, acesso_total: true } });
    expect(screen.getByRole('radio', { name: /Acesso total/ }).disabled).toBe(true);
    expect(screen.getByText('Só o dono cria conta de acesso total.')).toBeTruthy();
  });

  it('editar usa PUT sem login; erro do backend aparece no formulario', async () => {
    putMock.mockRejectedValue(new Error('Voce nao pode conceder o que nao tem: baixar'));
    const u = { id: 'ana', login: 'ana', nome: 'Ana', papeis: ['socio_pop'], extras: [], negadas: [], pops: ['*'], limites: {}, pop_relatorio: 'JME' };
    montar({ usuario: u });
    expect(screen.getByLabelText('Login').disabled).toBe(true);
    await salvar('Salvar');
    expect(putMock).toHaveBeenCalledWith('/api/usuarios/ana', expect.objectContaining({ papel: 'socio_pop', pops: ['*'], pop_relatorio: 'JME' }));
    expect(putMock.mock.calls[0][1].login).toBeUndefined();
    expect(screen.getByRole('alert').textContent).toMatch(/conceder/);
  });

  it('socio com todos os POPs precisa escolher o POP do relatorio semanal', async () => {
    putMock.mockResolvedValue({ usuario: {} });
    const u = { id: 'ze', login: 'ze', nome: 'Zé', papeis: ['socio_pop'], extras: [], negadas: [], pops: ['*'], limites: {} };
    montar({ usuario: u });
    expect(screen.getByLabelText(/POP do relatório semanal \(obrigatório\)/)).toBeTruthy();
    await salvar('Salvar');
    expect(putMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/sem ele o sócio não recebe relatório/);
    fireEvent.change(screen.getByLabelText(/POP do relatório semanal/), { target: { value: 'OURO' } });
    await salvar('Salvar');
    expect(putMock).toHaveBeenCalledWith('/api/usuarios/ze', expect.objectContaining({ pop_relatorio: 'OURO' }));
  });

  it('o dono so muda nome e telefone', async () => {
    putMock.mockResolvedValue({ usuario: {} });
    montar({ usuario: { id: 'dono', login: 'dono', nome: 'Dono', papeis: ['dono'], acesso_total: true } });
    expect(screen.queryByRole('radiogroup', { name: 'Tipo de acesso' })).toBeNull();
    await salvar('Salvar');
    expect(putMock).toHaveBeenCalledWith('/api/usuarios/dono', { nome: 'Dono', telefone: null });
  });
});
