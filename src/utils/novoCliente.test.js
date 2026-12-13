import { describe, it, expect } from 'vitest';
import {
  formVazio, ler, escrever, camposAvancados, contarAvancado, rotuloAvancado, documentoValido, formatarDocumento,
  formatarCep, formatarCelular, validarPasso, primeiroPassoInvalido, montarCorpo, assinaturaDoCorpo, novaChave,
  chaveParaEnvio, campoDoForm, passoDoCampo, mapearErros, errosPorCampo, interpretarErro, planosDoPop, rotuloPlano,
  popPadrao, vencimentoPadrao, enderecoDoViaCep, chaveRascunho, gravarRascunho, lerRascunho, limparRascunho,
  formTemDado, resumoRascunho, linhasDoResultado, avisosDoSimular, LINK_APLICAR_SGP, soDigitos,
  normalizarDocumento, limparTodosRascunhos, VALIDADE_RASCUNHO_MS, PREFIXO_RASCUNHO,
  instalacaoVazia, corpoInstalacaoWizard, errosInstalacaoWizard,
} from './novoCliente';

const CPF = '529.982.247-25';
const CNPJ = '11.222.333/0001-81';

function preenchido() {
  let f = formVazio();
  const sets = {
    'quem.nome': 'Maria da Silva', 'quem.cpfcnpj': CPF, 'quem.celular': '(81) 99999-0000', 'quem.email': 'Maria@Ex.com',
    'onde.cep': '50000000', 'onde.logradouro': 'Rua A', 'onde.bairro': 'Centro', 'onde.cidade': 'Recife', 'onde.uf': 'pe', 'onde.pop_id': '1',
    'plano.plano_id': 'p1', 'plano.vencimento_dia': 10,
  };
  for (const [c, v] of Object.entries(sets)) f = escrever(f, c, v);
  return f;
}

function armazem() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, m,
  };
}

describe('formulário', () => {
  it('ler/escrever por caminho, sem mutar', () => {
    const f = formVazio();
    const g = escrever(f, 'quem.avancado.rg', '123');
    expect(ler(g, 'quem.avancado.rg')).toBe('123');
    expect(f.quem.avancado.rg).toBe('');
    expect(ler(g, 'x.y.z')).toBeUndefined();
    expect(escrever({}, 'a', 1)).toEqual({ a: 1 });
  });

  it('nenhum campo do formulário tem nome de segredo (o backend recusaria)', () => {
    const chaves = [];
    const andar = (o, p = '') => Object.entries(o).forEach(([k, v]) => { chaves.push(p + k); if (v && typeof v === 'object') andar(v, `${p}${k}.`); });
    andar(formVazio());
    expect(chaves.filter((k) => /senha|pass|secret|token/i.test(k))).toEqual([]);
  });

  it('Avançado conta campos e preenchidos por passo (PF e PJ diferentes)', () => {
    let f = formVazio();
    expect(contarAvancado('quem', f)).toEqual({ total: 12, preenchidos: 0 });
    f = escrever(f, 'quem.avancado.rg', '1');
    f = escrever(f, 'quem.avancado.mae', 'Ana');
    expect(contarAvancado('quem', f).preenchidos).toBe(2);
    f = escrever(f, 'quem.tipo', 'PJ');
    expect(contarAvancado('quem', f)).toEqual({ total: 6, preenchidos: 0 });
    expect(camposAvancados('plano', f)).toContain('plano.onu_serial');
    f = escrever(f, 'onde.avancado.cobranca_diferente', true);
    expect(contarAvancado('onde', f).preenchidos).toBe(1);
    expect(rotuloAvancado({ total: 11, preenchidos: 0 })).toBe('Avançado · 11 campos');
    expect(rotuloAvancado({ total: 11, preenchidos: 1 })).toBe('Avançado · 11 campos · 1 preenchido');
    expect(rotuloAvancado({ total: 11, preenchidos: 2 })).toBe('Avançado · 11 campos · 2 preenchidos');
  });
});

