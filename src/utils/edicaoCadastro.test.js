import { describe, it, expect } from 'vitest';
import {
  numeroDoCampo, novaChaveEdicao,
  formDados, corpoDados, validarDados, linhasDados, documentoMudou, fmtDia,
  formContatos, corpoContatos, validarContatos, linhasContatos, contatoNovo, fmtContato,
  formEndereco, enderecoDoForm, enderecoMudou, validarEndereco, enderecoEmLinha, linhasEndereco,
  formContrato, corpoContrato, validarContrato, linhasContrato, tagsDoTexto,
  formFinanceiro, corpoFinanceiro, opcoesVencimento, linhasFinanceiro, linhasMudanca, rotuloForma,
  formServico, corpoServico, validarServico, linhasServico,
  regraBloco, NOTA_SGP, diferencasLinhas, mesclarForm, mudancaMantida, normFolha, mesclarContrato, mesclarEndereco, marcarContrato, lerErroEdicao, avisosDaEdicao, carnesDaOferta, clienteCancelarParcelas,
  formAnotacao, validarAnotacao, corpoAnotacao, textoAlerta, autoriaAnotacao, rotuloTipoAnotacao,
} from './edicaoCadastro';

// Intl poe espaco fino/sem quebra no "R$ 99,90": compara com espaco comum.
const esp = (t) => String(t).replace(/\s/g, ' ');
const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const CLIENTE = {
  id: '55', versao: 4, nome: 'Ana Souza', tipo: 'PF', cpfcnpj: '52998224725', nome_social: null, rg: '123', profissao: 'Professora',
  registro_editavel: true,
  contatos_lista: [
    { tipo: 'celular', valor: '81999990000', nome: null, avisos: ['os', 'cobranca'] },
    { tipo: 'email', valor: 'ana@x.com', nome: 'trabalho', avisos: ['pagamento'] },
  ],
  endereco: { cep: '50000000', logradouro: 'Rua A', numero: '12', complemento: null, bairro: 'Centro', cidade: 'Recife', uf: 'PE' },
};

describe('pecas comuns', () => {
  it('numeroDoCampo: vazio = null, virgula decimal, lixo = NaN', () => {
    expect(numeroDoCampo('')).toBeNull();
    expect(numeroDoCampo(' 1.234,50 ')).toBe(1234.5);
    expect(numeroDoCampo('-8.05')).toBe(-8.05);
    expect(Number.isNaN(numeroDoCampo('abc'))).toBe(true);
  });
  it('novaChaveEdicao: uuid com prefixo; sem crypto, ainda unica e valida', () => {
    expect(novaChaveEdicao(() => 'u-1')).toBe('ed-u-1');
    const k = novaChaveEdicao(() => undefined);
    expect(k).toMatch(/^ed-[A-Za-z0-9_.:-]{8,}$/);
  });
  it('fmtDia', () => {
    expect(fmtDia('2026-12-06')).toBe('06/12/2026');
    expect(fmtDia('x')).toBe('x');
  });
});

describe('bloco Dados', () => {
  it('sem mudanca = corpo vazio (o formulario normaliza igual ao registro)', () => {
    expect(corpoDados(formDados(CLIENTE), CLIENTE)).toEqual({});
  });
  it('so o que mudou; texto apagado vira null', () => {
    const f = { ...formDados(CLIENTE), nome: ' Ana Souza Lima ', rg: '' };
    expect(corpoDados(f, CLIENTE)).toEqual({ nome: 'Ana Souza Lima', rg: null });
  });
  it('CPF so vai no corpo com acesso total', () => {
    const f = { ...formDados(CLIENTE), cpfcnpj: '111.444.777-35' };
    expect(documentoMudou(f, CLIENTE)).toBe(true);
    expect(corpoDados(f, CLIENTE)).toEqual({});
    expect(corpoDados(f, CLIENTE, { acessoTotal: true })).toEqual({ cpfcnpj: '11144477735' });
  });
  it('PJ manda o bloco pj inteiro quando muda; CPF do responsavel so digitos', () => {
    const pj = { ...CLIENTE, tipo: 'PJ', cpfcnpj: '11222333000181', pj: { nome_fantasia: 'Loja' } };
    const f = formDados(pj);
    f.pj.responsavel_cpf = '529.982.247-25';
    expect(corpoDados(f, pj)).toEqual({
      pj: { nome_fantasia: 'Loja', responsavel_nome: null, inscricao_estadual: null, inscricao_municipal: null, responsavel_cpf: '52998224725' },
    });
  });
  it('validar: nome curto, CPF invalido, tipo trocado sem documento, CPF do responsavel', () => {
    expect(validarDados({ ...formDados(CLIENTE), nome: 'A' }, CLIENTE).nome).toBeTruthy();
    expect(validarDados({ ...formDados(CLIENTE), cpfcnpj: '111.111.111-12' }, CLIENTE).cpfcnpj).toMatch(/CPF inválido/);
    expect(validarDados({ ...formDados(CLIENTE), tipo: 'PJ' }, CLIENTE).cpfcnpj).toMatch(/pede CNPJ/);
    expect(validarDados({ ...formDados(CLIENTE), tipo: 'PJ', cpfcnpj: '11.222.333/0001-81' }, CLIENTE)).toEqual({});
    const f = { ...formDados({ ...CLIENTE, tipo: 'PJ' }), tipo: 'PJ', pj: { responsavel_cpf: '123' } };
    expect(validarDados(f, { ...CLIENTE, tipo: 'PJ' })['pj.responsavel_cpf']).toBeTruthy();
    expect(validarDados({ ...formDados(CLIENTE), nascimento: '06/12' }, CLIENTE).nascimento).toBeTruthy();
  });
  it('linhas: basico + avancado marcado; PJ ganha as linhas da empresa', () => {
    const l = linhasDados(CLIENTE);
    expect(l.find((x) => x.chave === 'cpfcnpj').valor).toBe('529.982.247-25');
    expect(l.find((x) => x.chave === 'profissao')).toMatchObject({ valor: 'Professora', avancado: true });
    expect(linhasDados({ ...CLIENTE, tipo: 'PJ', pj: { responsavel_cpf: '52998224725' } }).find((x) => x.chave === 'pj.responsavel_cpf').valor).toBe('529.982.247-25');
    expect(linhasDados({ ...CLIENTE, nascimento: '1990-02-03' }).find((x) => x.chave === 'nascimento').valor).toBe('03/02/1990');
  });
});

