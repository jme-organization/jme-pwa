import { describe, it, expect } from 'vitest';
import {
  normalizarPop, filtrarPops, juntarMetricas, somarCampo, horaDaFoto, chavePop, fmtNumero, fmtPct, medidorPop, somarCaixa,
  montarPendencias, montarPendenciasEfi, conciliacaoParada, caminhoLinha, resumoRede, estadoWhatsapp, ehAtalhoBusca,
  SEM_DADO, MAX_PENDENCIAS,
} from './painel';

describe('normalizarPop', () => {
  it('aceita POP conhecido e cai em Todos no resto', () => {
    expect(normalizarPop('OURO')).toBe('OURO');
    expect(normalizarPop('xyz')).toBe('Todos');
    expect(normalizarPop(null)).toBe('Todos');
  });
});

describe('filtrarPops', () => {
  const pops = [{ nome: 'JME' }, { nome: 'Ouro ' }, { nome: 'MANO' }, null];
  it('Todos devolve tudo', () => expect(filtrarPops(pops, 'Todos')).toHaveLength(4));
  it('filtra sem diferenciar caixa nem espaco', () => {
    expect(filtrarPops(pops, 'OURO')).toEqual([{ nome: 'Ouro ' }]);
  });
  it('seletor invalido vira Todos', () => expect(filtrarPops(pops, 'x')).toHaveLength(4));
  it('lista invalida vira vazia', () => expect(filtrarPops(undefined, 'JME')).toEqual([]));
});

describe('fmtNumero / fmtPct', () => {
  it('sem dado mostra traco, nunca zero', () => {
    expect(fmtNumero(null)).toBe(SEM_DADO);
    expect(fmtNumero(undefined)).toBe(SEM_DADO);
    expect(fmtNumero(NaN)).toBe(SEM_DADO);
    expect(fmtPct(null)).toBe(SEM_DADO);
  });
  it('zero real continua zero', () => expect(fmtNumero(0)).toBe('0'));
  it('formata em pt-BR', () => {
    expect(fmtNumero(1234)).toMatch(/^1\.234$/);
    expect(fmtPct(86.54)).toBe('86,5%');
  });
});

describe('medidorPop', () => {
  it('sem online mede ativos sobre contratos', () => {
    expect(medidorPop({ ativos: 50, total: 200 })).toEqual({ modo: 'ativos', valor: 50, base: 200, pct: 25 });
  });
  it('com online mede online sobre ativos', () => {
    const m = medidorPop({ ativos: 200, total: 250, online: 150 });
    expect(m).toEqual({ modo: 'online', valor: 150, base: 200, pct: 75 });
  });
  it('limita a 100%', () => expect(medidorPop({ ativos: 10, total: 5 }).pct).toBe(100));
  it('limita a 0%', () => expect(medidorPop({ ativos: -3, total: 5 }).pct).toBe(0));
  it('sem base devolve null', () => {
    expect(medidorPop({ ativos: 0, total: 0 }).pct).toBeNull();
    expect(medidorPop(undefined).pct).toBeNull();
    expect(medidorPop({ ativos: 0, total: 3, online: 2 })).toMatchObject({ modo: 'ativos' });
  });
});

describe('somarCaixa', () => {
  it('soma valor_plano e conta baixas', () => {
    expect(somarCaixa([{ valor_plano: 100 }, { valor_plano: '50.5' }, { nome: 'x' }]))
      .toEqual({ total: 150.5, baixas: 3, comValor: 2 });
  });
  it('sem nenhum valor o total e null, nao zero', () => {
    expect(somarCaixa([{ nome: 'x' }]).total).toBeNull();
    expect(somarCaixa([]).total).toBeNull();
    expect(somarCaixa(null).baixas).toBe(0);
  });
  it('ignora valor nao numerico', () => {
    expect(somarCaixa([{ valor_plano: 'abc' }]).total).toBeNull();
  });
});

