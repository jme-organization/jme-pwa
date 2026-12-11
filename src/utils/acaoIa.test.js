import { describe, it, expect } from 'vitest';
import { erroDaAcao, fmtRestante, segundosRestantes } from './acaoIa';

const err = (status, corpo) => Object.assign(new Error(corpo?.erro || 'x'), { status, corpo });

describe('tempo restante', () => {
  it('conta até expira_em e nunca fica negativo', () => {
    const agora = Date.parse('2026-12-10T12:00:00Z');
    expect(segundosRestantes('2026-12-10T12:02:05Z', agora)).toBe(125);
    expect(segundosRestantes('2026-12-10T11:59:00Z', agora)).toBe(0);
    expect(segundosRestantes('lixo', agora)).toBe(0);
  });
  it('formata m:ss', () => {
    expect(fmtRestante(125)).toBe('2:05');
    expect(fmtRestante(-3)).toBe('0:00');
  });
});

describe('erroDaAcao', () => {
  it('409: motivo e não tenta de novo', () => {
    for (const c of ['expirada', 'acao_alterada', 'ja_executada', 'ja_cancelada', 'ja_falhou', 'ja_confirmada']) {
      const r = erroDaAcao(err(409, { codigo: c }));
      expect(r.final).toBe(true);
      expect(r.texto.length).toBeGreaterThan(10);
    }
    expect(erroDaAcao(err(409, { codigo: 'expirada' })).texto).toMatch(/expirou/);
  });
  it('403 precisa_permissao traz a frase e o limite do botão', () => {
    const r = erroDaAcao(err(403, { codigo: 'precisa_permissao', permissao: 'baixar', limite: { chave: 'baixar.retroativo_dias', maximo: 3, pedido: 40 } }));
    expect(r.final).toBe(true);
    expect(r.texto).toMatch(/Você não tem permissão/);
    expect(r.texto).toMatch(/limite é 3/);
  });
  it('403 outra_pessoa', () => {
    expect(erroDaAcao(err(403, { codigo: 'outra_pessoa' })).texto).toMatch(/outra pessoa/);
  });
  it('429 limite deixa tentar de novo; rede também', () => {
    expect(erroDaAcao(err(429, { codigo: 'limite', erro: 'Muitas ações.' }))).toEqual({ texto: 'Muitas ações.', final: false });
    expect(erroDaAcao(new Error('O servidor demorou demais para responder.')).final).toBe(false);
  });
  it('503 desligada e 502 execução falhou são finais', () => {
    expect(erroDaAcao(err(503, { codigo: 'ia_acoes_desligada' })).texto).toMatch(/desligadas/);
    expect(erroDaAcao(err(502, { codigo: 'execucao_falhou', erro: 'A Efí não respondeu.' }))).toEqual({ texto: 'A Efí não respondeu.', final: true });
  });
});