describe('bloco Contatos', () => {
  it('form com mascara; sem mudanca = vazio; avisos na ordem do backend', () => {
    const f = formContatos(CLIENTE);
    expect(f[0]).toEqual({ tipo: 'celular', valor: '(81) 99999-0000', nome: '', avisos: ['cobranca', 'os'] });
    expect(corpoContatos(f, CLIENTE)).toEqual({});
  });
  it('lista inteira quando muda (telefone so digitos, e-mail minusculo)', () => {
    const f = [...formContatos(CLIENTE), { ...contatoNovo(), tipo: 'whatsapp', valor: '(81) 98888-1111', avisos: ['cobranca'] }];
    f[1] = { ...f[1], valor: ' ANA@X.COM ' };
    expect(corpoContatos(f, CLIENTE).contatos).toEqual([
      { tipo: 'celular', valor: '81999990000', nome: null, avisos: ['cobranca', 'os'] },
      { tipo: 'email', valor: 'ana@x.com', nome: 'trabalho', avisos: ['pagamento'] },
      { tipo: 'whatsapp', valor: '81988881111', nome: null, avisos: ['cobranca'] },
    ]);
  });
  it('tipo desconhecido vira outro; lista ausente = vazia', () => {
    expect(formContatos({ contatos_lista: [{ tipo: 'pombo', valor: '8199999', avisos: 'x' }] })[0]).toMatchObject({ tipo: 'outro', avisos: [] });
    expect(formContatos({})).toEqual([]);
  });
  it('validar: telefone curto, e-mail ruim, repetido, mais de 20', () => {
    const e = validarContatos([
      { tipo: 'celular', valor: '9999', avisos: [] },
      { tipo: 'email', valor: 'x@', avisos: [] },
      { tipo: 'celular', valor: '81999990000', avisos: [] },
      { tipo: 'whatsapp', valor: '(81) 99999-0000', avisos: [] },
    ]);
    expect(e['contatos.0.valor']).toBeTruthy();
    expect(e['contatos.1.valor']).toBeTruthy();
    expect(e['contatos.2.valor']).toBeUndefined();
    expect(e['contatos.3.valor']).toMatch(/repetido/);
    expect(validarContatos(Array.from({ length: 21 }, (_, i) => ({ tipo: 'fixo', valor: `81300000${String(i).padStart(2, '0')}`, avisos: [] }))).contatos).toBeTruthy();
    expect(validarContatos(null)).toEqual({});
  });
  it('linhas de leitura trazem os avisos em texto', () => {
    const l = linhasContatos(CLIENTE);
    expect(l[0]).toMatchObject({ rotulo: 'Celular', valor: '(81) 99999-0000', avisos: ['Cobrança', 'Ordem de serviço'] });
    expect(l[1].rotulo).toBe('E-mail · trabalho');
    expect(fmtContato({ tipo: 'email', valor: 'a@b.c' })).toBe('a@b.c');
  });
});

describe('Endereco', () => {
  it('form e volta: sem mudanca, mesma coisa; S/N e UF maiuscula', () => {
    expect(enderecoMudou(formEndereco(CLIENTE.endereco), CLIENTE.endereco)).toBe(false);
    const f = { ...formEndereco(CLIENTE.endereco), numero: '', uf: 'pe', latitude: '-8,05' };
    expect(enderecoDoForm(f)).toMatchObject({ cep: '50000000', numero: 'S/N', uf: 'PE', latitude: -8.05, longitude: null });
    expect(enderecoMudou(f, CLIENTE.endereco)).toBe(true);
    expect(formEndereco(null).cep).toBe('');
  });
  it('validar com o prefixo do backend', () => {
    const e = validarEndereco({ ...formEndereco({}), uf: 'P', latitude: '200', longitude: 'x' }, 'endereco');
    expect(Object.keys(e).sort()).toEqual(['endereco.bairro', 'endereco.cep', 'endereco.cidade', 'endereco.latitude', 'endereco.logradouro', 'endereco.longitude', 'endereco.uf']);
    expect(validarEndereco(formEndereco(CLIENTE.endereco), 'endereco')).toEqual({});
  });
  it('em linha e linhas', () => {
    expect(enderecoEmLinha(CLIENTE.endereco)).toBe('Rua A, 12 - Centro - Recife/PE - CEP 50000-000');
    expect(enderecoEmLinha(null)).toBe('—');
    expect(enderecoEmLinha({ logradouro: 'Rua B', complemento: 'ap 3' })).toBe('Rua B, S/N ap 3');
    expect(linhasEndereco({ ...CLIENTE.endereco, referencia: 'perto da praça' }).find((l) => l.chave === 'referencia').valor).toBe('perto da praça');
  });
});

