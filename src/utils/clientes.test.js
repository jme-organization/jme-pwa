import { describe, it, expect } from 'vitest';
import {
  lerFiltros, escreverFiltros, urlLista, urlContagem, urlAgrupar, urlFicha, contagemChips,
  baldeStatus, badgeStatus, fmtEndereco, fmtOnu, rotuloGrupo, prepararGrupos, juntarPaginas,
  textoMotivo, statusTitulo, valorTitulo, linkTitulo, fmtDiaIso, camposExtras, rotuloCampo,
  telefonesDe, escolherNaCobranca, caminhoCobranca,
  baldeCor, classeStatus, faixaStatus, resumoStatus, estadoConexao, lerUltimaQueda,
  proximoBoleto, indiceAbaPorTecla, ABAS_FICHA,
} from './clientes';

describe('filtros <-> querystring', () => {
  it('lê os filtros e normaliza caixa e espaço', () => {
    expect(lerFiltros('busca=%20lagoa%20&status=SUSPENSO&cobrado=sim&agrupar=Rua&ficha=123')).toEqual({
      busca: 'lagoa', status: 'suspenso', cobrado: 'sim', agrupar: 'rua', ficha: '123', aba: 'resumo',
    });
  });

  it('valor desconhecido vira vazio, e aceita URLSearchParams', () => {
    expect(lerFiltros(new URLSearchParams('status=xyz&cobrado=talvez&agrupar=cto'))).toEqual({
      busca: '', status: '', cobrado: '', agrupar: '', ficha: '', aba: 'resumo',
    });
    expect(lerFiltros(null).busca).toBe('');
  });

  it('aba da ficha: lida da URL, desconhecida ou sem ficha cai no Resumo', () => {
    expect(lerFiltros('ficha=9&aba=Financeiro').aba).toBe('financeiro');
    expect(lerFiltros('ficha=9&aba=onu').aba).toBe('onu');
    expect(lerFiltros('ficha=9&aba=nao-existe').aba).toBe('resumo');
    expect(lerFiltros('ficha=9&aba=historico').aba).toBe('historico');
    expect(lerFiltros('aba=onu').aba).toBe('resumo');
    expect(ABAS_FICHA.map(a => a.valor)).toEqual(['resumo', 'dados', 'contrato', 'conexao', 'onu', 'financeiro', 'atendimento', 'historico']);
  });

  it('escreve só o que tem valor e mantém o resto', () => {
    expect(escreverFiltros('busca=a&outro=1', { busca: '', status: 'ativo' })).toBe('outro=1&status=ativo');
    expect(escreverFiltros(new URLSearchParams('ficha=9'), { ficha: null, agrupar: 'pon' })).toBe('agrupar=pon');
    expect(escreverFiltros(undefined, undefined)).toBe('');
  });

  it('ida e volta preserva os filtros', () => {
    const qs = escreverFiltros('', { busca: 'rua x', status: 'outros', cobrado: 'nao' });
    expect(lerFiltros(qs)).toMatchObject({ busca: 'rua x', status: 'outros', cobrado: 'nao' });
  });
});

describe('urls da API', () => {
  it('lista: POP "Todos" não vai, vazio não vai, limite padrão 50', () => {
    expect(urlLista({ pop: 'Todos' })).toBe('/api/gestao/clientes?limite=50');
    expect(urlLista({ pop: 'JME', busca: 'ana', status: 'ativo', cobrado: 'sim', cursor: 'c1', limite: 10 }))
      .toBe('/api/gestao/clientes?pop=JME&busca=ana&status=ativo&cobrado=sim&cursor=c1&limite=10');
    expect(urlLista()).toBe('/api/gestao/clientes?limite=50');
  });

  it('contagem, agrupar e ficha', () => {
    expect(urlContagem('Todos')).toBe('/api/gestao/clientes/contagem');
    expect(urlContagem('OURO')).toBe('/api/gestao/clientes/contagem?pop=OURO');
    expect(urlAgrupar({ por: 'bairro', pop: 'MANO', status: 'ativo' })).toBe('/api/gestao/clientes/agrupar?por=bairro&pop=MANO&status=ativo');
    expect(urlAgrupar({ por: 'cto' })).toBeNull();
    expect(urlAgrupar()).toBeNull();
    expect(urlFicha('a/b')).toBe('/api/gestao/cliente/a%2Fb');
    expect(urlFicha('')).toBeNull();
  });
});