describe('documento e máscaras (usa src/utils/validadores)', () => {
  it('CPF para PF, CNPJ para PJ', () => {
    expect(documentoValido(CPF, 'PF')).toEqual({ tipo: 'PF', digitos: '52998224725' });
    expect(documentoValido(CPF, 'PJ')).toBeNull();
    expect(documentoValido(CNPJ, 'PJ')).toEqual({ tipo: 'PJ', digitos: '11222333000181' });
    expect(documentoValido('529.982.247-24', 'PF')).toBeNull();
  });
  it('CNPJ alfanumérico (Receita, 07/2026): mantém as letras, em maiúsculo', () => {
    expect(documentoValido('12.abc.345/01de-35', 'PJ')).toEqual({ tipo: 'PJ', digitos: '12ABC34501DE35' });
    expect(documentoValido('12.ABC.345/01DE-36', 'PJ')).toBeNull();
    expect(normalizarDocumento('12.abc.345/01de-35', 'PJ')).toBe('12ABC34501DE35');
    expect(normalizarDocumento('529.982.247-25', 'PF')).toBe('52998224725');
    expect(formatarDocumento('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
    let f = escrever(escrever(preenchido(), 'quem.tipo', 'PJ'), 'quem.cpfcnpj', '12.ABC.345/01DE-35');
    expect(validarPasso('quem', f)['quem.cpfcnpj']).toBeUndefined();
    expect(montarCorpo(f).quem.cpfcnpj).toBe('12ABC34501DE35');
  });

  it('formata documento, CEP e celular', () => {
    expect(formatarDocumento('52998224725')).toBe(CPF);
    expect(formatarDocumento('11222333000181')).toBe(CNPJ);
    expect(formatarDocumento('123')).toBe('123');
    expect(formatarDocumento(null)).toBe('');
    expect(formatarCep('50000123')).toBe('50000-123');
    expect(formatarCep('500')).toBe('500');
    expect(formatarCelular('81999990000')).toBe('(81) 99999-0000');
    expect(formatarCelular('8133330000')).toBe('(81) 3333-0000');
    expect(formatarCelular('123')).toBe('123');
    expect(soDigitos(null)).toBe('');
  });
});

describe('validação por passo', () => {
  it('Quem: obrigatórios, documento, celular, e-mail, avançado', () => {
    const e = validarPasso('quem', formVazio());
    expect(Object.keys(e).sort()).toEqual(['quem.celular', 'quem.cpfcnpj', 'quem.nome']);
    let f = preenchido();
    expect(validarPasso('quem', f)).toEqual({});
    f = escrever(f, 'quem.email', 'x@');
    f = escrever(f, 'quem.celular2', '123');
    f = escrever(f, 'quem.avancado.nascimento', '01/02/2000');
    expect(Object.keys(validarPasso('quem', f)).sort()).toEqual(['quem.avancado.nascimento', 'quem.celular2', 'quem.email']);
    let pj = escrever(preenchido(), 'quem.tipo', 'PJ');
    expect(validarPasso('quem', pj)['quem.cpfcnpj']).toMatch(/CNPJ/);
    pj = escrever(escrever(pj, 'quem.cpfcnpj', CNPJ), 'quem.avancado.responsavel_cpf', '111');
    expect(Object.keys(validarPasso('quem', pj))).toEqual(['quem.avancado.responsavel_cpf']);
  });

  it('Quem: documento que já existe ou bloqueado barra o avanço; cliente existente pula', () => {
    const f = preenchido();
    expect(validarPasso('quem', f, { verificacao: { estado: 'existe' } })['quem.cpfcnpj']).toMatch(/Novo contrato/);
    expect(validarPasso('quem', f, { verificacao: { estado: 'existe', bloqueado: true } })['quem.cpfcnpj']).toMatch(/bloqueado/);
    expect(validarPasso('quem', formVazio(), { existente: true })).toEqual({});
  });

  it('Onde: endereço, POP, lat/long e endereço de cobrança', () => {
    expect(Object.keys(validarPasso('onde', formVazio())).sort()).toEqual(['onde.bairro', 'onde.cep', 'onde.cidade', 'onde.logradouro', 'onde.pop_id']);
    let f = preenchido();
    expect(validarPasso('onde', f)).toEqual({});
    f = escrever(f, 'onde.uf', 'P1');
    f = escrever(f, 'onde.avancado.latitude', '91');
    f = escrever(f, 'onde.avancado.longitude', 'abc');
    f = escrever(f, 'onde.avancado.cobranca_diferente', true);
    const e = validarPasso('onde', f);
    expect(e['onde.uf']).toBeTruthy();
    expect(e['onde.avancado.latitude']).toBeTruthy();
    expect(e['onde.avancado.longitude']).toBeTruthy();
    expect(e['onde.avancado.cobranca.cep']).toBeTruthy();
  });

  it('Plano: plano, dia, lista quando cobrado, login, rede e faixas', () => {
    expect(Object.keys(validarPasso('plano', formVazio())).sort()).toEqual(['plano.plano_id', 'plano.vencimento_dia']);
    let f = preenchido();
    expect(validarPasso('plano', f)).toEqual({});
    f = escrever(f, 'plano.cobrar_pelo_painel', true);
    expect(validarPasso('plano', f)['plano.base_id']).toBeTruthy();
    f = escrever(f, 'plano.base_id', '3');
    f = escrever(f, 'plano.login', 'Maria Silva');
    expect(validarPasso('plano', f)['plano.login']).toMatch(/minúsculas/);
    f = escrever(f, 'plano.login', 'maria.silva');
    expect(validarPasso('plano', f, { loginLivre: false })['plano.login']).toMatch(/em uso/);
    expect(validarPasso('plano', f, { loginLivre: true })).toEqual({});
    const sets = {
      'plano.onu_serial': 'x', 'plano.avancado.ip_fixo': '300.1.1.1', 'plano.avancado.mac': 'zz', 'plano.avancado.cto_porta': '0',
      'plano.avancado.fidelidade_meses': '40', 'plano.avancado.vendedor_comissao_pct': '101', 'plano.avancado.isento_pct': '-1',
      'plano.avancado.tags': 'a,b,c,d,e,f,g,h,i,j,k',
    };
    for (const [c, v] of Object.entries(sets)) f = escrever(f, c, v);
    expect(Object.keys(validarPasso('plano', f)).sort()).toEqual(Object.keys(sets).sort());
  });

  it('primeiro passo inválido', () => {
    expect(primeiroPassoInvalido(formVazio())).toBe(0);
    expect(primeiroPassoInvalido(preenchido())).toBe(-1);
    expect(primeiroPassoInvalido(escrever(preenchido(), 'onde.pop_id', ''))).toBe(1);
  });
});

describe('corpo do pedido', () => {
  it('cliente novo: só dígitos, sem vazios, defaults e sem "instalado" para quem não pode', () => {
    let f = preenchido();
    f = escrever(f, 'quem.avancado.rg', ' 12 ');
    f = escrever(f, 'plano.instalado', true);
    f = escrever(f, 'plano.avancado.tags', 'vip, , rua');
    const c = montarCorpo(f);
    expect(c.quem).toEqual({ tipo: 'PF', nome: 'Maria da Silva', cpfcnpj: '52998224725', celulares: ['81999990000'], emails: ['maria@ex.com'], avancado: { rg: '12' } });
    expect(c.onde).toMatchObject({ cep: '50000000', logradouro: 'Rua A', numero: 'S/N', bairro: 'Centro', cidade: 'Recife', uf: 'PE', pop_id: '1', avancado: {} });
    expect(c.plano).toEqual({ plano_id: 'p1', vencimento_dia: 10, forma_cobranca: 'boleto_pix', cobrar_pelo_painel: false, avancado: { tags: ['vip', 'rua'] } });
    expect(montarCorpo(f, { podeInstalado: true }).plano.instalado).toBe(true);
    expect(JSON.stringify(c)).not.toMatch(/senha|pass|secret|token/i);
  });

  it('cliente existente: sem "quem"; cobrado leva a lista; avançados convertidos', () => {
    let f = preenchido();
    const sets = {
      'plano.cobrar_pelo_painel': true, 'plano.base_id': '3', 'plano.login': ' Maria.S ', 'plano.onu_serial': 'zte1234a',
      'plano.avancado.mac': 'aa:bb:cc:dd:ee:ff', 'plano.avancado.cto_porta': '4', 'plano.avancado.autocobranca': true,
      'onde.avancado.latitude': '-8,05', 'onde.avancado.cobranca_diferente': true, 'onde.avancado.cobranca.cep': '50000-001',
      'onde.avancado.cobranca.logradouro': 'Rua B', 'quem.tipo': 'PJ', 'quem.avancado.responsavel_cpf': CPF, 'quem.avancado.rg': 'some',
    };
    for (const [c, v] of Object.entries(sets)) f = escrever(f, c, v);
    const c = montarCorpo(f, { existente: true });
    expect(c.quem).toBeUndefined();
    expect(c.plano).toMatchObject({ base_id: 3, login: 'maria.s', onu_serial: 'ZTE1234A', avancado: { mac: 'AA:BB:CC:DD:EE:FF', cto_porta: 4, autocobranca: true } });
    expect(c.onde.avancado).toMatchObject({ latitude: -8.05, endereco_cobranca: { cep: '50000001', logradouro: 'Rua B', numero: 'S/N' } });
    const pj = montarCorpo(f);
    expect(pj.quem.avancado).toEqual({ responsavel_cpf: '52998224725' });
  });

  it('assinatura muda quando o corpo muda', () => {
    const a = assinaturaDoCorpo(montarCorpo(preenchido()));
    const b = assinaturaDoCorpo(montarCorpo(escrever(preenchido(), 'onde.numero', '12')));
    expect(a).not.toBe(b);
    expect(assinaturaDoCorpo(montarCorpo(preenchido()))).toBe(a);
  });
});

describe('chave de idempotência', () => {
  it('nasce no formato que o backend aceita', () => {
    expect(novaChave(() => 'abc-123')).toBe('nc-abc-123');
    const sem = novaChave(() => undefined);
    expect(sem).toMatch(/^[A-Za-z0-9_.:-]{8,100}$/);
    expect(novaChave()).toMatch(/^[A-Za-z0-9_.:-]{8,100}$/);
  });
  it('nunca troca sozinha: só nasce quando não existe', () => {
    const gerar = () => 'novo';
    expect(chaveParaEnvio(null, gerar)).toEqual({ chave: 'nc-novo', trocou: true });
    expect(chaveParaEnvio({ chave: 'k1' }, gerar)).toEqual({ chave: 'k1', trocou: false });
    // estado antigo de rascunho com "queimadaCom" tambem nao troca
    expect(chaveParaEnvio({ chave: 'k1', queimadaCom: 'A' }, gerar)).toEqual({ chave: 'k1', trocou: false });
  });
});

describe('erros do servidor → campo e passo', () => {
  it('apelidos e passo de cada campo', () => {
    expect(campoDoForm('quem.celulares')).toBe('quem.celular');
    expect(campoDoForm('quem.emails')).toBe('quem.email');
    expect(campoDoForm('onde.avancado')).toBe('onde.avancado.latitude');
    expect(campoDoForm('onde.avancado.endereco_cobranca.cep')).toBe('onde.avancado.cobranca.cep');
    expect(campoDoForm(undefined)).toBe('');
    expect([passoDoCampo('quem.nome'), passoDoCampo('cliente'), passoDoCampo('onde.cep'), passoDoCampo('plano.login'), passoDoCampo('carne'), passoDoCampo('chave')]).toEqual([0, 0, 1, 2, 2, 3]);
  });

  it('mapeia lista e frase por código', () => {
    const l = mapearErros([
      { campo: 'plano.login', mensagem: 'login ja em uso', codigo: 'login_em_uso' },
      { campo: 'onde.cep', mensagem: 'CEP com 8 digitos' },
      { campo: 'onde.cep', mensagem: 'segundo' },
      { campo: 'x' },
    ]);
    expect(l[0]).toEqual({ campo: 'plano.login', passo: 2, mensagem: 'Este login já está em uso.' });
    expect(l[3].mensagem).toBe('Valor inválido.');
    expect(errosPorCampo(l)).toEqual({ 'plano.login': 'Este login já está em uso.', 'onde.cep': 'CEP com 8 digitos', x: 'Valor inválido.' });
    expect(mapearErros(null)).toEqual([]);
  });

  const erro = (status, corpo) => Object.assign(new Error(corpo?.erro || 'x'), { status, corpo });

  it('interpreta cada resposta de erro', () => {
    expect(interpretarErro(erro(400, { codigo: 'dados_invalidos', erros: [{ campo: 'quem.nome', mensagem: 'nome' }] })).erros[0].passo).toBe(0);
    expect(interpretarErro(erro(400, { codigo: 'carne_antes_instalacao', erros: [{ campo: 'carne', codigo: 'carne_antes_instalacao' }] })).erros[0].mensagem).toMatch(/instalação/);
    expect(interpretarErro(erro(400, { codigo: 'chave_obrigatoria', erro: 'chave' })).erros[0]).toMatchObject({ campo: 'chave', passo: 3 });
    const dup = interpretarErro(erro(409, { codigo: 'documento_duplicado', existentes: [{ cliente_id: 'c1' }], ocultos: 2 }));
    expect(dup).toMatchObject({ tipo: 'duplicado', ocultos: 2, existentes: [{ cliente_id: 'c1' }] });
    expect(interpretarErro(erro(409, { codigo: 'documento_duplicado' })).existentes).toEqual([]);
    expect(interpretarErro(erro(409, { codigo: 'login_em_uso', login: 'a.b' }))).toMatchObject({ tipo: 'login', mensagem: 'O login a.b já está em uso.' });
    expect(interpretarErro(erro(409, { codigo: 'bloqueado_cadastro' })).tipo).toBe('bloqueado');
    expect(interpretarErro(erro(409, { codigo: 'chave_reusada', contrato_id: 'n1' }))).toMatchObject({ tipo: 'chave', contratoId: 'n1' });
    expect(interpretarErro(erro(403, { codigo: 'instalado_requer_acesso_total' })).erros[0].campo).toBe('plano.instalado');
    expect(interpretarErro(erro(403, { codigo: 'pop_negado', erro: 'POP fora do seu acesso' })).erros[0].campo).toBe('onde.pop_id');
    expect(interpretarErro(erro(403, { codigo: 'pop_negado', erro: 'A lista de cobrança do painel é de um POP fora' })).erros[0].campo).toBe('plano.cobrar_pelo_painel');
    expect(interpretarErro(erro(403, { codigo: 'sem_permissao' })).tipo).toBe('permissao');
    expect(interpretarErro(erro(404, {})).tipo).toBe('sumiu');
    expect(interpretarErro(erro(503, {})).tipo).toBe('desligado');
    expect(interpretarErro(new Error('O servidor demorou demais'))).toMatchObject({ tipo: 'rede', mensagem: 'O servidor demorou demais' });
    expect(interpretarErro(erro(500, { erro: 'quebrou' }))).toMatchObject({ tipo: 'servidor', mensagem: 'quebrou' });
    expect(interpretarErro(null).tipo).toBe('rede');
  });
});

describe('listas e defaults inteligentes', () => {
  it('planos do POP: ativos, do POP (ou sem lista), em ordem', () => {
    const planos = [
      { id: 'b', nome: 'Fibra 300', valor_centavos: 9990, pops: ['1'] },
      { id: 'a', nome: 'Cabo 50', valor_centavos: 5000 },
      { id: 'c', nome: 'Velho', ativo: false },
      { id: 'd', nome: 'Outro POP', pops: ['2'] },
      null,
    ];
    expect(planosDoPop(planos, '1').map((p) => p.id)).toEqual(['a', 'b']);
    expect(planosDoPop(null, '1')).toEqual([]);
    expect(rotuloPlano(planos[1])).toMatch(/^Cabo 50 — R\$\s?50,00$/);
    expect(rotuloPlano({ id: 'x' })).toBe('x');
  });
  it('POP do filtro do topo; com Todos, só se houver um POP', () => {
    const pops = [{ id: 1, nome: 'JME-PE' }, { id: 2, nome: 'OURO' }];
    expect(popPadrao(pops, 'JME')).toBe('1');
    expect(popPadrao(pops, 'Todos')).toBe('');
    expect(popPadrao([{ id: 9, nome: 'X' }], 'Todos')).toBe('9');
    expect(popPadrao(null, 'JME')).toBe('');
  });
  it('vencimento: o último usado se ainda vale, senão o primeiro', () => {
    expect(vencimentoPadrao([10, 20, 30], '20')).toBe(20);
    expect(vencimentoPadrao([10, 20, 30], '15')).toBe(10);
    expect(vencimentoPadrao([], null)).toBe(10);
  });
  it('ViaCEP: endereço ou null', () => {
    expect(enderecoDoViaCep({ logradouro: 'Rua X', bairro: 'B', localidade: 'Recife', uf: 'PE' })).toEqual({ logradouro: 'Rua X', bairro: 'B', cidade: 'Recife', uf: 'PE' });
    expect(enderecoDoViaCep({ erro: true })).toBeNull();
    expect(enderecoDoViaCep(null)).toBeNull();
    expect(enderecoDoViaCep({})).toEqual({ logradouro: '', bairro: '', cidade: '', uf: '' });
  });
});

describe('rascunho', () => {
  it('grava, lê e limpa por pessoa', () => {
    const a = armazem();
    const f = preenchido();
    expect(gravarRascunho(a, 'u1', { form: f, passo: 2 }, 1000)).toBe(true);
    expect(chaveRascunho('u1')).toBe('jme_rascunho_novo_cliente:u1');
    expect(chaveRascunho(null)).toBe('jme_rascunho_novo_cliente:anon');
    expect(lerRascunho(a, 'u2', 2000)).toBeNull();
    const r = lerRascunho(a, 'u1', 2000);
    expect(r).toMatchObject({ v: 1, passo: 2, salvo_em: 1000 });
    expect(r.form.quem.nome).toBe('Maria da Silva');
    limparRascunho(a, 'u1');
    expect(lerRascunho(a, 'u1')).toBeNull();
  });
  it('rascunho com mais de 8 h é apagado (pelo salvo_em)', () => {
    const a = armazem();
    gravarRascunho(a, 'u1', { form: preenchido() }, 0);
    expect(lerRascunho(a, 'u1', VALIDADE_RASCUNHO_MS)).not.toBeNull();
    expect(lerRascunho(a, 'u1', VALIDADE_RASCUNHO_MS + 1)).toBeNull();
    expect(a.m.size).toBe(0);
    a.setItem(chaveRascunho('u1'), JSON.stringify({ v: 1, form: formVazio() })); // sem salvo_em
    expect(lerRascunho(a, 'u1')).toBeNull();
  });

  it('limparTodosRascunhos apaga só os rascunhos, de todas as pessoas', () => {
    const a = armazem();
    gravarRascunho(a, 'u1', { form: preenchido() });
    gravarRascunho(a, 'u2', { form: preenchido() });
    a.setItem('jme_token', 't');
    expect(limparTodosRascunhos(a)).toBe(2);
    expect([...a.m.keys()]).toEqual(['jme_token']);
    expect([...a.m.keys()].some((k) => k.startsWith(PREFIXO_RASCUNHO))).toBe(false);
    expect(limparTodosRascunhos({ get length() { throw new Error('x'); } })).toBe(0);
  });

  it('rascunho quebrado ou de outra versão é apagado; armazém que falha não quebra', () => {
    const a = armazem();
    a.setItem(chaveRascunho('u'), '{quebrado');
    expect(lerRascunho(a, 'u')).toBeNull();
    expect(a.m.size).toBe(0);
    a.setItem(chaveRascunho('u'), JSON.stringify({ v: 99, form: formVazio() }));
    expect(lerRascunho(a, 'u')).toBeNull();
    const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(lerRascunho(ruim, 'u')).toBeNull();
    expect(gravarRascunho(ruim, 'u', {})).toBe(false);
    expect(() => limparRascunho(ruim, 'u')).not.toThrow();
  });
  it('formulário intocado não vira rascunho', () => {
    expect(formTemDado(formVazio())).toBe(false);
    expect(formTemDado(escrever(formVazio(), 'quem.nome', 'A'))).toBe(true);
    expect(formTemDado(escrever(formVazio(), 'onde.cep', '5'))).toBe(true);
    expect(formTemDado(escrever(formVazio(), 'plano.plano_id', 'p'))).toBe(true);
    expect(formTemDado(escrever(formVazio(), 'quem.avancado.rg', '1'))).toBe(true);
    expect(formTemDado(null)).toBe(true);
  });
  it('resumo do rascunho diz de quem é', () => {
    expect(resumoRascunho({ form: preenchido() })).toBe('Maria da Silva');
    expect(resumoRascunho({ existente: { nome: 'João' }, form: formVazio() })).toBe('João');
    expect(resumoRascunho({ form: formVazio(), salvo_em: Date.UTC(2026, 11, 6, 15, 0) })).toMatch(/^sem nome · salvo em \d\d\/\d\d às \d\d:\d\d$/);
    expect(resumoRascunho(null)).toBe('sem nome');
  });
});

describe('resultado e avisos', () => {
  it('linhas do resultado: SGP, cobrança bloqueada, reaproveitada, repetido, carnê', () => {
    expect(linhasDoResultado(null)).toEqual([]);
    const r = linhasDoResultado({ status: 'novo', rede: { estado: 'aplicar_no_sgp' }, cobranca: { cliente_id: 'n1' }, repetido: true });
    expect(r.map((l) => l.tom)).toEqual(['info', 'alerta', 'info', 'info']);
    expect(r[1].link.to).toBe(LINK_APLICAR_SGP);
    expect(r[2].texto).toMatch(/depois da instalação/);
    const ativo = linhasDoResultado({ status: 'ativo', rede: { estado: 'radius_pendente' }, cobranca: { cliente_id: 'n1' } });
    expect(ativo.map((l) => l.texto).join(' ')).toMatch(/RADIUS/);
    expect(ativo[1].texto).toBe('Entrou na lista de cobrança do painel.');
    const reap = linhasDoResultado({ status: 'ativo', cobranca: { cliente_id: 'c9', aviso: 'cobranca_existente_reaproveitada' } });
    expect(reap[0].texto).toMatch(/já estava/);
    expect(linhasDoResultado({ status: 'ativo', avisos: ['cobranca_existente_reaproveitada: x'] })[0].texto).toMatch(/já estava/);
  });
  it('avisos do simular em frase da casa, sem o aviso da chave', () => {
    expect(avisosDoSimular([
      'Mande `chave` (uma por wizard) ao criar: clique duplo nao duplica.',
      'Cobrar pelo painel: o cliente entra na lista de cobranca bloqueado ate a instalacao (novo -> ativo).',
      'Ja existe registro desta pessoa na lista de cobranca (c1): ... (cobranca_existente_reaproveitada).',
      'outro',
    ])).toEqual([
      'Cobrar pelo painel: o cliente entra na lista de cobrança bloqueado até a instalação.',
      'A pessoa já está na lista de cobrança: o contrato novo vai apontar para esse registro.',
      'outro',
    ]);
    expect(avisosDoSimular(undefined)).toEqual([]);
  });
});

describe('fatia E4: agendar instalacao no wizard', () => {
  it('corpoInstalacaoWizard: desmarcado = undefined, so marcado = true, com detalhes = objeto', () => {
    const base = instalacaoVazia('2026-12-10');
    expect(corpoInstalacaoWizard(base)).toBeUndefined();
    expect(corpoInstalacaoWizard({ ...base, ativo: true })).toBe(true);
    expect(corpoInstalacaoWizard({ ...base, ativo: true, tecnico: 't1', agendar: true, data: '2026-12-12', janela: 'tarde' }))
      .toEqual({ tecnico_id: 't1', auxiliares: [], data: '2026-12-12', janela: 'tarde' });
    expect(errosInstalacaoWizard({ ...base, ativo: true, agendar: true, tecnico: '' }, { hoje: '2026-12-10' }).tecnico).toBeTruthy();
  });

  it('linhasDoResultado mostra OS criada com link, sobreposicao ou falha sem desfazer cadastro', () => {
    const ok = linhasDoResultado({
      status: 'novo',
      instalacao: {
        ok: true, repetido: false, os: { id: 'os1', numero: 'OS-2026-000010', status: 'agendada' },
        ocorrencia: { id: 'oc1', protocolo: '2026-000010' },
        sobreposicao: [{ usuario_id: 't1', data: '2026-12-12', faixa: 'manha', total: 1, os: [{ numero: 'OS-2026-000009' }], ocultas: 0 }],
      },
    });
    expect(ok[0]).toMatchObject({ tom: 'info', link: { to: '/painel/os?status=todas&os=os1', rotulo: 'Abrir OS' } });
    expect(ok[0].texto).toContain('OS-2026-000010');
    expect(ok[1]).toMatchObject({ tom: 'alerta' });
    const falha = linhasDoResultado({ status: 'novo', instalacao: { ok: false, erro: 'Sem acesso ao POP' } });
    expect(falha[0]).toMatchObject({ tom: 'alerta' });
    expect(falha[0].texto).toMatch(/não saiu.*Sem acesso ao POP/);
  });

  it('interpretarErro trata instalacao_invalida, instalacao_sem_permissao e atendimento_desligado', () => {
    const e = (status, corpo) => Object.assign(new Error('x'), { status, corpo });
    expect(interpretarErro(e(400, { codigo: 'instalacao_invalida', erro: 'data passada' })).erros[0].passo).toBe(3);
    expect(interpretarErro(e(403, { codigo: 'instalacao_sem_permissao' })).mensagem).toMatch(/despacho/);
    expect(interpretarErro(e(503, { codigo: 'atendimento_desligado' })).mensagem).toMatch(/atendimento novo/i);
  });
});
