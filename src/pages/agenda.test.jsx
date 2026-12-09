import { describe, it, expect } from 'vitest';
import { lerAbaAgenda, ABAS_AGENDA } from './agenda';
import { DESTINOS } from '../components/cockpit/BuscaRapida';
import { GRUPOS } from '../components/Sidebar';

describe('Agenda', () => {
  it('aba vem da URL; desconhecida cai em Instalacoes', () => {
    expect(lerAbaAgenda(new URLSearchParams(''))).toBe('instalacoes');
    expect(lerAbaAgenda(new URLSearchParams('aba=visitas'))).toBe('visitas');
    expect(lerAbaAgenda(new URLSearchParams('aba=xx'))).toBe(ABAS_AGENDA[0].valor);
  });
});

describe('busca rapida', () => {
  it('atalhos de tela sao exatamente os itens do menu', () => {
    expect(DESTINOS.map((d) => d.to)).toEqual(GRUPOS.flatMap((g) => g.itens.map((i) => i.to)));
  });
});

describe('busca acha tela fundida por palavra antiga', () => {
  it('onu/olt levam a Rede; instalacao leva a Agenda', () => {
    const acha = (t) => DESTINOS.filter((d) => `${d.rotulo} ${d.busca}`.toLowerCase().includes(t)).map((d) => d.to);
    expect(acha('olt')).toContain('/painel/rede');
    expect(acha('instalac')).toContain('/agenda');
    expect(acha('atendimentos')).toContain('/conversas');
  });
});
