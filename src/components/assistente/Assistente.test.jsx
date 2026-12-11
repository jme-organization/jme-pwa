import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../api/client', () => ({ api: { get: (...a) => get(...a), post: (...a) => post(...a) } }));

let permissoes = ['ia.usar'];
vi.mock('../../contexts/AuthContext', () => ({ usePode: () => (p) => permissoes.includes(p) }));

const { Assistente, GavetaAssistente, useConversa, SUGESTOES, erroDoChat, fontesLegiveis } = await import('./Assistente');

// A gaveta recebe a conversa do lancador; aqui um pai minimo faz esse papel.
function Gaveta() {
  const conversa = useConversa();
  return <GavetaAssistente onFechar={() => {}} conversa={conversa} />;
}

beforeEach(() => {
  permissoes = ['ia.usar'];
  get.mockReset();
  post.mockReset();
});
afterEach(cleanup);

const ligada = () => get.mockResolvedValue({ ok: true, ligada: true, motivo: null, mensagem: null });
const erroApi = (status, corpo) => Object.assign(new Error(corpo?.erro || 'falhou'), { status, corpo });

describe('lançador na topbar', () => {
  it('sem ia.usar não aparece', () => {
    permissoes = ['painel.ver'];
    render(<Assistente />);
    expect(screen.queryByRole('button', { name: 'Abrir o assistente' })).toBeNull();
  });

  it('com ia.usar aparece e abre a gaveta; Esc fecha', async () => {
    ligada();
    render(<Assistente />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o assistente' }));
    expect(screen.getByRole('dialog', { name: 'Assistente' })).toBeTruthy();
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/ia/estado'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('conversa sobrevive a fechar a gaveta', () => {
  it('fecha e reabre: as mensagens continuam; resposta que chega fechada aparece ao reabrir', async () => {
    ligada();
    let responder;
    post.mockReturnValue(new Promise((r) => { responder = r; }));
    render(<Assistente />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o assistente' }));
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    expect(screen.getByText('Pensando…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar assistente' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    responder({ ok: true, resposta: 'Chegou com a gaveta fechada.', ferramentas: [] });
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o assistente' }));
    expect(await screen.findByText('Chegou com a gaveta fechada.')).toBeTruthy();
    expect(screen.getByText(SUGESTOES[1])).toBeTruthy();
  });
});

describe('gaveta', () => {
  it('servidor desligado: explica e trava o campo', async () => {
    get.mockResolvedValue({ ok: true, ligada: false, motivo: 'flag_desligada', mensagem: null });
    render(<Gaveta />);
    expect(await screen.findByText('Assistente desligado — falta configurar no servidor.')).toBeTruthy();
    expect(screen.getByLabelText('Pergunta para o assistente').disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Enviar' }).disabled).toBe(true);
    expect(screen.queryByText(SUGESTOES[0])).toBeNull();
  });

  it('mostra as 3 sugestões e uma delas envia a pergunta', async () => {
    ligada();
    post.mockResolvedValue({ ok: true, resposta: 'Fora agora: 2 clientes.', ferramentas: ['statusConexao'] });
    render(<Gaveta />);
    for (const s of SUGESTOES) expect(await screen.findByRole('button', { name: s })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quem está fora agora?' }));
    expect(await screen.findByText('Fora agora: 2 clientes.')).toBeTruthy();
    expect(post).toHaveBeenCalledWith('/api/ia/chat', { texto: 'Quem está fora agora?' }, 90000);
  });

  it('envio: pergunta aparece, "pensando" enquanto espera, resposta com a fonte', async () => {
    ligada();
    let responder;
    post.mockReturnValue(new Promise((r) => { responder = r; }));
    render(<Gaveta />);
    const campo = await screen.findByLabelText('Pergunta para o assistente');
    await waitFor(() => expect(campo.disabled).toBe(false));
    fireEvent.change(campo, { target: { value: 'o João está conectado?' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(screen.getByText('o João está conectado?')).toBeTruthy();
    expect(screen.getByText('Pensando…')).toBeTruthy();
    expect(campo.value).toBe('');
    responder({ ok: true, resposta: 'Sim, conectado há 3 h.', ferramentas: ['consultarCliente', 'statusConexao'] });
    expect(await screen.findByText('Sim, conectado há 3 h.')).toBeTruthy();
    expect(screen.getByText('Consultou: cadastro e pagamento, conexão (RADIUS)')).toBeTruthy();
    expect(screen.queryByText('Pensando…')).toBeNull();
  });

  it('503 ia_desligada no meio do chat: vira estado desligado', async () => {
    ligada();
    post.mockRejectedValue(erroApi(503, { ok: false, codigo: 'ia_desligada', erro: 'Assistente desligado: o teto de gasto da IA foi atingido.' }));
    render(<Gaveta />);
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    expect(await screen.findByText(/teto de gasto/)).toBeTruthy();
    expect(screen.getByLabelText('Pergunta para o assistente').disabled).toBe(true);
  });

  it('erro passageiro: aviso amigável e "Tentar de novo" reenvia a mesma pergunta', async () => {
    ligada();
    post.mockRejectedValueOnce(new Error('O servidor demorou demais para responder.'))
      .mockResolvedValueOnce({ ok: true, resposta: 'Agora foi.', ferramentas: [] });
    render(<Gaveta />);
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    expect((await screen.findByRole('alert')).textContent).toContain('demorou demais');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Agora foi.')).toBeTruthy();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1]).toEqual({ texto: SUGESTOES[1] });
    expect(screen.getAllByText(SUGESTOES[1])).toHaveLength(1);   // nao duplica a pergunta
  });
});

describe('funções puras', () => {
  it('erroDoChat', () => {
    expect(erroDoChat(erroApi(503, { codigo: 'ia_desligada', erro: 'x' }))).toEqual({ texto: 'x', desligou: true });
    expect(erroDoChat(erroApi(429, { codigo: 'ia_teto_usuario', erro: 'limite' }))).toEqual({ texto: 'limite', desligou: false });
    expect(erroDoChat(erroApi(403, { codigo: 'sem_permissao' })).texto).toMatch(/não inclui/);
    expect(erroDoChat(new Error('rede')).texto).toBe('rede');
  });

  it('fontesLegiveis traduz e não repete', () => {
    expect(fontesLegiveis(['statusOnu', 'statusOnu', 'outra'])).toEqual(['ONU', 'outra']);
    expect(fontesLegiveis(undefined)).toEqual([]);
  });
});

describe('cartão de confirmação da ação (#14)', () => {
  const emBreve = () => new Date(Date.now() + 5 * 60000).toISOString();
  const proposta = (extra = {}) => ({
    ok: true, resposta: 'Posso dar baixa.', ferramentas: [],
    acao_pendente: { id: 'a1', resumo: 'Dar baixa em 12/2026 de João (pix)', expira_em: emBreve(), ...extra },
  });
  const abrirComCartao = async (resp = proposta()) => {
    ligada();
    post.mockResolvedValueOnce(resp);
    render(<Gaveta />);
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    await screen.findByText('Dar baixa em 12/2026 de João (pix)');
  };

  it('cartão aparece com o resumo do servidor, o tempo e os dois botões', async () => {
    await abrirComCartao();
    expect(screen.getByText(/Vale por mais [45]:\d\d/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
  });

  it('resumo é texto puro, nunca HTML', async () => {
    ligada();
    post.mockResolvedValueOnce(proposta({ resumo: '<b>x</b> baixa' }));
    const { container } = render(<Gaveta />);
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    expect(await screen.findByText('<b>x</b> baixa')).toBeTruthy();
    expect(document.body.querySelector('.ia-acao b')).toBeNull();
    expect(container).toBeTruthy();
  });

  it('confirmar: trava o botão, chama uma vez só e o resultado vai pro chat', async () => {
    await abrirComCartao();
    let responder;
    post.mockReturnValueOnce(new Promise((r) => { responder = r; }));
    const botao = screen.getByRole('button', { name: 'Confirmar' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(screen.getByRole('button', { name: 'Confirmando…' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Cancelar' }).disabled).toBe(true);
    responder({ ok: true, mensagem: 'Baixa registrada.', acao: { id: 'a1', estado: 'executada' } });
    expect(await screen.findByText('Baixa registrada.')).toBeTruthy();
    expect(post.mock.calls.filter((c) => c[0] === '/api/ia/acoes/a1/confirmar')).toHaveLength(1);
    expect(post).toHaveBeenLastCalledWith('/api/ia/acoes/a1/confirmar', {}, 45000);
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });

  it.each([
    ['expirada', /expirou/],
    ['ja_executada', /já foi executada/],
    ['acao_alterada', /mudou/],
  ])('409 %s: mostra o motivo e não oferece tentar de novo', async (codigo, frase) => {
    await abrirComCartao();
    post.mockRejectedValueOnce(erroApi(409, { ok: false, codigo, erro: 'x' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(screen.getAllByText(frase).length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('403 precisa_permissao mostra a frase do botão do painel', async () => {
    await abrirComCartao();
    post.mockRejectedValueOnce(erroApi(403, { codigo: 'precisa_permissao', permissao: 'baixar', limite: { chave: 'baixar.retroativo_dias', maximo: 3, pedido: 40 } }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/Você não tem permissão para .*limite é 3/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });

  it('429 limite mantém o cartão aberto para tentar de novo', async () => {
    await abrirComCartao();
    post.mockRejectedValueOnce(erroApi(429, { codigo: 'limite', erro: 'Muitas ações em pouco tempo.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Muitas ações em pouco tempo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirmar' }).disabled).toBe(false);
  });

  it('Cancelar chama a rota de cancelar', async () => {
    await abrirComCartao();
    post.mockResolvedValueOnce({ ok: true, mensagem: 'Cancelada.', acao: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(post).toHaveBeenLastCalledWith('/api/ia/acoes/a1/cancelar', {}, 45000));
    expect(await screen.findByText('Cancelada.')).toBeTruthy();
  });

  it('mensagem nova cancela o cartão aberto localmente', async () => {
    await abrirComCartao();
    post.mockResolvedValueOnce({ ok: true, resposta: 'Ok.', ferramentas: [] });
    const campo = screen.getByLabelText('Pergunta para o assistente');
    fireEvent.change(campo, { target: { value: 'esquece, outra coisa' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(await screen.findByText('Ok.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(screen.getByText('Cancelada.')).toBeTruthy();
    expect(post.mock.calls.some((c) => String(c[0]).includes('/acoes/'))).toBe(false);
  });

  it('já expirado: sem botões', async () => {
    await abrirComCartao(proposta({ expira_em: new Date(Date.now() - 1000).toISOString() }));
    expect(screen.getByText(/Expirou/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });

  it('flag desligada: resposta sem acao_pendente não mostra cartão', async () => {
    ligada();
    post.mockResolvedValueOnce({ ok: true, resposta: 'Só consulta.', ferramentas: [] });
    render(<Gaveta />);
    fireEvent.click(await screen.findByRole('button', { name: SUGESTOES[1] }));
    expect(await screen.findByText('Só consulta.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /Ação proposta/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  });
});