describe('montarPendencias', () => {
  it('sem alerta nao ha pendencia', () => {
    expect(montarPendencias(null)).toEqual([]);
    expect(montarPendencias({ promessasHoje: 0, inadimplentes: 'x' })).toEqual([]);
  });
  it('singular e plural', () => {
    const [um] = montarPendencias({ promessasHoje: 1 });
    expect(um.texto).toBe('1 promessa vence hoje');
    const [varios] = montarPendencias({ promessasHoje: 3 });
    expect(varios.texto).toBe('3 promessas vencem hoje');
    expect(varios.destino).toBe('/promessas');
  });
  it('mantem a ordem de urgencia e corta em 6', () => {
    const itens = montarPendencias({
      promessasHoje: 1, inadimplentes: 2, chamadosAbertos: 3, conversasNaoLidas: 4,
      promessasAmanha: 5, agendamentosHoje: 6, instalacoesHoje: 7,
    });
    expect(itens).toHaveLength(MAX_PENDENCIAS);
    expect(itens[0].id).toBe('promessas-hoje');
    expect(itens[5].id).toBe('agendamentos');
  });
});

describe('caminhoLinha', () => {
  it('precisa de 2 pontos', () => {
    expect(caminhoLinha([5], 100, 50)).toBeNull();
    expect(caminhoLinha(undefined, 100, 50)).toBeNull();
  });
  it('desenha linha e area', () => {
    const c = caminhoLinha([{ v: 0 }, 10, { v: 5 }], 100, 50);
    expect(c.linha.startsWith('M0 ')).toBe(true);
    expect(c.linha).toContain('L100 ');
    expect(c.area.endsWith('L0 50 Z')).toBe(true);
  });
  it('serie constante nao divide por zero', () => {
    expect(caminhoLinha([3, 3], 10, 10).linha).toMatch(/^M0 \d/);
  });
});

describe('resumoRede / estadoWhatsapp', () => {
  it('rede sem dado e traco neutro', () => {
    expect(resumoRede(null)).toEqual({ texto: SEM_DADO, tom: 'neutro' });
    expect(resumoRede({})).toEqual({ texto: SEM_DADO, tom: 'neutro' });
  });
  it('rede conhecida e desconhecida', () => {
    expect(resumoRede({ situacaoRede: 'normal' }).texto).toBe('Rede OK');
    expect(resumoRede({ situacaoRede: 'fibra_rompida' }).tom).toBe('erro');
    expect(resumoRede({ situacaoRede: 'outra' })).toEqual({ texto: 'outra', tom: 'neutro' });
  });
  it('whatsapp: conectando âmbar, conectado verde, caído vermelho — sempre com texto', () => {
    expect(estadoWhatsapp(null)).toMatchObject({ tom: 'alerta', texto: 'WhatsApp conectando…' });
    expect(estadoWhatsapp({ online: true })).toMatchObject({ tom: 'ok', texto: 'WhatsApp conectado' });
    expect(estadoWhatsapp({ online: false })).toMatchObject({ tom: 'erro', texto: 'WhatsApp desconectado' });
    [null, { online: true }, { online: false }].forEach(s => expect(estadoWhatsapp(s).dica).toMatch(/Clique/));
  });
});

describe('ehAtalhoBusca', () => {
  it('reconhece Ctrl+K e Cmd+K', () => {
    expect(ehAtalhoBusca({ ctrlKey: true, key: 'k' })).toBe(true);
    expect(ehAtalhoBusca({ metaKey: true, key: 'K' })).toBe(true);
  });
  it('ignora o resto', () => {
    expect(ehAtalhoBusca({ key: 'k' })).toBe(false);
    expect(ehAtalhoBusca({ ctrlKey: true, key: 'j' })).toBe(false);
    expect(ehAtalhoBusca(null)).toBe(false);
  });
});

describe('POP com sufixo do SGP', () => {
  it('chavePop tira o "-UF"', () => {
    expect(chavePop('JME-PE')).toBe('JME');
    expect(chavePop(' ouro ')).toBe('OURO');
  });
  it('seletor JME acha JME-PE', () => {
    expect(filtrarPops([{ nome: 'JME-PE' }, { nome: 'ERI-PE' }], 'JME')).toEqual([{ nome: 'JME-PE' }]);
  });
});

describe('juntarMetricas', () => {
  const pops = [{ nome: 'JME-PE', ativos: 10 }, { nome: 'MANO-PE', ativos: 5 }];
  it('junta por nome e so numero valido', () => {
    const r = juntarMetricas(pops, { pops: [{ nome: 'JME-PE', online: 7, suspensos: 'x', inadimplentes: 0 }] });
    expect(r[0]).toEqual({ nome: 'JME-PE', ativos: 10, online: 7, inadimplentes: 0 });
    expect(r[1]).toEqual({ nome: 'MANO-PE', ativos: 5 });
  });
  it('metrica invalida nao quebra', () => {
    expect(juntarMetricas(pops, [{ valor_plano: 1 }])).toEqual(pops);
    expect(juntarMetricas(undefined, null)).toEqual([]);
  });
});

