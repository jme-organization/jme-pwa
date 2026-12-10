import { describe, it, expect } from 'vitest';
import {
  SEM_DADO, TRANSICOES, rotuloStatus, verboStatus, rotuloPrioridade, classePrioridade, classeStatus, transicoesDe,
  nomeDe, opcoesAtivas, lerFiltrosFila, escreverFiltrosFila, podeFiltrarAtrasadas, temFiltroExtra, consultaDaFila,
  urlFila, juntarOcorrencias, juntarReleitura, trocarOcorrencia, fmtDuracao, fmtQuando, estadoPrazo, faixaPrazo,
  quemLigou, linkFicha, linkOcorrencia, responsaveisPossiveis, descreverEvento, corpoAbrir, errosAbrir, padraoDoTipo,
  telefoneDaConversa, textoErroAtd, pedeReler, atendimentoIndisponivel, idDoNome, itensParaSalvar, problemaLista,
  lerSla, fmtHoras, PERTO_MS, RESP_EU, LIMITE_FILA, origemDaConversa,
} from './atendimento';

const H = 60 * 60 * 1000;
const AGORA = Date.parse('2026-12-10T15:00:00Z'); // 12:00 em Brasilia

// Cadastro de mentira (mesmo formato do GET /api/atendimento/config).
const CFG = {
  setores: [{ id: 'suporte', nome: 'Suporte', ativo: true }, { id: 'velho', nome: 'Setor velho', ativo: false }],
  tipos: [{ id: 'sem_conexao', nome: 'Sem conexão', ativo: true, setor_padrao: 'suporte', prioridade_padrao: 'alta' }],
  classificacoes: [{ id: 'drop', nome: 'Drop rompido', ativo: true }],
};

describe('status e prioridade', () => {
  it('rotulo e verbo com acento; desconhecido aparece cru, vazio vira traco', () => {
    expect(rotuloStatus('em_atendimento')).toBe('Em atendimento');
    expect(rotuloStatus('xpto')).toBe('xpto');
    expect(rotuloStatus(null)).toBe(SEM_DADO);
    expect(verboStatus('em_atendimento')).toBe('Atender');
    expect(verboStatus('aberta')).toBe('Voltar para a fila');
    expect(verboStatus('xpto')).toBe('xpto');
    expect(rotuloPrioridade('critica')).toBe('Crítica');
    expect(rotuloPrioridade('')).toBe(SEM_DADO);
    expect(rotuloPrioridade('urgente')).toBe('urgente');
  });

  it('cor so da escala que ja existe: critica vermelho, alta ambar, resto neutro', () => {
    expect(classePrioridade('critica')).toBe('badge badge-st-cancelado');
    expect(classePrioridade('alta')).toBe('badge badge-st-outros');
    expect(classePrioridade('normal')).toBe('badge badge-st-sem');
    expect(classePrioridade(undefined)).toBe('badge badge-st-sem');
    expect(classeStatus('aberta')).toBe('badge badge-st-sem');
    expect(classeStatus('encerrada')).toBe('badge badge-cmd--devolvido');
    expect(classeStatus('cancelada')).toBe('badge badge-cmd--devolvido');
  });

  it('transicoes espelham o backend; final nao vai a lugar nenhum', () => {
    expect(transicoesDe('aguardando_cliente')).toEqual(['em_atendimento', 'encerrada', 'cancelada']);
    expect(transicoesDe('encerrada')).toEqual([]);
    expect(transicoesDe('nada')).toEqual([]);
    expect(Object.keys(TRANSICOES)).toHaveLength(5);
  });
});

