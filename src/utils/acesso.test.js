import { describe, it, expect } from 'vitest';
import {
  EU_BACKEND_ANTIGO, normalizarEu, pode, ehPessoa, podeVerRota, rotuloPapel, tomPapel, papelPrincipal,
  permissoesDoPapel, papeisLimitados, ajustesDoPapel, limitesVisiveis, formInicial, validarForm,
  montarCorpoUsuario, descricaoPermissao, lerRecusa, corpoPedido, validadeAprovacao, textoParametros,
  fmtQuando, textoAlvo, tomResultado, urlAuditoria, rotuloLimite, PERM_EQUIPE,
  diaMaximoValidade, textoAlcance, pedidoSemAlvo,
} from './acesso';
import { CATALOGO } from './acesso.fixture';

const TECNICO = normalizarEu({
  id: 'maria', nome: 'Maria', papeis: ['tecnico_campo'], acesso_total: false, dono: false,
  permissoes: ['baixar', 'clientes.ver', 'painel.ver', 'rede.reset_onu', 'rede.ver'],
  limites: { 'baixar.retroativo_dias': 0 }, pops: ['*'], trocar_senha: false, emergencia: false, legado: false,
  flags: { permissoes_ativas: true, sse_publico: false, aceitar_token_legado: true },
});

describe('normalizarEu e pode()', () => {
  it('pessoa limitada: pode o que tem, nao pode o resto; lista = qualquer uma', () => {
    expect(pode(TECNICO, 'baixar')).toBe(true);
    expect(pode(TECNICO, 'usuarios.gerenciar')).toBe(false);
    expect(pode(TECNICO, ['usuarios.gerenciar', 'rede.ver'])).toBe(true);
    expect(pode(TECNICO, PERM_EQUIPE)).toBe(false);
    expect(TECNICO.flags.sse_publico).toBe(false);
    expect(ehPessoa(TECNICO)).toBe(true);
  });

  it('acesso total ("*") pode tudo, e limites viram null', () => {
    const adm = normalizarEu({ id: 'ana', permissoes: ['*'], papeis: ['administrador'] });
    expect(adm.acesso_total).toBe(true);
    expect(adm.limites).toBeNull();
    expect(pode(adm, 'qualquer.coisa')).toBe(true);
  });

  it('backend antigo (sem /auth/eu) = dono legado com acesso total, sem ser pessoa', () => {
    expect(pode(EU_BACKEND_ANTIGO, 'usuarios.gerenciar')).toBe(true);
    expect(EU_BACKEND_ANTIGO.backendAntigo).toBe(true);
    expect(ehPessoa(EU_BACKEND_ANTIGO)).toBe(false);
  });

  it('emergencia e token legado ganham nome e nao sao pessoa', () => {
    const em = normalizarEu({ id: 'emergencia', emergencia: true, permissoes: ['*'] });
    expect(em.nome).toBe('Entrada de emergência');
    expect(ehPessoa(em)).toBe(false);
    const leg = normalizarEu({ id: 'legado', legado: true, acesso_total: true });
    expect(leg.nome).toBe('Administrador');
    expect(ehPessoa(leg)).toBe(false);
  });

  it('PERMISSOES_ATIVAS=false: so acesso total passa (igual ao backend)', () => {
    const desligado = { ...TECNICO, flags: { ...TECNICO.flags, permissoes_ativas: false } };
    expect(pode(desligado, 'baixar')).toBe(false);
  });

  it('campos que faltam ganham padrao seguro; lixo vira null', () => {
    const eu = normalizarEu({ id: 'x' });
    expect(eu.permissoes).toEqual([]);
    expect(eu.pops).toEqual(['*']);
    expect(eu.flags.sse_publico).toBe(true);
    expect(eu.nome).toBe('x');
    expect(normalizarEu(null)).toBeNull();
    expect(normalizarEu('x')).toBeNull();
    expect(pode(null, 'painel.ver')).toBe(false);
    expect(ehPessoa(null)).toBe(false);
  });
});

describe('menu por permissao', () => {
  it('podeVerRota usa a permissao da tela; rota sem linha so acesso total', () => {
    expect(podeVerRota(TECNICO, '/painel/rede')).toBe(true);
    expect(podeVerRota(TECNICO, '/cobranca')).toBe(false);
    expect(podeVerRota(TECNICO, '/rota-nova')).toBe(false);
    expect(podeVerRota(EU_BACKEND_ANTIGO, '/rota-nova')).toBe(true);
    expect(podeVerRota(null, '/painel')).toBe(false);
  });
});