describe('bloco Contrato', () => {
  const K = {
    id: '101', versao: 3, autoridade_registro: 'nosso', endereco_instalacao: CLIENTE.endereco, endereco_cobranca: null,
    tags: ['vip'], fidelidade: { inicio: '2026-01-01', fim: null, meses: 12, multa: 150 }, vendedor: { nome: 'Rui', comissao_pct: 5 },
    sms_desativado: false, observacao: null, midia: 'Instagram',
  };
  it('sem mudanca = vazio', () => {
    expect(corpoContrato(formContrato(K), K)).toEqual({});
  });
  it('cobranca diferente liga e desliga; tags, fidelidade, vendedor, SMS', () => {
    const f = formContrato(K);
    f.cobranca_diferente = true;
    f.cobranca = { ...formEndereco(CLIENTE.endereco), numero: '99' };
    f.tags = 'vip, nova ,vip';
    f.fidelidade = { inicio: '', fim: '', meses: '', multa: '' };
    f.vendedor = { nome: '', comissao_pct: '' };
    f.sms_desativado = true;
    const c = corpoContrato(f, K);
    expect(c.endereco_cobranca.numero).toBe('99');
    expect(c.tags).toEqual(['vip', 'nova']);
    expect(c.fidelidade).toBeNull();
    expect(c.vendedor).toBeNull();
    expect(c.sms_desativado).toBe(true);
    const comCob = { ...K, endereco_cobranca: CLIENTE.endereco };
    expect(corpoContrato({ ...formContrato(comCob), cobranca_diferente: false }, comCob)).toEqual({ endereco_cobranca: null });
  });
  it('endereco de instalacao so vai quando muda', () => {
    const f = formContrato(K);
    f.instalacao = { ...f.instalacao, numero: '13' };
    expect(Object.keys(corpoContrato(f, K))).toEqual(['endereco_instalacao']);
  });
  it('validar', () => {
    const f = formContrato(K);
    f.tags = Array.from({ length: 11 }, (_, i) => `t${i}`).join(',');
    f.fidelidade = { inicio: '2026-05-01', fim: '2026-01-01', meses: '40', multa: '-1' };
    f.vendedor = { nome: '', comissao_pct: '120' };
    f.cobranca_diferente = true;
    f.instalacao = { ...f.instalacao, cep: '1' };
    const e = validarContrato(f, K);
    expect(Object.keys(e).sort()).toEqual(expect.arrayContaining([
      'tags', 'fidelidade.meses', 'fidelidade.multa', 'fidelidade.fim', 'vendedor.comissao_pct', 'vendedor.nome', 'endereco_instalacao.cep', 'endereco_cobranca.cep',
    ]));
    expect(validarContrato(formContrato(K), K)).toEqual({});
  });
  it('linhas e tags', () => {
    const l = linhasContrato(K);
    expect(l.find((x) => x.chave === 'endereco_cobranca').valor).toBe('O mesmo da instalação');
    expect(esp(l.find((x) => x.chave === 'fidelidade').valor)).toBe('12 meses · de 01/01/2026 · multa R$ 150,00');
    expect(l.find((x) => x.chave === 'vendedor').valor).toBe('Rui · 5%');
    expect(linhasContrato({}).find((x) => x.chave === 'vendedor').valor).toBe('—');
    expect(tagsDoTexto(' a, ,b,a')).toEqual(['a', 'b']);
  });
});

