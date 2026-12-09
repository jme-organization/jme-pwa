import { describe, it, expect } from 'vitest';
import { GRUPOS, gruposVisiveis, rotuloDaRota } from './Sidebar';
import { temPop } from '../utils/painel';

const rotas = (grupos) => grupos.flatMap((g) => g.itens.map((i) => i.to));

describe('menu unico', () => {
  it('cada rota aparece uma vez so', () => {
    const todas = rotas(GRUPOS);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it('o que veio do Cockpit esta no menu', () => {
    const todas = rotas(GRUPOS);
    for (const r of ['/painel', '/painel/clientes', '/painel/rede', '/painel/equipe']) {
      expect(todas).toContain(r);
    }
  });

  it('titulo pega o prefixo mais longo, nao o /painel', () => {
    expect(rotuloDaRota('/painel')).toBe('Início');
    expect(rotuloDaRota('/cobranca/resumo')).toBe('Resumo do mês');
    expect(rotuloDaRota('/cobranca')).toBe('Cobranças');
    expect(rotuloDaRota('/painel/clientes/abc')).toBe('Todos os clientes');
    expect(rotuloDaRota('/painel/cadastro/config')).toBe('Config. do cadastro');
    expect(rotuloDaRota('/painel/rede')).toBe('Rede');
    expect(rotuloDaRota('/nao-existe')).toBe('Painel');
  });

  it('uma pagina inicial so: nenhum item aponta pra /', () => {
    expect(rotas(GRUPOS)).not.toContain('/');
  });

  it('itens do cadastro proprio so com ele ligado', () => {
    const desligado = rotas(gruposVisiveis(null));
    expect(desligado).not.toContain('/painel/clientes/novo');
    expect(desligado).not.toContain('/painel/reajuste');
    const ligado = rotas(gruposVisiveis(null, { cadastroLigado: true }));
    expect(ligado).toContain('/painel/clientes/novo');
  });

  it('tecnico sem financeiro nao ve o grupo Cobranca', () => {
    const eu = { acesso_total: false, permissoes: ['painel.ver', 'clientes.ver', 'rede.ver'], flags: {} };
    const g = gruposVisiveis(eu);
    expect(g.map((x) => x.titulo)).not.toContain('Cobrança');
    expect(rotas(g)).toContain('/painel/rede');
  });
});

describe('seletor de POP', () => {
  it('so nas telas que leem o POP', () => {
    expect(temPop('/painel')).toBe(true);
    expect(temPop('/painel/clientes')).toBe(true);
    expect(temPop('/painel/rede')).toBe(true);
    expect(temPop('/painel/equipe')).toBe(false);
    expect(temPop('/painel/cadastro/config')).toBe(false);
    expect(temPop('/cobranca')).toBe(false);
  });
});

describe('telas fundidas (07/12/2026)', () => {
  it('Agenda substitui Instalacoes e Agendamentos; ONUs moram na Rede', () => {
    const todas = rotas(GRUPOS);
    expect(todas).toContain('/agenda');
    expect(todas).toContain('/painel/rede');
    for (const velha of ['/novos', '/agendamentos', '/onus']) expect(todas).not.toContain(velha);
  });
});

describe('seletor de POP na Rede (tela unica)', () => {
  it('aparece na Rede inteira, inclusive no link antigo da OLT', () => {
    expect(temPop('/painel/rede?aba=olt'.split('?')[0])).toBe(true);
  });
});