describe('contagemChips', () => {
  it('mapeia a contagem para cada chip', () => {
    const c = contagemChips({ total: 711, por_status: { ativo: 600, suspenso: 40, cancelado: 60, outros: 11 }, cobrados: 70, nao_cobrados: 641 });
    expect(c.status).toEqual({ '': 711, ativo: 600, suspenso: 40, cancelado: 60, outros: 11 });
    expect(c.cobrado).toEqual({ '': 711, sim: 70, nao: 641 });
  });

  it('sem contagem, tudo null (vira "—")', () => {
    const c = contagemChips(null);
    expect(c.status.ativo).toBeNull();
    expect(c.cobrado['']).toBeNull();
  });
});

describe('status do contrato', () => {
  it('quatro baldes iguais aos do backend', () => {
    expect(baldeStatus('Ativo')).toBe('ativo');
    expect(baldeStatus(1)).toBe('ativo');
    expect(baldeStatus('SUSPENSO')).toBe('suspenso');
    expect(baldeStatus('cancelado')).toBe('cancelado');
    expect(baldeStatus('Inativo')).toBe('outros');
    expect(baldeStatus(null)).toBe('outros');
  });

  it('badge: cor pelo balde (escala de status do DESIGN.md), rótulo pelo texto do SGP', () => {
    expect(badgeStatus('ATIVO')).toEqual({ classe: 'badge-st-ativo', rotulo: 'Ativo' });
    expect(badgeStatus('1')).toEqual({ classe: 'badge-st-ativo', rotulo: 'Ativo' });
    expect(badgeStatus('suspenso')).toEqual({ classe: 'badge-st-suspenso', rotulo: 'Suspenso' });
    expect(badgeStatus('Cancelado')).toEqual({ classe: 'badge-st-cancelado', rotulo: 'Cancelado' });
    expect(badgeStatus('aguardando instalação')).toEqual({ classe: 'badge-st-outros', rotulo: 'Aguardando instalação' });
    expect(badgeStatus('')).toEqual({ classe: 'badge-st-sem', rotulo: 'Sem status' });
    expect(badgeStatus(undefined).rotulo).toBe('Sem status');
  });

  it('status -> classe: cada balde tem cor própria, nenhum cai no verde-dinheiro nem no azul-online', () => {
    const classes = ['Ativo', 'Suspenso', 'Cancelado', 'Inativo', null].map(classeStatus);
    expect(classes).toEqual(['badge-st-ativo', 'badge-st-suspenso', 'badge-st-cancelado', 'badge-st-outros', 'badge-st-sem']);
    expect(new Set(classes).size).toBe(5);
    expect(classes.some(c => /pago|info/.test(c))).toBe(false);
    expect(faixaStatus('SUSPENSO')).toBe('cli-st--suspenso');
    expect(faixaStatus('  ')).toBe('cli-st--sem');
    expect(baldeCor(undefined)).toBe('sem');
  });

  it('resumo de status do grupo: só baldes com gente, na ordem da escala, e avisa quando é parcial', () => {
    const r = resumoStatus([{ status: 'Suspenso' }, { status: 'Ativo' }, { status: 'ativo' }, { status: '' }], 10);
    expect(r.itens).toEqual([
      { balde: 'ativo', n: 2, rotulo: 'ativos' },
      { balde: 'suspenso', n: 1, rotulo: 'suspenso' },
      { balde: 'sem', n: 1, rotulo: 'sem status' },
    ]);
    expect(r.parcial).toBe(true);
    expect(resumoStatus([{ status: 'Ativo' }], 1).parcial).toBe(false);
    expect(resumoStatus(null).itens).toEqual([]);
  });
});