describe('papel', () => {
  it('rotulo com acento, catalogo para papel desconhecido, id como ultimo recurso', () => {
    expect(rotuloPapel('tecnico_campo')).toBe('Técnico de campo');
    expect(rotuloPapel('novo', { papeis: [{ id: 'novo', nome: 'Papel Novo' }] })).toBe('Papel Novo');
    expect(rotuloPapel('xyz')).toBe('xyz');
    expect(rotuloPapel(null)).toBe('Sem papel');
  });

  it('tom diz o tamanho do acesso', () => {
    expect(tomPapel({ papeis: ['dono'] })).toBe('total');
    expect(tomPapel({ papeis: ['tecnico_campo'], acesso_total: true })).toBe('total');
    expect(tomPapel({ papeis: ['socio_pop'] })).toBe('leitura');
    expect(tomPapel({ papeis: ['tecnico_campo'] })).toBe('limitado');
    expect(tomPapel({ papeis: [], emergencia: true })).toBe('emergencia');
    expect(tomPapel()).toBe('limitado');
  });

  it('papel principal poe acesso total na frente', () => {
    expect(papelPrincipal(['tecnico_campo', 'administrador'])).toBe('administrador');
    expect(papelPrincipal(['socio_pop'])).toBe('socio_pop');
    expect(papelPrincipal()).toBeNull();
  });
});

describe('formulario de usuario -> corpo da API', () => {
  it('papeis limitados nao incluem acesso total; preset devolve a lista', () => {
    expect(papeisLimitados(CATALOGO).map(p => p.id)).toEqual(['tecnico_campo', 'socio_pop']);
    expect(permissoesDoPapel(CATALOGO, 'administrador')).toEqual([]);
    expect(permissoesDoPapel(CATALOGO, 'socio_pop')).toEqual(['painel.ver', 'clientes.ver', 'rede.ver']);
    expect(papeisLimitados(null)).toEqual([]);
  });

  it('ajustes: a mais vira extras, a menos vira negadas', () => {
    expect(ajustesDoPapel(['a', 'b'], ['b', 'c'])).toEqual({ extras: ['c'], negadas: ['a'] });
  });

  it('limites visiveis: so os conhecidos, de permissao marcada', () => {
    expect(limitesVisiveis(CATALOGO, ['baixar'])).toEqual(['baixar.retroativo_dias']);
    expect(limitesVisiveis(CATALOGO, ['rede.ver'])).toEqual([]);
    expect(rotuloLimite('baixar.retroativo_dias')).toMatch(/Baixa retroativa/);
    expect(rotuloLimite('x.y')).toBe('x.y');
  });

  it('ACESSO TOTAL manda so acesso_total:true (o backend zera ajustes)', () => {
    const form = { ...formInicial(null, CATALOGO), login: 'Pedro', nome: ' Pedro ', telefone: '(82) 99999-0000', acessoTotal: true };
    expect(validarForm(form, { criando: true })).toMatch(/Login/); // maiuscula nao passa
    form.login = 'pedro';
    expect(validarForm(form, { criando: true })).toBeNull();
    expect(montarCorpoUsuario(form, CATALOGO, { criando: true })).toEqual({
      login: 'pedro', nome: 'Pedro', telefone: '82999990000', acesso_total: true,
    });
  });

  it('ACESSO LIMITADO manda papel + extras/negadas + pops + limites visiveis', () => {
    const form = {
      ...formInicial(null, CATALOGO),
      login: 'joao', nome: 'João',
      papel: 'tecnico_campo',
      marcadas: ['painel.ver', 'clientes.ver', 'rede.ver', 'baixar', 'cliente.cadastrar', 'rede.reset_onu', 'atendimento.ver'],
      todosPops: false, pops: ['OURO'],
      limites: { 'baixar.retroativo_dias': '3', 'desconto.max_pct': '9' },
    };
    expect(montarCorpoUsuario(form, CATALOGO, { criando: true })).toEqual({
      login: 'joao', nome: 'João', telefone: null,
      acesso_total: false, papel: 'tecnico_campo',
      extras: ['atendimento.ver'], negadas: ['rede.derrubar_sessao'],
      pops: ['OURO'], limites: { 'baixar.retroativo_dias': 3 },
    });
  });

  it('todos os POPs vira ["*"]; edicao nao manda login', () => {
    const u = { id: 'ana', login: 'ana', nome: 'Ana', papeis: ['socio_pop'], extras: [], negadas: ['rede.ver'], pops: ['*'], limites: {} };
    const form = formInicial(u, CATALOGO);
    expect(form.marcadas).toEqual(['clientes.ver', 'painel.ver']);
    expect(form.todosPops).toBe(true);
    const corpo = montarCorpoUsuario(form, CATALOGO, { criando: false });
    expect(corpo.login).toBeUndefined();
    expect(corpo.pops).toEqual(['*']);
    expect(corpo.negadas).toEqual(['rede.ver']);
  });

  it('papel fora do catalogo: nao adivinha limitados[0]; so nome e telefone vao', () => {
    const u = { id: 'z', login: 'z', nome: 'Zé', telefone: '82911112222', papeis: ['papel_antigo'], extras: [], negadas: [], pops: ['*'] };
    const form = formInicial(u, CATALOGO);
    expect(form.papel).toBe('');
    expect(form.papelForaCatalogo).toBe(true);
    expect(validarForm(form, { criando: false })).toBeNull();
    expect(montarCorpoUsuario(form, CATALOGO, { criando: false })).toEqual({ nome: 'Zé', telefone: '82911112222' });
    // dois papeis limitados tambem e ambiguo
    expect(formInicial({ ...u, papeis: ['tecnico_campo', 'socio_pop'] }, CATALOGO).papelForaCatalogo).toBe(true);
    expect(formInicial({ ...u, papeis: ['socio_pop'] }, CATALOGO).papelForaCatalogo).toBe(false);
  });

  it('editar quem tem acesso total abre com "Acesso total" escolhido', () => {
    const form = formInicial({ id: 'adm', papeis: ['administrador'], acesso_total: true, pops: ['*'] }, CATALOGO);
    expect(form.acessoTotal).toBe(true);
    expect(form.papel).toBe('tecnico_campo');
  });

  it('validacao: nome, papel, POP e limite fora da faixa', () => {
    const ok = { ...formInicial(null, CATALOGO), login: 'abc', nome: 'X' };
    expect(validarForm({ ...ok, nome: ' ' }, { criando: true })).toMatch(/nome/);
    expect(validarForm({ ...ok, papel: '' }, { criando: true })).toMatch(/papel/);
    expect(validarForm({ ...ok, todosPops: false, pops: [] }, { criando: true })).toMatch(/POP/);
    expect(validarForm({ ...ok, limites: { 'baixar.retroativo_dias': '-1' } }, { criando: true })).toMatch(/0 a 3650/);
    expect(validarForm({ ...ok, limites: { 'baixar.retroativo_dias': '' } }, { criando: true })).toBeNull();
    expect(validarForm({ ...ok, login: '' }, { criando: false })).toBeNull();
  });
});