describe('bloco Plano e cobranca', () => {
  const K = { vencimento_dia: 10, forma_cobranca: 'boleto_pix', plano_id: 7, plano_nome: 'Fibra 300', valor_centavos: 9990 };
  it('so o que mudou', () => {
    expect(corpoFinanceiro(formFinanceiro(K), K)).toEqual({});
    expect(corpoFinanceiro({ vencimento_dia: 20, forma_cobranca: 'pix', plano_id: '8' }, K)).toEqual({ vencimento_dia: 20, forma_cobranca: 'pix', plano_id: '8' });
  });
  it('dias oferecidos incluem o de hoje do contrato', () => {
    expect(opcoesVencimento(5)).toEqual([5, 10, 20, 30]);
    expect(opcoesVencimento(null)).toEqual([10, 20, 30]);
  });
  it('linhas e mudancas em frase (ids internos ficam de fora)', () => {
    expect(esp(linhasFinanceiro(K)[0].valor)).toBe('Fibra 300');
    // A4: o valor tem linha propria (verde) e some sem financeiro.ver.
    expect(esp(linhasFinanceiro(K).find((l) => l.chave === 'valor_tabela').valor)).toBe('R$ 99,90');
    expect(linhasFinanceiro(K, { verDinheiro: false }).map((l) => l.chave)).toEqual(['plano', 'vencimento_dia', 'forma_cobranca', 'excecoes']);
    expect(linhasFinanceiro({})[1].valor).toBe('—');
    expect(rotuloForma('pix')).toBe('PIX');
    expect(linhasMudanca([
      { campo: 'vencimento_dia', antes: 10, depois: 20 },
      { campo: 'plano_id', antes: '7', depois: '8' },
      { campo: 'valor_centavos', antes: 9990, depois: 12990 },
      { campo: 'forma_cobranca', antes: null, depois: 'pix' },
    ]).map((m) => ({ ...m, antes: esp(m.antes), depois: esp(m.depois) }))).toEqual([
      { rotulo: 'Vencimento', antes: 'dia 10', depois: 'dia 20' },
      { rotulo: 'Valor de tabela', antes: 'R$ 99,90', depois: 'R$ 129,90' },
      { rotulo: 'Forma de cobrança', antes: 'vazio', depois: 'PIX' },
    ]);
    expect(linhasMudanca(null)).toEqual([]);
  });
});

describe('bloco Servico', () => {
  const S = { id: 's1', versao: 2, login: 'Ana.Souza', login_min: 'ana.souza', mac: null, onu: { serial: 'ZTEG1234ABCD' }, cto: 'CTO-3', cto_porta: 4 };
  it('form le login_min e o serial da ONU', () => {
    expect(formServico(S)).toEqual({ login: 'ana.souza', mac: '', ip_fixo: '', onu_serial: 'ZTEG1234ABCD', cto: 'CTO-3', cto_porta: '4' });
    expect(formServico({ login: 'X.Y' }).login).toBe('x.y');
  });
  it('rede so com servico.rede_editar; CTO so com cliente.editar', () => {
    const f = { ...formServico(S), login: 'ana.nova', mac: 'aa-bb-cc-dd-ee-ff', cto_porta: '9' };
    expect(corpoServico(f, S, { podeRede: true })).toEqual({ login: 'ana.nova', mac: 'AA:BB:CC:DD:EE:FF' });
    expect(corpoServico(f, S, { podeCto: true })).toEqual({ cto_porta: 9 });
    expect(corpoServico({ ...formServico(S), onu_serial: '' }, S, { podeRede: true })).toEqual({ onu_serial: null });
    expect(corpoServico({ ...formServico(S), login: '' }, S, { podeRede: true })).toEqual({});
  });
  it('validar', () => {
    const e = validarServico({ login: 'A', mac: 'zz', ip_fixo: '300.1.1.1', onu_serial: 'x', cto: '', cto_porta: '999' }, { podeRede: true, podeCto: true });
    expect(Object.keys(e).sort()).toEqual(['cto_porta', 'ip_fixo', 'login', 'mac', 'onu_serial']);
    expect(validarServico(formServico(S), { podeRede: true, podeCto: true })).toEqual({});
  });
  it('linhas', () => {
    expect(linhasServico(S).find((l) => l.chave === 'login')).toMatchObject({ valor: 'ana.souza', mono: true });
  });
});

describe('regraBloco', () => {
  const pode = (lista) => (p) => lista.includes(p);
  it('cliente do SGP: leitura com nota; sem cliente.editar: sem botao, sem nota', () => {
    expect(regraBloco('dados', { cliente: { registro_editavel: false } })).toEqual({ editavel: false, nota: NOTA_SGP });
    expect(regraBloco('contatos', { cliente: { registro_editavel: true }, pode: pode([]) })).toEqual({ editavel: false, nota: null });
    expect(regraBloco('endereco', { cliente: {}, pode: pode(['cliente.editar']) }).editavel).toBe(true);
  });
  it('contrato do SGP trava contrato, financeiro e servico', () => {
    for (const b of ['contrato', 'financeiro', 'servico']) expect(regraBloco(b, { contrato: { autoridade_registro: 'sgp' } }).nota).toBe(NOTA_SGP);
  });
  it('financeiro pede contrato.financeiro; cancelado fica em leitura', () => {
    const k = { autoridade_registro: 'nosso' };
    expect(regraBloco('financeiro', { contrato: k, pode: pode(['cliente.editar']) }).editavel).toBe(false);
    expect(regraBloco('financeiro', { contrato: k, pode: pode(['contrato.financeiro']) }).editavel).toBe(true);
    expect(regraBloco('financeiro', { contrato: { ...k, status: 'cancelado' } }).nota).toMatch(/cancelado/);
    expect(regraBloco('contrato', { contrato: k, pode: pode([]) }).editavel).toBe(false);
  });
  it('servico: rede OU cadastro abre; inativo fica em leitura', () => {
    const k = { autoridade_registro: 'nosso' };
    expect(regraBloco('servico', { contrato: k, servico: {}, pode: pode(['servico.rede_editar']) }).editavel).toBe(true);
    expect(regraBloco('servico', { contrato: k, servico: { ativo: false } }).nota).toMatch(/inativo/);
    expect(regraBloco('outro', {})).toEqual({ editavel: false, nota: null });
  });
});