describe('somarCampo', () => {
  it('soma so quem tem numero', () => expect(somarCampo([{ a: 2 }, { a: 3 }, {}], 'a')).toBe(5));
  it('ninguem com numero vira null, nunca zero', () => expect(somarCampo([{}, { a: null }], 'a')).toBeNull());
});

describe('horaDaFoto', () => {
  const agora = new Date('2026-12-05T15:00:00Z');
  it('hoje mostra so a hora em BRT', () => expect(horaDaFoto('2026-12-05T06:30:00Z', agora)).toBe('03:30'));
  it('outro dia mostra dia e hora', () => expect(horaDaFoto('2026-12-04T06:30:00Z', agora)).toBe('04/12 03:30'));
  it('sem data valida devolve null', () => {
    expect(horaDaFoto(null, agora)).toBeNull();
    expect(horaDaFoto('lixo', agora)).toBeNull();
  });
});

describe('pendências da Efí (/api/efi/conciliacao/status)', () => {
  const AGORA = Date.parse('2026-12-05T15:00:00.000Z');
  const recente = '2026-12-05T14:50:00.000Z';
  const velha = '2026-12-05T11:00:00.000Z';

  it('sem dado (Efí desligada, erro, lixo) não inventa pendência', () => {
    expect(montarPendenciasEfi(null, AGORA)).toEqual([]);
    expect(montarPendenciasEfi(undefined, AGORA)).toEqual([]);
    expect(montarPendenciasEfi([{ valor_plano: 1 }], AGORA)).toEqual([]);
    expect(montarPendenciasEfi({ conciliacao: null, alertas_abertos: 0 }, AGORA)).toEqual([]);
  });

  it('conciliação em dia e sem alerta: nada', () => {
    expect(montarPendenciasEfi({ conciliacao: { ultima_em: recente }, alertas_abertos: 0 }, AGORA)).toEqual([]);
    expect(conciliacaoParada({ ultima_em: recente }, AGORA)).toBe(false);
    expect(conciliacaoParada(null, AGORA)).toBe(false);
    expect(conciliacaoParada({ ultima_em: 'lixo' }, AGORA)).toBe(false);
  });

  it('conciliação sem resposta da Efí há mais de 1h vira pendência vermelha', () => {
    expect(conciliacaoParada({ ultima_em: velha }, AGORA)).toBe(true);
    const [item] = montarPendenciasEfi({ conciliacao: { ultima_em: velha, tentativa_em: recente }, alertas_abertos: 0 }, AGORA);
    expect(item).toMatchObject({ id: 'efi-conciliacao', tom: 'erro', destino: '/carne' });
    expect(item.texto).toMatch(/parada/);
  });

  it('alertas abertos viram um item com a contagem (e "+" quando bateu no teto)', () => {
    const [um] = montarPendenciasEfi({ conciliacao: { ultima_em: recente }, alertas_abertos: 1 }, AGORA);
    expect(um.texto).toMatch(/^1 alerta da Efí em aberto/);
    const [muitos] = montarPendenciasEfi({ alertas_abertos: 50, alertas_abertos_teto: true }, AGORA);
    expect(muitos.texto).toMatch(/^50\+ alertas da Efí/);
    expect(muitos.texto).toMatch(/pago em dobro/);
  });

  it('entra antes dos demais alertas e respeita o teto de 6', () => {
    const alertas = { promessasHoje: 1, inadimplentes: 2, chamadosAbertos: 1, conversasNaoLidas: 1, promessasAmanha: 1, agendamentosHoje: 1, instalacoesHoje: 1 };
    const efi = { conciliacao: { ultima_em: velha }, alertas_abertos: 3 };
    const lista = montarPendencias(alertas, efi, AGORA);
    expect(lista).toHaveLength(MAX_PENDENCIAS);
    expect(lista[0].id).toBe('efi-conciliacao');
    expect(lista[1].id).toBe('efi-alertas');
  });

  it('sem alertas do painel, a Efí ainda aparece; sem nada, lista vazia', () => {
    expect(montarPendencias(null, { alertas_abertos: 2 }, AGORA)).toHaveLength(1);
    expect(montarPendencias(null, null, AGORA)).toEqual([]);
    expect(montarPendencias({ promessasHoje: 1 }).map(i => i.id)).toEqual(['promessas-hoje']);
  });
});
