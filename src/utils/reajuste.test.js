import { describe, it, expect } from 'vitest';
import {
  formReajuste, corpoSimular, corpoAplicar, lerPercentual, totaisSelecao, textoMotivo, textoRegra, erroReajuste, lerLote, pctLote,
  novaChaveLote, STATUS_PADRAO, MAX_ITENS,
} from './reajuste';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });
const esp = (s) => String(s).replace(/\s/g, ' ');

describe('reajuste — simular', () => {
  it('form vem da URL (planos -> reajuste ja filtrado)', () => {
    expect(formReajuste({ plano: 'p1', regra: 'preco_do_plano' })).toMatchObject({ plano: 'p1', pop: '', regra: 'preco_do_plano', status: STATUS_PADRAO, cobrados: 'todos' });
    expect(formReajuste({ regra: 'zzz' }).regra).toBe('preco_do_plano');
  });

  it('plano e/ou POP obrigatorio; status, cobrados e regra no formato do backend', () => {
    expect(corpoSimular(formReajuste({})).erros.filtros).toMatch(/plano, o POP/);
    expect(corpoSimular({ ...formReajuste({ plano: 'p1' }), cobrados: 'sim' }).corpo).toEqual({
      filtros: { plano_id: 'p1', status: STATUS_PADRAO, cobrados: true }, regra: { tipo: 'preco_do_plano' },
    });
    expect(corpoSimular({ ...formReajuste({ pop: '2' }), cobrados: 'nao', regra: 'percentual', percentual: '8,5' }).corpo).toEqual({
      filtros: { pop_id: '2', status: STATUS_PADRAO, cobrados: false }, regra: { tipo: 'percentual', percentual: 8.5 },
    });
    expect(corpoSimular({ ...formReajuste({ pop: '2' }), regra: 'novo_valor', valor: '119,90' }).corpo.regra).toEqual({ tipo: 'novo_valor', valor_centavos: 11990 });
    expect(corpoSimular({ ...formReajuste({ pop: '2' }), status: [] }).erros.status).toBeTruthy();
  });

  it('percentual: -50 a 100, ate 2 casas, diferente de zero', () => {
    expect(lerPercentual('-5')).toBe(-5);
    expect(lerPercentual('+2.25%')).toBe(2.25);
    expect(Number.isNaN(lerPercentual('1,234'))).toBe(true);
    for (const p of ['0', '-51', '101', 'x']) expect(corpoSimular({ ...formReajuste({ pop: '1' }), regra: 'percentual', percentual: p }).erros.percentual).toBeTruthy();
  });
});

describe('reajuste — selecao e aplicar', () => {
  const itens = [
    { contrato_id: '1', versao: 2, valor_antes: 9990, valor_depois: 10990, efetivo_antes: 9990, efetivo_depois: 10990, carne_ativo: true },
    { contrato_id: '2', versao: 0, valor_antes: 9990, valor_depois: 10990, efetivo_antes: 8990, efetivo_depois: 9990, carne_ativo: false },
  ];

  it('totais so dos marcados', () => {
    expect(totaisSelecao(itens, new Set())).toMatchObject({ n: 0, diferenca: 0 });
    expect(totaisSelecao(itens, new Set(['1', '2']))).toEqual({ n: 2, efetivoAntes: 18980, efetivoDepois: 20980, diferenca: 2000, comCarne: 1 });
  });

  it('aplicar manda SO os marcados, com versao e o valor visto; motivo obrigatorio; teto de 300', () => {
    const regra = { tipo: 'preco_do_plano' };
    expect(corpoAplicar({ chave: 'rj-x', motivo: '  ', regra, itens, marcados: new Set() }).erros).toEqual({ motivo: expect.any(String), itens: 'Marque os contratos que vão mudar.' });
    expect(corpoAplicar({ chave: 'rj-x', motivo: 'anual 2027', regra, itens, marcados: new Set(['2']) }).corpo).toEqual({
      chave: 'rj-x', motivo: 'anual 2027', regra, itens: [{ contrato_id: '2', versao: 0, valor_depois: 10990 }],
    });
    const muitos = Array.from({ length: MAX_ITENS + 1 }, (_, i) => ({ contrato_id: String(i), versao: 1, valor_depois: 100 }));
    expect(corpoAplicar({ chave: 'k', motivo: 'abc', regra, itens: muitos, marcados: new Set(muitos.map((m) => m.contrato_id)) }).erros.itens).toMatch(/desmarque 1/);
  });

  it('textos de regra e motivo', () => {
    expect(textoRegra({ tipo: 'percentual', percentual: 8.5 })).toBe('+8,5% sobre o valor de tabela');
    expect(esp(textoRegra({ tipo: 'novo_valor', valor_centavos: 11990 }))).toBe('valor de tabela novo: R$ 119,90');
    expect(textoMotivo('valor_diferenciado')).toMatch(/valor diferenciado/);
    expect(textoMotivo('qualquer', 'frase do servidor')).toBe('frase do servidor');
    expect(novaChaveLote(() => 'abc')).toBe('rj-abc');
    expect(novaChaveLote(() => undefined)).toMatch(/^rj-/);
  });

  it('erros em frase', () => {
    expect(erroReajuste(erroHttp(403, { codigo: 'lote_requer_acesso_total' })).tipo).toBe('acesso');
    expect(erroReajuste(erroHttp(409, { codigo: 'chave_reusada' })).tipo).toBe('chave');
    expect(erroReajuste(erroHttp(400, { erros: [{ mensagem: 'filtre por plano_id e/ou pop_id' }] })).texto).toBe('filtre por plano_id e/ou pop_id');
    expect(erroReajuste(new Error('rede')).tipo).toBe('rede');
  });
});

describe('reajuste — andamento do lote', () => {
  it('le o GET: andamento, parado, concluido com relatorio', () => {
    expect(lerLote({ ok: true, reajuste: { id: 'r1', estado: 'em_andamento', progresso: { feitos: 3, total: 10, aplicados: 2, recusados: 1 }, parado: false } }))
      .toMatchObject({ id: 'r1', estado: 'em_andamento', final: false, parado: false, progresso: { feitos: 3, total: 10, recusados: 1 } });
    expect(lerLote({ reajuste: { id: 'r1', estado: 'em_andamento', parado: true } }).parado).toBe(true);
    const fim = lerLote({ reajuste: { id: 'r1', estado: 'concluido', relatorio: { aplicados: [], recusados: [] } } });
    expect(fim).toMatchObject({ final: true, relatorio: { aplicados: [] } });
    expect(lerLote(null)).toBeNull();
    expect(pctLote({ feitos: 3, total: 10 })).toBe(30);
    expect(pctLote(null)).toBe(0);
  });
});