describe('conexão do cliente', () => {
  it('online azul, offline vermelho, sem dado cinza', () => {
    expect(estadoConexao({ disponivel: true, conectado: true })).toEqual({ tom: 'on', rotulo: 'Online' });
    expect(estadoConexao({ disponivel: true, conectado: false })).toEqual({ tom: 'off', rotulo: 'Offline' });
    expect(estadoConexao({ disponivel: false, motivo: 'copia_indisponivel' })).toEqual({ tom: 'sem', rotulo: 'Sem dado' });
    expect(estadoConexao({ disponivel: true })).toEqual({ tom: 'sem', rotulo: 'Sem dado' });
    expect(estadoConexao(undefined).tom).toBe('sem');
  });

  it('última queda: tolera ausência, data solta e objeto', () => {
    expect(lerUltimaQueda({ disponivel: true, conectado: true })).toBeNull();
    expect(lerUltimaQueda(null)).toBeNull();
    expect(lerUltimaQueda({ ultima_queda: '2026-12-05T10:00:00Z' })).toEqual({ quando: '2026-12-05T10:00:00.000Z', motivo: null });
    expect(lerUltimaQueda({ ultima_queda: { em: '2026-12-05T10:00:00Z', motivo: ' Lost-Carrier ' } }))
      .toEqual({ quando: '2026-12-05T10:00:00.000Z', motivo: 'Lost-Carrier' });
    expect(lerUltimaQueda({ ultima_queda: 'lixo' })).toBeNull();
  });
});

describe('abas: navegação por teclado', () => {
  it('setas andam e dão a volta; Home/End vão às pontas; outra tecla não mexe', () => {
    expect(indiceAbaPorTecla('ArrowRight', 0, 6)).toBe(1);
    expect(indiceAbaPorTecla('ArrowRight', 5, 6)).toBe(0);
    expect(indiceAbaPorTecla('ArrowLeft', 0, 6)).toBe(5);
    expect(indiceAbaPorTecla('Home', 4, 6)).toBe(0);
    expect(indiceAbaPorTecla('End', 1, 6)).toBe(5);
    expect(indiceAbaPorTecla('Enter', 1, 6)).toBeNull();
    expect(indiceAbaPorTecla('ArrowRight', 0, 0)).toBeNull();
  });
});

describe('próximo boleto', () => {
  it('o aberto mais antigo primeiro; sem aberto ou sem SGP, null', () => {
    const fin = {
      disponivel: true,
      titulos: [
        { id: 'a', status: 'aberto', dataVencimento: '2026-12-10' },
        { id: 'p', status: 'pago', dataVencimento: '2026-10-10' },
        { id: 'v', status: 'aberto', dataVencimento: '2026-11-10' },
      ],
    };
    expect(proximoBoleto(fin).id).toBe('v');
    expect(proximoBoleto({ disponivel: true, titulos: [{ status: 'pago' }] })).toBeNull();
    expect(proximoBoleto({ disponivel: false })).toBeNull();
  });
});

describe('endereço e ONU', () => {
  it('formata rua, número – bairro', () => {
    expect(fmtEndereco({ logradouro: 'Rua Lagoa da Una', numero: '120', bairro: 'Centro' })).toBe('Rua Lagoa da Una, 120 – Centro');
    expect(fmtEndereco({ logradouro: 'Rua A', numero: null, bairro: null })).toBe('Rua A');
    expect(fmtEndereco({ logradouro: '', numero: 7, bairro: 'Boa Vista' })).toBe('7 – Boa Vista');
    expect(fmtEndereco({ bairro: '  ' })).toBe('—');
    expect(fmtEndereco(null)).toBe('—');
  });

  it('ONU curta olt/slot/pon, com zero válido', () => {
    expect(fmtOnu({ olt: 'OLT-1', slot: 0, pon: 3 })).toBe('OLT-1/0/3');
    expect(fmtOnu({ olt: null, slot: null, pon: null })).toBe('—');
    expect(fmtOnu(null)).toBe('—');
  });
});