describe('cadastros', () => {
  it('nomeDe acha o nome (inativo tambem) e cai no id quando nao acha', () => {
    expect(nomeDe(CFG.setores, 'velho')).toBe('Setor velho');
    expect(nomeDe(CFG.setores, 'sumiu')).toBe('sumiu');
    expect(nomeDe(null, 'x')).toBe('x');
    expect(nomeDe(CFG.setores, '')).toBe(SEM_DADO);
    expect(nomeDe(CFG.setores, null)).toBe(SEM_DADO);
  });

  it('opcoesAtivas tira o inativo, menos o que ja esta escolhido', () => {
    expect(opcoesAtivas(CFG.setores).map((s) => s.id)).toEqual(['suporte']);
    expect(opcoesAtivas(CFG.setores, 'velho').map((s) => s.id)).toEqual(['suporte', 'velho']);
    expect(opcoesAtivas(undefined)).toEqual([]);
  });

  it('padraoDoTipo diz setor e prioridade do tipo; sem tipo, normal', () => {
    expect(padraoDoTipo(CFG, 'sem_conexao')).toEqual({ setor: 'suporte', prioridade: 'alta' });
    expect(padraoDoTipo(CFG, 'x')).toEqual({ setor: '', prioridade: 'normal' });
    expect(padraoDoTipo(null, 'x')).toEqual({ setor: '', prioridade: 'normal' });
  });
});

describe('filtros da fila na URL', () => {
  it('le com padrao e descarta valor estranho', () => {
    expect(lerFiltrosFila(new URLSearchParams(''))).toEqual({ status: 'em_aberto', setor: '', prioridade: '', resp: '', atrasadas: false, oc: '' });
    expect(lerFiltrosFila(undefined).status).toBe('em_aberto');
    const f = lerFiltrosFila(new URLSearchParams('status=encerrada&setor=suporte&prioridade=alta&resp=eu&atrasadas=1&oc=o123'));
    expect(f).toEqual({ status: 'encerrada', setor: 'suporte', prioridade: 'alta', resp: 'eu', atrasadas: true, oc: 'o123' });
    const ruim = lerFiltrosFila(new URLSearchParams('status=xpto&setor=a b&prioridade=urgente&oc=../x'));
    expect(ruim).toMatchObject({ status: 'em_aberto', setor: '', prioridade: '', oc: '' });
  });

  it('escreve tirando vazio, falso e o padrao', () => {
    const n = escreverFiltrosFila(new URLSearchParams('status=aberta&oc=o1'), { status: 'em_aberto', atrasadas: true, setor: 'suporte', oc: '' });
    expect(n.toString()).toBe('atrasadas=1&setor=suporte');
    expect(escreverFiltrosFila('a=1', { atrasadas: false }).toString()).toBe('a=1');
  });

  it('atrasadas so com status em aberto', () => {
    expect(podeFiltrarAtrasadas('em_aberto')).toBe(true);
    expect(podeFiltrarAtrasadas('todas')).toBe(true);
    expect(podeFiltrarAtrasadas('encerrada')).toBe(false);
  });

  it('temFiltroExtra ignora atrasadas quando o status nao deixa', () => {
    expect(temFiltroExtra({ status: 'em_aberto' })).toBe(false);
    expect(temFiltroExtra({ status: 'em_aberto', resp: 'eu' })).toBe(true);
    expect(temFiltroExtra({ status: 'encerrada', atrasadas: true })).toBe(false);
    expect(temFiltroExtra({ status: 'aberta', atrasadas: true })).toBe(true);
  });

  it('consultaDaFila troca "eu" pelo id de quem pede', () => {
    const base = { status: 'em_aberto', setor: '', prioridade: 'alta', atrasadas: false };
    expect(consultaDaFila({ ...base, resp: RESP_EU }, { pop: 'JME', euId: 'maria' })).toEqual({ ...base, responsavel: 'maria', pop: 'JME' });
    expect(consultaDaFila({ ...base, resp: RESP_EU }, {}).responsavel).toBe('');
    expect(consultaDaFila({ ...base, resp: 'joao' }).responsavel).toBe('joao');
    expect(consultaDaFila(null).responsavel).toBe('');
  });
});

describe('url da fila (paginada no servidor)', () => {
  it('padrao: em aberto, limite e sem POP quando "Todos"', () => {
    expect(urlFila()).toBe(`/api/atendimento/ocorrencias?status=em_aberto&limite=${LIMITE_FILA}`);
    expect(urlFila({ status: 'todas', pop: 'Todos' })).toBe(`/api/atendimento/ocorrencias?limite=${LIMITE_FILA}`);
  });

  it('manda cada filtro com o nome que o backend le', () => {
    const u = new URL(`http://x${urlFila({ status: 'aberta', setor: 'suporte', prioridade: 'alta', atrasadas: true, responsavel: 'maria', pop: 'OURO', contrato: 101, cursor: 'o9', limite: 20 })}`);
    expect(Object.fromEntries(u.searchParams)).toEqual({
      status: 'aberta', setor: 'suporte', prioridade: 'alta', responsavel_id: 'maria', contrato_id: '101', atrasadas: '1', pop: 'OURO', cursor: 'o9', limite: '20',
    });
  });

  it('atrasadas nao vai com status final', () => {
    expect(urlFila({ status: 'encerrada', atrasadas: true })).not.toContain('atrasadas');
  });
});