describe('diferencasLinhas', () => {
  it('so as linhas que mudaram, com antes e agora', () => {
    expect(diferencasLinhas(linhasDados(CLIENTE), linhasDados({ ...CLIENTE, nome: 'Ana S.' }))).toEqual([{ rotulo: 'Nome', antes: 'Ana Souza', agora: 'Ana S.', campo: 'nome' }]);
    expect(diferencasLinhas(undefined, undefined)).toEqual([]);
  });
  it('revisao #47: todo subcampo do endereco entra (a linha unica nao), com o caminho do formulario', () => {
    const k = { endereco_instalacao: CLIENTE.endereco };
    const d = diferencasLinhas(linhasContrato(k), linhasContrato({ endereco_instalacao: { ...CLIENTE.endereco, referencia: 'perto da praça' } }));
    expect(d).toEqual([{ rotulo: 'Instalação · Ponto de referência', antes: '—', agora: 'perto da praça', campo: 'instalacao.referencia' }]);
    const c = diferencasLinhas(linhasEndereco(CLIENTE.endereco), linhasEndereco({ ...CLIENTE.endereco, latitude: -8.05 }));
    expect(c).toEqual([{ rotulo: 'Latitude', antes: '—', agora: '-8.05', campo: 'latitude' }]);
    expect(diferencasLinhas(linhasContrato(k), linhasContrato({ ...k, endereco_cobranca: CLIENTE.endereco })).map((x) => x.campo))
      .toEqual(expect.arrayContaining(['cobranca_diferente', 'cobranca.cep']));
    expect(diferencasLinhas(linhasFinanceiro({ plano_nome: 'A' }), linhasFinanceiro({ plano_nome: 'B' }))[0].campo).toBe('plano_id');
  });
  it('leitura esconde os subcampos ocultos (a linha unica ja diz)', () => {
    const l = linhasEndereco(CLIENTE.endereco);
    expect(l.find((x) => x.chave === 'cep')).toMatchObject({ oculta: true });
    expect(l.find((x) => x.chave === 'referencia')).toMatchObject({ avancado: true });
    expect(l.find((x) => x.chave === 'linha')).toMatchObject({ soLeitura: true });
  });
});

describe('mesclarForm (409 versao, three-way)', () => {
  it('outra pessoa mudou o RG, eu mudei o nome: RG novo fica, o corpo so leva o nome', () => {
    const visto = formDados({ ...CLIENTE, rg: '123' });
    const atual = formDados({ ...CLIENTE, rg: '999', versao: 5 });
    const meu = { ...visto, nome: 'Ana Lima' };
    const junto = mesclarForm(meu, visto, atual);
    expect(junto).toMatchObject({ nome: 'Ana Lima', rg: '999' });
    expect(corpoDados(junto, { ...CLIENTE, rg: '999' })).toEqual({ nome: 'Ana Lima' });
    expect(mudancaMantida(junto, atual, 'rg')).toBe(true);
  });
  it('mesmo campo dos dois lados: vale o meu; endereco e UMA folha (nunca misturado); lista e uma folha so', () => {
    const visto = formContrato({ endereco_instalacao: CLIENTE.endereco, tags: ['a'] });
    const atual = formContrato({ endereco_instalacao: { ...CLIENTE.endereco, referencia: 'praça' }, tags: ['a', 'b'] });
    const meu = { ...visto, instalacao: { ...visto.instalacao, numero: '13' }, tags: 'a, c' };
    const { form: junto } = mesclarContrato(meu, visto, atual);
    expect(junto.instalacao).toMatchObject({ numero: '13', referencia: '' });
    expect(junto.tags).toBe('a, c');
    expect(mudancaMantida(junto, atual, 'tags')).toBe(false);
    expect(mudancaMantida(junto, atual, 'instalacao.referencia')).toBe(false);
    // so o outro mexeu no endereco: vem o dele inteiro
    expect(mesclarContrato({ ...visto, tags: 'z' }, visto, atual).form.instalacao.referencia).toBe('praça');
    expect(mesclarForm([1], [1], [2])).toEqual([2]);
    expect(mesclarForm([3], [1], [2])).toEqual([3]);
  });
});