describe('agrupamento', () => {
  it('rótulo do grupo sem dado depende do critério', () => {
    expect(rotuloGrupo('sem_dado', 'rua')).toBe('Sem rua no cadastro');
    expect(rotuloGrupo('', 'pon')).toBe('Sem ONU casada pelo login');
    expect(rotuloGrupo(null, 'x')).toBe('Sem dado');
    expect(rotuloGrupo('Centro', 'bairro')).toBe('Centro');
  });

  it('maior primeiro, empate por nome, "sem dado" sempre por último', () => {
    const g = prepararGrupos([
      { chave: 'sem_dado', total: 99, clientes: [] },
      { chave: 'Rua B', total: 5, clientes: [{ id: 1 }] },
      { chave: 'Rua A', total: 5 },
      { chave: 'Rua C', total: 12, clientes: [] },
      null,
    ], 'rua');
    expect(g.map(x => x.rotulo)).toEqual(['Rua C', 'Rua A', 'Rua B', 'Sem rua no cadastro']);
    expect(g[1].clientes).toEqual([]);
    expect(g[3].semDado).toBe(true);
  });

  it('total ausente cai no tamanho da lista; entrada inválida vira lista vazia', () => {
    expect(prepararGrupos([{ chave: 'X', clientes: [{ id: 1 }, { id: 2 }] }], 'rua')[0].total).toBe(2);
    expect(prepararGrupos(null, 'rua')).toEqual([]);
  });

  it('juntarPaginas não repete id', () => {
    expect(juntarPaginas([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }, null]).map(c => c.id)).toEqual([1, 2, 3]);
    expect(juntarPaginas(null, [{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(juntarPaginas([{ id: 1 }], undefined)).toEqual([{ id: 1 }]);
  });
});

describe('ficha', () => {
  it('motivo legível, e desconhecido diz o código', () => {
    expect(textoMotivo('olt_desligada')).toBe('Leitura da OLT desligada no painel.');
    expect(textoMotivo('xpto')).toBe('Indisponível (xpto).');
    expect(textoMotivo()).toBe('Indisponível.');
  });

  it('status do boleto', () => {
    const hoje = '2026-12-06';
    expect(statusTitulo({ status: 'pago' }, hoje)).toEqual({ classe: 'badge-pago', rotulo: 'Pago' });
    expect(statusTitulo({ status: 'aberto', dataVencimento: '2026-12-01' }, hoje).rotulo).toBe('Vencido');
    expect(statusTitulo({ status: 'aberto', dataVencimento: '2026-12-06' }, hoje).rotulo).toBe('Vencido');
    expect(statusTitulo({ status: 'aberto', dataVencimento: '2026-12-07' }, hoje).rotulo).toBe('A vencer');
    expect(statusTitulo({ status: 'aberto' }, hoje).rotulo).toBe('A vencer');
    expect(statusTitulo({ status: 'cancelado' }, hoje).classe).toBe('badge-st-cancelado');
    expect(statusTitulo({ status: 'estornado' }, hoje)).toEqual({ classe: 'badge-neutro', rotulo: 'Estornado' });
    expect(statusTitulo({}, hoje).rotulo).toBe('—');
    expect(statusTitulo({ status: 'pago' }).rotulo).toBe('Pago');
  });

  it('valor corrigido primeiro; link só http(s)', () => {
    expect(valorTitulo({ valor: 50, valorCorrigido: 52.3 })).toBe(52.3);
    expect(valorTitulo({ valor: '79.9' })).toBe(79.9);
    expect(valorTitulo({ valor: 0 })).toBeNull();
    expect(valorTitulo(null)).toBeNull();
    expect(linkTitulo({ link_cobranca: 'https://sgp/x.pdf' })).toBe('https://sgp/x.pdf');
    expect(linkTitulo({ link: 'javascript:alert(1)' })).toBeNull();
    expect(linkTitulo({})).toBeNull();
  });

  it('data ISO vira dd/mm/aaaa', () => {
    expect(fmtDiaIso('2026-12-10')).toBe('10/12/2026');
    expect(fmtDiaIso('2026-12-10T03:00:00Z')).toBe('10/12/2026');
    expect(fmtDiaIso('10/12')).toBe('10/12');
    expect(fmtDiaIso(null)).toBe('—');
  });

  it('camposExtras: só valor simples, sem o que já foi mostrado nem interno', () => {
    const extras = camposExtras({
      nome: 'Ana', email: 'a@b', ativo: true, bloqueado: false, tags: ['a', 'b'],
      vazio: '  ', _hash: 'x', endereco: { rua: 'x' }, lista: [{ a: 1 }], nada: [], n: 0,
    }, ['nome']);
    expect(extras).toEqual([['ativo', 'sim'], ['bloqueado', 'não'], ['email', 'a@b'], ['n', '0'], ['tags', 'a, b']]);
    expect(camposExtras(null)).toEqual([]);
    expect(camposExtras({ a: 1 })).toEqual([['a', '1']]);
  });

  it('rótulo de campo cru', () => {
    expect(rotuloCampo('data_cadastro')).toBe('Data cadastro');
    expect(rotuloCampo('dataVencimento')).toBe('Data vencimento');
    expect(rotuloCampo('')).toBe('');
    expect(rotuloCampo(null)).toBe('');
  });

  it('telefones em qualquer nome que o SGP use, sem repetir', () => {
    expect(telefonesDe({
      telefones: ['81999990000', '81999990000'],
      contatos: [{ numero: '81988887777' }, { contato: 'email@x' }, null],
      celular: '(81) 3333-4444', fone: '12',
    })).toEqual(['81999990000', '81988887777', '(81) 3333-4444']);
    expect(telefonesDe(null)).toEqual([]);
  });
});

describe('abrir na cobrança', () => {
  const resultados = [
    { id: 'a', base_id: 1, nome: 'Ana Souza', cpf: '111.222.333-44' },
    { id: 'b', base_id: 1, nome: 'José Lima', cpf: '' },
    { id: 'c', base_id: 2, nome: 'Jose  Lima', cpf: null },
    { id: 'd', base_id: 2, nome: 'Maria', cpf: '99988877766' },
    { id: 'e', base_id: 3, nome: 'Maria', cpf: '99988877766' },
    { id: 'sem-base', nome: 'Carla' },
  ];

  it('CPF que bate com um só ganha', () => {
    expect(escolherNaCobranca(resultados, { nome: 'Outro nome', cpf: '11122233344' }).id).toBe('a');
  });

  it('CPF que bate com dois não escolhe ninguém', () => {
    expect(escolherNaCobranca(resultados, { nome: 'Maria', cpf: '999.888.777-66' })).toBeNull();
  });

  it('sem CPF, nome exato (sem acento/caixa) só se for um', () => {
    expect(escolherNaCobranca([...resultados, { id: 'f', base_id: 1, nome: 'Rita Alves' }], { nome: 'rita alves' }).id).toBe('f');
    expect(escolherNaCobranca(resultados, { nome: 'ana souza' })).toBeNull(); // candidato tem CPF, ficha nao
    expect(escolherNaCobranca(resultados, { nome: 'José Lima' })).toBeNull();
    expect(escolherNaCobranca(resultados, { nome: 'Carla' })).toBeNull();
    expect(escolherNaCobranca(resultados, { nome: '' })).toBeNull();
    expect(escolherNaCobranca(null, { nome: 'Ana Souza' })).toBeNull();
    expect(escolherNaCobranca(resultados)).toBeNull();
  });

  it('mesmo nome com CPF diferente não casa', () => {
    const lista = [{ id: 'x', base_id: 1, nome: 'Ana Souza', cpf: '111.222.333-44' }];
    expect(escolherNaCobranca(lista, { nome: 'Ana Souza', cpf: '99988877766' })).toBeNull();
    expect(escolherNaCobranca(lista, { nome: 'Ana Souza' })).toBeNull();
    const semCpf = [{ id: 'y', base_id: 1, nome: 'Ana Souza' }];
    expect(escolherNaCobranca(semCpf, { nome: 'Ana Souza', cpf: '99988877766' })).toBeNull();
    expect(escolherNaCobranca(semCpf, { nome: 'Ana Souza' }).id).toBe('y');
  });

  it('caminho: ficha antiga ou a lista dos cobrados', () => {
    expect(caminhoCobranca({ base_id: 1, id: 'a b' })).toBe('/clientes?base=1&cliente=a%20b');
    expect(caminhoCobranca(null)).toBe('/clientes');
  });
});