describe('juntar paginas', () => {
  const o = (id, extra = {}) => ({ id, ...extra });

  it('carregar mais nao repete id', () => {
    expect(juntarOcorrencias([o('a'), o('b')], [o('b'), o('c'), null]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(juntarOcorrencias(null, null)).toEqual([]);
  });

  it('releitura com uma pagina so troca tudo', () => {
    expect(juntarReleitura({ itens: [o('a')], proximo: null }, { itens: [o('b')], proximo: 'b' })).toEqual({ itens: [o('b')], proximo: 'b' });
    expect(juntarReleitura({ itens: [o('a')], proximo: 'a' }, { itens: [o('b')], proximo: null })).toEqual({ itens: [o('b')], proximo: null });
    expect(juntarReleitura(null, null)).toEqual({ itens: [], proximo: null });
  });

  it('releitura com mais paginas: pagina nova por cima, o resto que ja estava embaixo', () => {
    const atual = { itens: [o('a'), o('b'), o('c'), o('d')], proximo: 'd' };
    // Chegou 'z' no topo: a pagina 1 (2 itens) agora e z, a; o resto continua.
    const r = juntarReleitura(atual, { itens: [o('z'), o('a')], proximo: 'a' });
    expect(r.itens.map((x) => x.id)).toEqual(['z', 'a', 'b', 'c', 'd']);
    expect(r.proximo).toBe('d');
  });

  it('releitura cujo ultimo item nao estava carregado guarda o que nao repete', () => {
    const atual = { itens: [o('a'), o('b')], proximo: 'b' };
    const r = juntarReleitura(atual, { itens: [o('z'), o('y')], proximo: 'y' });
    expect(r.itens.map((x) => x.id)).toEqual(['z', 'y', 'a', 'b']);
    expect(r.proximo).toBe('b');
  });

  it('releitura que ja cobre tudo fica com o cursor novo', () => {
    const atual = { itens: [o('a'), o('b')], proximo: 'b' };
    expect(juntarReleitura(atual, { itens: [o('a'), o('b')], proximo: 'b' })).toEqual({ itens: [o('a'), o('b')], proximo: 'b' });
  });

  it('trocarOcorrencia junta a versao nova so no item certo', () => {
    const itens = [o('a', { versao: 1, status: 'aberta' }), o('b', { versao: 1 })];
    expect(trocarOcorrencia(itens, { id: 'a', versao: 2 })[0]).toEqual({ id: 'a', versao: 2, status: 'aberta' });
    expect(trocarOcorrencia(itens, { versao: 9 })).toBe(itens);
    expect(trocarOcorrencia(null, null)).toEqual([]);
  });
});

describe('prazo', () => {
  it('fmtDuracao', () => {
    expect(fmtDuracao(0)).toBe('1 min');
    expect(fmtDuracao(45 * 60 * 1000)).toBe('45 min');
    expect(fmtDuracao(2 * H)).toBe('2 h');
    expect(fmtDuracao(2 * H + 10 * 60 * 1000)).toBe('2h10');
    expect(fmtDuracao(30 * H)).toBe('1 dia');
    expect(fmtDuracao(72 * H)).toBe('3 dias');
    expect(fmtDuracao('x')).toBe('1 min');
  });

  it('fmtQuando no horario de Brasilia', () => {
    expect(fmtQuando('2026-12-07T17:30:00Z')).toBe('07/12 14:30');
    expect(fmtQuando('2026-01-01T02:05:00Z')).toBe('31/12 23:05');
    expect(fmtQuando('lixo')).toBe(SEM_DADO);
    expect(fmtQuando(null)).toBe(SEM_DADO);
  });

  it('atrasada, perto, ok, sem prazo', () => {
    const iso = (deltaMs) => new Date(AGORA + deltaMs).toISOString();
    expect(estadoPrazo({ status: 'aberta', em_aberto: true, prazo_em: iso(-3 * H) }, AGORA)).toEqual({ tom: 'atrasada', texto: 'Atrasada há 3 h' });
    expect(estadoPrazo({ status: 'aberta', em_aberto: true, prazo_em: iso(30 * 60 * 1000) }, AGORA)).toEqual({ tom: 'perto', texto: 'Vence em 30 min' });
    expect(estadoPrazo({ status: 'aberta', em_aberto: true, prazo_em: iso(PERTO_MS) }, AGORA).tom).toBe('perto');
    expect(estadoPrazo({ status: 'aberta', em_aberto: true, prazo_em: '2026-12-12T15:00:00Z' }, AGORA)).toEqual({ tom: 'ok', texto: 'Prazo 12/12 12:00' });
    expect(estadoPrazo({ status: 'aberta', em_aberto: true }, AGORA)).toEqual({ tom: 'sem', texto: 'Sem prazo' });
    expect(estadoPrazo(null)).toEqual({ tom: 'sem', texto: SEM_DADO });
  });

  it('o servidor diz atrasada antes do relogio daqui: vale o servidor', () => {
    const r = estadoPrazo({ status: 'aberta', em_aberto: true, atrasada: true, prazo_em: new Date(AGORA + H).toISOString() }, AGORA);
    expect(r).toEqual({ tom: 'atrasada', texto: 'Atrasada' });
  });

  it('fechada diz quando fechou (ou so o status)', () => {
    expect(estadoPrazo({ status: 'encerrada', em_aberto: false, encerrada_em: '2026-12-07T17:30:00Z' })).toEqual({ tom: 'fechada', texto: 'Encerrada 07/12 14:30' });
    expect(estadoPrazo({ status: 'cancelada' })).toEqual({ tom: 'fechada', texto: 'Cancelada' });
  });

  it('faixa lateral so para atrasada e perto (classes que ja existem)', () => {
    expect(faixaPrazo('atrasada')).toBe('cli-st--cancelado');
    expect(faixaPrazo('perto')).toBe('cli-st--outros');
    expect(faixaPrazo('ok')).toBe('');
  });
});

describe('quem', () => {
  it('nome do cliente, do contato, telefone, contrato, cliente, ninguem', () => {
    expect(quemLigou({ cliente_nome: 'Cliente Teste', contato: { nome: 'Outro' } })).toBe('Cliente Teste');
    expect(quemLigou({ contato: { nome: 'Contato Teste' } })).toBe('Contato Teste');
    expect(quemLigou({ contato: { telefone: '81900000000' } })).toBe('81900000000');
    expect(quemLigou({ contrato_id: '101' })).toBe('Contrato 101');
    expect(quemLigou({ cliente_id: '55' })).toBe('Cliente 55');
    expect(quemLigou({})).toBe('Sem identificação');
    expect(quemLigou(null)).toBe(SEM_DADO);
  });

  it('links da ficha e da ocorrencia', () => {
    expect(linkFicha('101')).toBe('/painel/clientes?ficha=101');
    expect(linkFicha(null)).toBeNull();
    expect(linkOcorrencia('o 1')).toBe('/painel/atendimento?status=todas&oc=o%201');
  });

  it('responsaveisPossiveis: ativo que gerencia (ou acesso total), em ordem de nome', () => {
    const r = responsaveisPossiveis([
      { id: 'b', nome: 'Beto', permissoes_efetivas: ['ocorrencia.gerenciar'] },
      { id: 'a', nome: 'Ana', acesso_total: true },
      { id: 'c', nome: 'Caio', permissoes_efetivas: ['ocorrencia.ver'] },
      { id: 'd', nome: 'Duda', permissoes_efetivas: ['*'], ativo: false },
      { id: 'e', login: 'edu', permissoes_efetivas: ['*'] },
      null,
    ]);
    expect(r).toEqual([{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Beto' }, { id: 'e', nome: 'edu' }]);
    expect(responsaveisPossiveis(undefined)).toEqual([]);
  });
});

describe('linha do tempo', () => {
  it('cada tipo de evento vira uma frase', () => {
    expect(descreverEvento({ tipo: 'aberta' }).titulo).toBe('Abriu a ocorrência');
    expect(descreverEvento({ tipo: 'status', de: 'aberta', para: 'encerrada', texto: 'trocou o conector' }))
      .toEqual({ titulo: 'Aberta → Encerrada', texto: 'Solução: trocou o conector', nota: false });
    expect(descreverEvento({ tipo: 'status', de: 'aberta', para: 'cancelada', texto: 'repetida' }).texto).toBe('Motivo: repetida');
    expect(descreverEvento({ tipo: 'status', de: 'aberta', para: 'em_atendimento' }).texto).toBeNull();
    expect(descreverEvento({ tipo: 'responsavel', para: 'ana', texto: 'Ana' }).titulo).toBe('Responsável: Ana');
    expect(descreverEvento({ tipo: 'responsavel', para: 'ana' }).titulo).toBe('Responsável: ana');
    expect(descreverEvento({ tipo: 'responsavel', para: null }).titulo).toBe('Tirou o responsável');
    expect(descreverEvento({ tipo: 'nota_interna', texto: 'depois' })).toEqual({ titulo: 'Nota interna (depois de fechada)', texto: 'depois', nota: true });
    expect(descreverEvento({ tipo: 'comentario', texto: 'liguei' }).texto).toBe('liguei');
    expect(descreverEvento({ tipo: 'novo', texto: 't' }).titulo).toBe('novo');
    expect(descreverEvento(null).titulo).toBe('Registro');
  });

  it('reclassificacao lista campo a campo com o nome do cadastro', () => {
    const d = descreverEvento({
      tipo: 'classificacao',
      campos: {
        setor: { de: 'velho', para: 'suporte' },
        tipo: { de: null, para: 'sem_conexao' },
        prioridade: { de: 'normal', para: 'critica' },
        classificacoes: { de: [], para: ['drop'] },
        descricao: { de: 'a', para: 'b' },
        outro: { de: 1, para: 2 },
      },
    }, CFG);
    expect(d.texto.split('\n')).toEqual([
      'Setor: Setor velho → Suporte',
      'Tipo: vazio → Sem conexão',
      'Prioridade: Normal → Crítica',
      'Classificações: nenhuma → Drop rompido',
      'Descrição: a → b',
      'outro: 1 → 2',
    ]);
    expect(descreverEvento({ tipo: 'classificacao' }).texto).toBeNull();
  });
});

describe('abrir', () => {
  const form = { tipo: 'sem_conexao', descricao: '  sem internet  ', contato_nome: '', contato_telefone: '', classificacoes: [], obs_interna: ' ' };

  it('pela ficha: contrato vai, campo vazio nao vai', () => {
    expect(corpoAbrir(form, { contrato_id: 101 }, 'oc-1')).toEqual({ chave: 'oc-1', tipo: 'sem_conexao', descricao: 'sem internet', contrato_id: '101' });
  });

  it('pela conversa: origem whatsapp fixa, numero so com digitos, telefone do contato', () => {
    const c = corpoAbrir({ ...form, origem: 'telefone', contato_nome: 'Contato Teste', contato_telefone: '(81) 90000-0000', setor: 'suporte', prioridade: 'alta', classificacoes: ['drop'], obs_interna: 'ver poste' },
      { origem: 'whatsapp', conversa_numero: '+55 81 90000-0000' }, 'oc-2');
    expect(c).toEqual({
      chave: 'oc-2', tipo: 'sem_conexao', descricao: 'sem internet', contato: { nome: 'Contato Teste', telefone: '81900000000' },
      origem: 'whatsapp', conversa_numero: '5581900000000', setor: 'suporte', prioridade: 'alta', classificacoes: ['drop'], obs_interna: 'ver poste',
    });
  });

  it('cliente escolhido na folha vence o cliente do vinculo; sem contrato, vai o cliente', () => {
    expect(corpoAbrir({ ...form, contrato_id: '7' }, { cliente_id: '55' }, 'k').contrato_id).toBe('7');
    const c = corpoAbrir(form, { cliente_id: 55 }, 'k');
    expect(c.cliente_id).toBe('55');
    expect(c.contrato_id).toBeUndefined();
    expect(corpoAbrir(null, undefined, 'k')).toEqual({ chave: 'k', tipo: undefined, descricao: '' });
  });

  it('contato so com nome manda telefone null; teto de 10 classificacoes', () => {
    const c = corpoAbrir({ ...form, contato_nome: 'Fulano', classificacoes: Array.from({ length: 12 }, (_, i) => `t${i}`) }, {}, 'k');
    expect(c.contato).toEqual({ nome: 'Fulano', telefone: null });
    expect(c.classificacoes).toHaveLength(10);
  });

  it('errosAbrir: tipo, relato, telefone e alguem identificado', () => {
    expect(errosAbrir({})).toEqual({ tipo: 'Escolha o tipo.', descricao: 'Escreva o que o cliente relatou.', contato_nome: expect.any(String) });
    expect(errosAbrir(null)).toHaveProperty('tipo');
    expect(errosAbrir({ tipo: 't', descricao: 'd' }, { contrato_id: '1' })).toEqual({});
    expect(errosAbrir({ tipo: 't', descricao: 'd', contrato_id: '1' })).toEqual({});
    expect(errosAbrir({ tipo: 't', descricao: 'd', contato_telefone: '123' }, { contrato_id: '1' })).toEqual({ contato_telefone: expect.any(String) });
    expect(errosAbrir({ tipo: 't', descricao: 'd', contato_telefone: '81900000000' })).toEqual({});
    expect(errosAbrir({ tipo: 't', descricao: 'd', contato_nome: 'Fulano' })).toEqual({});
  });

  it('errosAbrir com o cadastro: tipo sem setor padrao exige o setor', () => {
    const cfg = { tipos: [...CFG.tipos, { id: 'outro', nome: 'Outro', ativo: true, setor_padrao: null }] };
    const base = { descricao: 'd', contato_nome: 'Fulano' };
    expect(errosAbrir({ ...base, tipo: 'outro' }, {}, cfg)).toEqual({ setor: expect.stringMatching(/escolha o setor/) });
    expect(errosAbrir({ ...base, tipo: 'outro', setor: 'suporte' }, {}, cfg)).toEqual({});
    expect(errosAbrir({ ...base, tipo: 'sem_conexao' }, {}, cfg)).toEqual({});
    expect(errosAbrir({ ...base, tipo: 'outro' })).toEqual({});
  });

  it('origemDaConversa: whatsapp so se estiver ativa no cadastro', () => {
    expect(origemDaConversa({ origens: [{ id: 'whatsapp', ativo: true }] })).toBe('whatsapp');
    expect(origemDaConversa({ origens: [{ id: 'whatsapp', ativo: false }] })).toBe('');
    expect(origemDaConversa({ origens: [{ id: 'telefone' }] })).toBe('');
    expect(origemDaConversa(null)).toBe('');
  });

  it('telefoneDaConversa: so numero com cara de telefone', () => {
    expect(telefoneDaConversa('5581900000000')).toBe('5581900000000');
    expect(telefoneDaConversa('81 90000-0000')).toBe('81900000000');
    expect(telefoneDaConversa('123456789012345678')).toBe('');
    expect(telefoneDaConversa(null)).toBe('');
  });
});

describe('erros do servidor', () => {
  const erro = (status, codigo, extra = {}) => Object.assign(new Error('HTTP'), { status, corpo: { codigo, ...extra } });

  it('codigo conhecido vira frase; 403 sem codigo; o resto usa a mensagem', () => {
    expect(textoErroAtd(erro(409, 'versao'))).toMatch(/Alguém mudou/);
    expect(textoErroAtd(erro(409, 'setor_em_uso', { tipos: ['a', 'b'] }))).toMatch(/Tipos: a, b\.$/);
    expect(textoErroAtd(erro(409, 'setor_em_uso'))).not.toMatch(/Tipos:/);
    expect(textoErroAtd(erro(403, 'sem_permissao'))).toBe('Isso não está no seu acesso.');
    expect(textoErroAtd(new Error('caiu a rede'))).toBe('caiu a rede');
    expect(textoErroAtd(null)).toBe('Não deu certo. Tente de novo.');
  });

  it('pedeReler so nos 409 que mudam o que esta na tela', () => {
    expect(pedeReler(erro(409, 'versao'))).toBe(true);
    expect(pedeReler(erro(409, 'transicao_invalida'))).toBe(true);
    expect(pedeReler(erro(409, 'ocorrencia_fechada'))).toBe(true);
    expect(pedeReler(erro(409, 'responsavel_sem_acesso'))).toBe(false);
    expect(pedeReler(erro(400, 'versao'))).toBe(false);
  });

  it('indisponivel = 503 (flag desligada) ou 404 (backend antigo)', () => {
    expect(atendimentoIndisponivel({ status: 503 })).toBe(true);
    expect(atendimentoIndisponivel({ status: 404 })).toBe(true);
    expect(atendimentoIndisponivel({ status: 403 })).toBe(false);
    expect(atendimentoIndisponivel(undefined)).toBe(false);
  });
});

describe('configuracao', () => {
  it('idDoNome tira acento e repete com sufixo', () => {
    expect(idDoNome('Troca de ONT')).toBe('troca_de_ont');
    expect(idDoNome('Lentidão / instável')).toBe('lentidao_instavel');
    expect(idDoNome('Suporte', ['suporte'])).toBe('suporte_2');
    expect(idDoNome('Suporte', ['suporte', 'suporte_2'])).toBe('suporte_3');
    expect(idDoNome('!!!')).toBe('item');
    expect(idDoNome('a'.repeat(60))).toHaveLength(36);
    const cheio = ['x', ...Array.from({ length: 998 }, (_, i) => `x_${i + 2}`)];
    expect(idDoNome('x', cheio)).toMatch(/^x_[a-z0-9]+$/);
  });

  it('itensParaSalvar so manda o que o servidor le', () => {
    expect(itensParaSalvar('setores', [{ id: 's', nome: ' S ', extra: 1 }, { id: 't', nome: 'T', ativo: false }]))
      .toEqual([{ id: 's', nome: 'S', ativo: true }, { id: 't', nome: 'T', ativo: false }]);
    expect(itensParaSalvar('tipos', [{ id: 't', nome: 'T', setor_padrao: '', prioridade_padrao: 'urgente' }]))
      .toEqual([{ id: 't', nome: 'T', ativo: true, setor_padrao: null, prioridade_padrao: 'normal' }]);
    expect(itensParaSalvar('tipos', null)).toEqual([]);
  });

  it('problemaLista: vazia, sem nome, setor padrao inativo', () => {
    expect(problemaLista('setores', [])).toMatch(/pelo menos um/);
    expect(problemaLista('setores', [{ id: 'a', nome: ' ' }])).toMatch(/precisa de nome/);
    expect(problemaLista('tipos', [{ id: 't', nome: 'T', setor_padrao: 'velho' }], CFG.setores)).toMatch(/"T" está inativo/);
    expect(problemaLista('tipos', [{ id: 't', nome: 'T', setor_padrao: 'velho', ativo: false }], CFG.setores)).toBeNull();
    expect(problemaLista('tipos', [{ id: 't', nome: 'T', setor_padrao: 'suporte' }], CFG.setores)).toBeNull();
    expect(problemaLista('origens', null)).toMatch(/pelo menos um/);
  });

  it('lerSla: horas inteiras de 1 a 1440 nas 4 prioridades', () => {
    expect(lerSla({ critica: '4', alta: '24', normal: ' 48 ', baixa: '120' })).toEqual({ valores: { critica: 4, alta: 24, normal: 48, baixa: 120 } });
    expect(lerSla({ critica: '4', alta: '1.5', normal: '48', baixa: '120' }).erro).toMatch(/^Alta/);
    expect(lerSla({ critica: '0' }).erro).toMatch(/^Crítica/);
    expect(lerSla({ critica: '1441' }).erro).toMatch(/1440/);
    expect(lerSla(null).erro).toBeTruthy();
  });

  it('fmtHoras', () => {
    expect(fmtHoras(4)).toBe('4 h');
    expect(fmtHoras(24)).toBe('1 dia');
    expect(fmtHoras(120)).toBe('5 dias');
    expect(fmtHoras(0)).toBe(SEM_DADO);
    expect(fmtHoras('x')).toBe(SEM_DADO);
  });
});