describe('revisao 2 do PR #47', () => {
  it('"meu x visto" compara normalizado: espaco, mascara e tags nao contam como mudanca minha', () => {
    const visto = formContrato({ endereco_instalacao: CLIENTE.endereco, tags: ['a', 'b'], observacao: 'x' });
    const atual = formContrato({ endereco_instalacao: { ...CLIENTE.endereco, numero: '99' }, tags: ['c'], observacao: 'y' });
    const meu = { ...visto, instalacao: { ...visto.instalacao, cep: '50000000', bairro: ' Centro ' }, tags: ' a ,b, a', observacao: ' x ' };
    const { form } = mesclarContrato(meu, visto, atual);
    expect(form.instalacao.numero).toBe('99');
    expect(form.tags).toBe('c');
    expect(form.observacao).toBe('y');
    expect(normFolha('x.cep', '50000-000')).toBe('50000000');
    expect(normFolha('cto_porta', ' 4 ')).toBe(4);
    expect(normFolha('mac', 'aa-bb')).toBe('AA:BB');
    expect(normFolha('login', ' Ana ')).toBe('ana');
    expect(normFolha('numero', '')).toBe('S/N');
    expect(normFolha('uf', 'pe')).toBe('PE');
    expect(normFolha('a', null)).toBe('');
    expect(normFolha('a', true)).toBe(true);
    expect(normFolha('a', [1])).toBe('[1]');
  });
  it('endereco do cliente: o endereco inteiro e uma folha', () => {
    const visto = formEndereco(CLIENTE.endereco);
    const atual = formEndereco({ ...CLIENTE.endereco, referencia: 'praça' });
    expect(mesclarEndereco({ ...visto, numero: '13' }, visto, atual).form).toMatchObject({ numero: '13', referencia: '' });
    expect(mesclarEndereco(visto, visto, atual).form.referencia).toBe('praça');
  });
  it('cobranca: caso A reabre com aviso; caso B marca "removido"', () => {
    const k = { endereco_instalacao: CLIENTE.endereco, endereco_cobranca: CLIENTE.endereco };
    const visto = formContrato(k);
    const semCob = formContrato({ ...k, endereco_cobranca: null });
    const a = mesclarContrato({ ...visto, cobranca: { ...visto.cobranca, numero: '7' } }, visto, semCob);
    expect(a.form.cobranca_diferente).toBe(true);
    expect(a.form.cobranca.numero).toBe('7');
    expect(a.aviso).toMatch(/deixei ligado/);
    const outro = formContrato({ ...k, endereco_cobranca: { ...CLIENTE.endereco, numero: '90' } });
    const b = mesclarContrato({ ...visto, cobranca_diferente: false }, visto, outro);
    expect(b.form.cobranca_diferente).toBe(false);
    expect(b.aviso).toMatch(/será removido/);
    expect(marcarContrato({ campo: 'cobranca.numero' }, b.form, outro)).toBe('removido');
    expect(marcarContrato({ campo: 'tags' }, b.form, outro)).toBe('mantido');
    expect(mesclarContrato(visto, visto, visto).aviso).toBeNull();
  });
  it('fidelidade e vendedor: uma linha por pedaco no 409', () => {
    const k = { fidelidade: { meses: 12, multa: 100 }, vendedor: { nome: 'Rui', comissao_pct: 5 } };
    const d = diferencasLinhas(linhasContrato(k), linhasContrato({ fidelidade: { meses: 12, multa: 150 }, vendedor: { nome: 'Rui', comissao_pct: 7 } }));
    expect(d.map((x) => x.campo)).toEqual(['fidelidade.multa', 'vendedor.comissao_pct']);
  });
  it('validarDados e validarContrato so do que mudou', () => {
    const torto = { ...CLIENTE, nome: 'A', nascimento: '06/12' };
    expect(validarDados(formDados(torto), torto)).toEqual({});
    const k = { endereco_instalacao: CLIENTE.endereco, fidelidade: { meses: 99 }, vendedor: { nome: '', comissao_pct: 500 }, tags: Array.from({ length: 12 }, (_, i) => `t${i}`) };
    expect(validarContrato(formContrato(k), k)).toEqual({});
    expect(validarContrato({ ...formContrato(k), fidelidade: { ...formContrato(k).fidelidade, multa: '-1' } }, k)).toMatchObject({ 'fidelidade.meses': expect.any(String), 'fidelidade.multa': expect.any(String) });
  });
});

describe('validacao so do que mudou (revisao #47)', () => {
  it('endereco de cobranca torto que ninguem mexeu nao barra', () => {
    const k = { endereco_instalacao: CLIENTE.endereco, endereco_cobranca: { logradouro: 'Rua velha' } };
    expect(validarContrato(formContrato(k), k)).toEqual({});
    const f = formContrato(k);
    f.cobranca = { ...f.cobranca, numero: '5' };
    expect(validarContrato(f, k)['endereco_cobranca.cep']).toBeTruthy();
    expect(validarContrato({ ...formContrato({}), cobranca_diferente: true }, {})['endereco_cobranca.cep']).toBeTruthy();
  });
  it('servico: MAC torto antigo nao barra; MAC mudado torto barra', () => {
    const s = { login: 'ana', mac: 'xx' };
    expect(validarServico(formServico(s), { podeRede: true }, s)).toEqual({});
    expect(validarServico({ ...formServico(s), mac: 'yy' }, { podeRede: true }, s).mac).toBeTruthy();
    expect(validarServico({ ...formServico(s), login: 'A' }, { podeRede: true }, s).login).toBeTruthy();
  });
});