describe('recusa 403 e pedido de permissao', () => {
  const corpo = {
    erro: 'x', codigo: 'precisa_permissao', permissao: 'baixar', alvo: 'cliente_id:77',
    parametros: { retroativo_dias: 5 }, limite: { chave: 'baixar.retroativo_dias', maximo: 0, pedido: 5 }, pedido_possivel: true,
  };

  it('frase em portugues pela descricao do catalogo, com o limite', () => {
    const r = lerRecusa(corpo, CATALOGO);
    expect(r.frase).toBe('Você não tem permissão para dar baixa em mensalidade.');
    expect(r.limite).toMatch(/limite é 0, a ação pediu 5/);
    expect(r.pedivel).toBe(true);
  });

  it('sem catalogo usa o id; sem_permissao nao e pedivel; outro codigo = null', () => {
    expect(lerRecusa(corpo, null).frase).toMatch(/"baixar"/);
    expect(lerRecusa({ codigo: 'sem_permissao', permissao: 'sistema.admin', pedido_possivel: false }).pedivel).toBe(false);
    expect(lerRecusa({ codigo: 'pop_negado' })).toBeNull();
    expect(lerRecusa(null)).toBeNull();
    expect(descricaoPermissao(null)).toBe('esta ação');
  });

  it('o pedido devolve permissao, alvo e parametros que vieram', () => {
    expect(corpoPedido(lerRecusa(corpo, CATALOGO), '  pagou sexta ')).toEqual({
      permissao: 'baixar', alvo: 'cliente_id:77', parametros: { retroativo_dias: 5 }, motivo: 'pagou sexta',
    });
    const semAlvo = lerRecusa({ codigo: 'precisa_permissao', permissao: 'cliente.editar' }, CATALOGO);
    expect(corpoPedido(semAlvo, 'motivo bom')).toEqual({ permissao: 'cliente.editar', motivo: 'motivo bom' });
  });

  it('validade: uma vez, ate um dia (fim do dia BRT), nunca no passado nem alem de 7 dias', () => {
    const agora = Date.parse('2026-12-06T15:00:00Z');
    expect(validadeAprovacao('uma_vez', '', agora)).toEqual({ valor: 'uma_vez' });
    expect(validadeAprovacao('ate', '2026-12-10', agora)).toEqual({ valor: '2026-12-11T02:59:59.000Z' });
    expect(validadeAprovacao('ate', '2026-12-01', agora).erro).toMatch(/depois de agora/);
    expect(validadeAprovacao('ate', '2026-12-14', agora).erro).toMatch(/7 dias/);
    expect(validadeAprovacao('ate', '2026-12-12', agora).valor).toBe('2026-12-13T02:59:59.000Z');
    expect(validadeAprovacao('ate', '', agora).erro).toMatch(/Escolha/);
  });

  it('pedido sem alvo: so "uma vez" ou 24 h; alcance escrito para o aprovador', () => {
    const agora = Date.parse('2026-12-06T15:00:00Z');
    expect(validadeAprovacao('24h', '', agora)).toEqual({ valor: '2026-12-07T14:59:00.000Z' });
    expect(validadeAprovacao('ate', '2026-12-08', agora, { semAlvo: true }).erro).toMatch(/24 horas/);
    expect(pedidoSemAlvo({ alvo: null })).toBe(true);
    expect(pedidoSemAlvo({ alvo: 'cliente_id:7' })).toBe(false);
    expect(textoAlcance({ alvo: null, alcance: 'sem alvo = qualquer' })).toBe('sem alvo = qualquer');
    expect(textoAlcance({ alvo: null })).toBe('sem alvo = qualquer');
    expect(textoAlcance({ alvo: 'cliente_id:7' })).toBe('cliente_id:7');
  });

  it('dia maximo do seletor cabe nos 7 dias', () => {
    // 15:00 BRT: fim do dia 13 passaria de 7 d (13 23:59 > 13 15:00), entao 12
    expect(diaMaximoValidade(Date.parse('2026-12-06T18:00:00Z'))).toBe('2026-12-12');
    // 00:30 BRT do dia 6: 13 00:30 e o teto; fim do dia 12 cabe
    expect(diaMaximoValidade(Date.parse('2026-12-06T03:30:00Z'))).toBe('2026-12-12');
  });

  it('parametros em texto', () => {
    expect(textoParametros({ retroativo_dias: 5 })).toBe('retroativo dias: 5');
    expect(textoParametros(null)).toBe('');
  });
});