describe('lerErroEdicao', () => {
  it('cada 409 com o seu tipo', () => {
    expect(lerErroEdicao(erroHttp(409, { codigo: 'versao', atual: { versao: 5 } }))).toEqual({ tipo: 'versao', atual: { versao: 5 } });
    expect(lerErroEdicao(erroHttp(409, { codigo: 'versao' })).atual).toBeNull();
    const t = lerErroEdicao(erroHttp(409, { codigo: 'confirmar_remocao_telefones', telefones: ['81999990000'] }));
    expect(t).toMatchObject({ tipo: 'telefones', telefones: ['81999990000'] });
    expect(t.texto).toContain('(81) 99999-0000');
    expect(lerErroEdicao(erroHttp(409, { codigo: 'confirmar_mudanca_ciclo', ciclo: { de: '2026-12', para: '2027-01' }, status_atual: 'pago' })))
      .toEqual({ tipo: 'ciclo', ciclo: { de: '2026-12', para: '2027-01' }, statusAtual: 'pago', statusNovo: null });
    expect(lerErroEdicao(erroHttp(409, { codigo: 'chave_reusada' })).tipo).toBe('chave');
    expect(lerErroEdicao(erroHttp(409, { codigo: 'login_em_uso', login: 'ana' })).erros.login).toBe('O login ana já está em uso.');
    expect(lerErroEdicao(erroHttp(409, { codigo: 'login_em_uso' })).erros.login).toBe('Este login já está em uso.');
  });
  it('duplicado, campos, frases conhecidas, 403/404, rede', () => {
    const d = lerErroEdicao(erroHttp(409, { codigo: 'documento_duplicado', existentes: [{ nome: 'Bia' }], ocultos: 1 }));
    expect(d.texto).toBe('Já existe cadastro com este CPF/CNPJ: Bia (1 em POP fora do seu acesso).');
    const c = lerErroEdicao(erroHttp(400, { codigo: 'dados_invalidos', erros: [{ campo: 'nome', mensagem: 'curto' }, { campo: 'nome', mensagem: 'outro' }] }));
    expect(c).toMatchObject({ tipo: 'campos', erros: { nome: 'curto' }, texto: 'Falta corrigir 2 campos.' });
    expect(lerErroEdicao(erroHttp(403, { codigo: 'documento_requer_acesso_total' })).texto).toMatch(/dono ou administrador/);
    expect(lerErroEdicao(erroHttp(409, { codigo: 'registro_do_sgp' })).texto).toMatch(/SGP/);
    expect(lerErroEdicao(erroHttp(400, { codigo: 'documento_alfanumerico_efi_nao_confirmado' })).texto).toMatch(/Efí/);
    expect(lerErroEdicao(erroHttp(403, {})).texto).toMatch(/acesso/);
    expect(lerErroEdicao(erroHttp(404)).texto).toMatch(/não achou/);
    expect(lerErroEdicao(erroHttp(500, { erro: 'Firestore fora' })).texto).toBe('Firestore fora');
    expect(lerErroEdicao(new Error('rede')).tipo).toBe('rede');
  });
});

describe('avisosDaEdicao', () => {
  it('cobranca, telefones, pulados e SGP', () => {
    const a = avisosDaEdicao({
      repetido: true,
      cobranca: {
        atualizados: ['c1'], campos: ['nome', 'nome_normalizado', 'telefones'],
        pulados: [{ pulado: 'ligacao_cobranca_em_revisao' }, { pulado: 'cobranca_de_outro_contrato' }, { pulado: 'esquisito' }],
        telefones: { c1: { removidos: ['81977776666'], mantidos: ['81955554444'] } },
      },
      aplicar_no_sgp: [
        { estado: 'aplicar_no_sgp', mensagem: 'Mude no SGP: No cliente 9 do SGP: nome "Ana".' },
        { estado: 'item_login_atualizado' }, { estado: 'sgp_nao_conhece' },
      ],
    });
    const textos = a.map((x) => x.texto);
    expect(textos[0]).toMatch(/nada foi feito em dobro/);
    expect(textos).toContain('Lista de cobrança atualizada: nome, telefones.');
    expect(textos.some((t) => t.startsWith('Saíram da lista de cobrança: (81) 97777-6666'))).toBe(true);
    expect(textos.some((t) => t.startsWith('Ficaram na lista de cobrança'))).toBe(true);
    expect(a.find((x) => x.texto.startsWith('Ficou como tarefa'))).toMatchObject({ tom: 'alerta', link: '/painel/cadastro?aba=aplicar' });
    expect(textos.some((t) => t.includes('No cliente 9 do SGP: nome "Ana".'))).toBe(true);
    expect(textos.some((t) => t.includes('(esquisito)'))).toBe(true);
    expect(a.find((x) => x.texto.startsWith('A ligação'))).toMatchObject({ tom: 'alerta', link: '/painel/cadastro' });
    expect(a.every((x) => ['info', 'alerta', 'erro'].includes(x.tom))).toBe(true);
  });
  it('previa: futuro e sem link; rede, avisos com codigo e ofertas do carne', () => {
    const a = avisosDaEdicao({
      cobranca: { cliente_id: 'c1', campos: ['dia_vencimento'] },
      aplicar_no_sgp: [{ estado: 'aplicar_no_sgp', mensagem: 'Mude no SGP: dia 20' }],
      rede: { estado: 'sgp' },
      avisos: ['dia_aguarda_carne: x', 'plano_aguarda_carne: y', 'ciclo_mudou: ciclo atual 2026-12 -> 2027-01', 'outra coisa'],
      carne: { oferta: 'substituir_carne', carnes: [] },
      cancelar_parcelas: { oferta: 'cancelar_parcelas_futuras' },
    }, { previa: true });
    const textos = a.map((x) => x.texto);
    expect(textos).toContain('Lista de cobrança vai receber: dia de vencimento.');
    expect(a.find((x) => x.texto.startsWith('Vai virar tarefa'))).toMatchObject({ link: null });
    expect(textos.some((t) => t.includes('dia 20.'))).toBe(true);
    expect(textos).toContain('A velocidade segue a do SGP até o plano ser trocado lá.');
    expect(textos).toContain('Ciclo da cobrança: ciclo atual 2026-12 → 2027-01');
    expect(textos).toContain('outra coisa');
    expect(textos.some((t) => t.includes('carnê Efí ativo: substitua'))).toBe(true);
    expect(textos.some((t) => t.includes('Nada foi cancelado'))).toBe(true);
    expect(textos.some((t) => t.includes('O dia na lista'))).toBe(true);
    expect(textos.some((t) => t.includes('Plano e valor'))).toBe(true);
  });
  it('rede: aplicar, radius pendente, mensagem solta; pulado unico; nada = vazio', () => {
    expect(avisosDaEdicao({ rede: { estado: 'aplicar_no_sgp' } })[0].tom).toBe('alerta');
    expect(avisosDaEdicao({ rede: { estado: 'radius_pendente' } })[0].texto).toMatch(/RADIUS/);
    expect(avisosDaEdicao({ rede: { estado: 'x', mensagem: 'm' } })[0].texto).toBe('m');
    expect(avisosDaEdicao({ rede: { estado: 'x' } })).toEqual([]);
    expect(avisosDaEdicao({ cobranca: { cliente_id: 'c', pulado: 'registro_nao_existe' } })[0].tom).toBe('alerta');
    expect(avisosDaEdicao({ cobranca: { ao_concluir_item: ['senha'], campos: [] } })[0].texto).toMatch(/login novo/);
    expect(avisosDaEdicao(null)).toEqual([]);
  });
});

describe('ofertas do carne', () => {
  const R = {
    cobranca: { cliente_id: 'c1' },
    carne: {
      oferta: 'substituir_carne', motivo: 'troca_vencimento',
      carnes: [{ carne_id: 'k1', simular: { corpo: { motivo: 'troca_vencimento', cliente_id: 'c1', parcelas: 6, dia_vencimento: 20 } } }, { simular: {} }],
    },
    cancelar_parcelas: { oferta: 'cancelar_parcelas_futuras', cancelar: { rota: 'POST /api/efi/cliente/c%201/cancelar-parcelas' } },
  };
  it('carnes com motivo, dia e parcelas para o modal', () => {
    expect(carnesDaOferta(R)).toEqual([{ carneId: 'k1', clienteId: 'c1', motivo: 'troca_vencimento', planoId: '', dia: '20', parcelas: 6, valorCentavos: null, manual: false }]);
    expect(carnesDaOferta({})).toEqual([]);
    expect(carnesDaOferta({ carne: { oferta: 'substituir_carne', motivo: 'troca_plano', carnes: [{ carne_id: 'k', simular: { corpo: { plano_id: 9 } } }] } })[0])
      .toMatchObject({ motivo: 'troca_plano', planoId: '9', dia: '', parcelas: 12, clienteId: null });
  });
  it('cliente do cancelar parcelas sai da rota (ou da cobranca)', () => {
    expect(clienteCancelarParcelas(R)).toBe('c 1');
    expect(clienteCancelarParcelas({ cobranca: { cliente_id: 'c9' }, cancelar_parcelas: { oferta: 'cancelar_parcelas_futuras' } })).toBe('c9');
    expect(clienteCancelarParcelas({ cancelar_parcelas: { oferta: 'cancelar_parcelas_futuras' } })).toBeNull();
    expect(clienteCancelarParcelas({})).toBeNull();
  });
});

describe('anotacoes', () => {
  it('validar e corpo', () => {
    expect(validarAnotacao({ texto: ' a ' }).texto).toBeTruthy();
    expect(validarAnotacao({ texto: 'x'.repeat(1001) }).texto).toBeTruthy();
    expect(validarAnotacao({ texto: 'Cliente pediu visita à tarde' })).toEqual({});
    const f = { ...formAnotacao(), texto: ' Cachorro bravo ', alerta: true };
    expect(corpoAnotacao(f)).toEqual({ texto: 'Cachorro bravo', tipo: 'geral', alerta: true });
    expect(corpoAnotacao({ ...f, alertaFim: '2026-12-31', doContrato: true, tipo: 'ocorrencia' }, { contratoId: 101 }))
      .toEqual({ texto: 'Cachorro bravo', tipo: 'ocorrencia', contrato_id: '101', alerta: { fim: '2026-12-31' } });
    expect(corpoAnotacao({ ...formAnotacao(), texto: 'abc', doContrato: true })).toEqual({ texto: 'abc', tipo: 'geral' });
  });
  it('textos', () => {
    expect(textoAlerta(null)).toBe('');
    expect(textoAlerta({ fim: '2026-12-31' })).toBe('Alerta até 31/12/2026');
    expect(textoAlerta({ inicio: '2026-12-01', fim: null })).toBe('Alerta sem data para acabar');
    expect(autoriaAnotacao({ usuario_nome: 'Dono', criado_em: '2026-12-06T15:00:00Z' })).toBe('Dono · 06/12 12:00');
    expect(rotuloTipoAnotacao('ocorrencia')).toBe('Ocorrência');
    expect(rotuloTipoAnotacao('x')).toBe('Geral');
  });
});