describe('auditoria', () => {
  it('data em BRT; invalida vira traco', () => {
    expect(fmtQuando('2026-12-06T17:35:00Z')).toBe('06/12 14:35');
    expect(fmtQuando('x')).toBe('—');
  });

  it('alvo em texto, sem campo vazio', () => {
    expect(textoAlvo({ cliente_id: '77', onu: null })).toBe('cliente id 77');
    expect(textoAlvo('cliente_id:77')).toBe('cliente_id:77');
    expect(textoAlvo(null)).toBe('');
  });

  it('tom do resultado', () => {
    expect(tomResultado({ status_http: 200 })).toBe('ok');
    expect(tomResultado({ resultado: 'ok' })).toBe('ok');
    expect(tomResultado({ status_http: 403 })).toBe('negado');
    expect(tomResultado({ fase: 'negado' })).toBe('negado');
    expect(tomResultado({ resultado: 'recusado', status_http: 401 })).toBe('negado');
    expect(tomResultado({ status_http: 500 })).toBe('falhou');
    expect(tomResultado({ fase: 'intencao' })).toBe('neutro');
  });

  it('URL com um filtro so, limite e cursor', () => {
    expect(urlAuditoria()).toBe('/api/auditoria?limite=50');
    expect(urlAuditoria({ filtro: 'pop', valor: 'OURO', cursor: 'abc' })).toBe('/api/auditoria?pop=OURO&limite=50&cursor=abc');
    expect(urlAuditoria({ filtro: 'acao', valor: '  ' })).toBe('/api/auditoria?limite=50');
  });
});
