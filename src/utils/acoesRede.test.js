import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ACOES, fmtEspera, planoDeBotoes, motivoValido, normalizarMac, confirmacaoEsperada, confirmacaoBate,
  ehFinal, tomDoJob, textoDoJob, ehRecusaDePermissao, textoDoErro, novaChave, previaUtil,
  criarGuardaChave, impressaoDoPedido, ehChaveReutilizada,
} from './acoesRede';
import { formInicial, montarCorpoUsuario } from './acesso';
import { CATALOGO } from './acesso.fixture';

const pode = { estado: 'pode', motivo: null };

describe('planoDeBotoes (estado da previa -> botao)', () => {
  it('pode e pedir viram botao, na ordem fixa, com o tom da consequencia', () => {
    const { botoes, avisos } = planoDeBotoes({
      desautorizar: pode, derrubar: pode, reset: { estado: 'pedir', motivo: null }, senha: pode,
      mac: { estado: 'nao', motivo: 'sem_permissao' }, autorizar: { estado: 'nao', motivo: 'ja_tem_onu' },
    });
    expect(botoes.map((b) => b.id)).toEqual(['derrubar', 'reset', 'senha', 'desautorizar']);
    expect(botoes.find((b) => b.id === 'reset')).toMatchObject({ pedir: true, tom: 'reversivel', desabilitado: false });
    expect(botoes.find((b) => b.id === 'derrubar')).toMatchObject({ pedir: false, tom: 'reversivel' });
    expect(botoes.find((b) => b.id === 'desautorizar').tom).toBe('definitivo');
    expect(avisos).toEqual([]); // estrutural some calado
  });

  it('cedo_demais fica desabilitado e diz quanto esperar', () => {
    const { botoes } = planoDeBotoes({ derrubar: { estado: 'nao', motivo: 'cedo_demais', esperaS: 80 } });
    expect(botoes).toHaveLength(1);
    expect(botoes[0]).toMatchObject({ id: 'derrubar', desabilitado: true });
    expect(botoes[0].aviso).toBe('Feito agora há pouco. Espere 1 min 20 s.');
  });

  it('trava do sistema some o botao e vira UMA frase', () => {
    const { botoes, avisos } = planoDeBotoes({
      derrubar: { estado: 'nao', motivo: 'rede_desligada' },
      mac: { estado: 'nao', motivo: 'rede_desligada' },
      senha: { estado: 'nao', motivo: 'rede_desligada' },
      reset: { estado: 'nao', motivo: 'onu_desligada' },
      desautorizar: { estado: 'nao', motivo: 'motivo_que_nao_existe' },
    });
    expect(botoes).toEqual([]);
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toMatch(/desligados no servidor/);
    expect(avisos[1]).toMatch(/ONU desligada/);
  });

  it('sem acoes (ou lixo) nao desenha nada', () => {
    expect(planoDeBotoes(null)).toEqual({ botoes: [], avisos: [] });
    expect(planoDeBotoes({ derrubar: 'pode' }).botoes).toEqual([]);
    expect(ACOES.map((a) => a.id)).toContain('autorizar');
  });

  it('fmtEspera', () => {
    expect(fmtEspera(45)).toBe('45 s');
    expect(fmtEspera(120)).toBe('2 min');
    expect(fmtEspera(undefined)).toBe('0 s');
    expect(fmtEspera(-3)).toBe('0 s');
  });
});

describe('validacao da confirmacao pesada', () => {
  it('motivo de 3 a 200 letras, sem contar espaco nas pontas', () => {
    expect(motivoValido('  ab ')).toBe(false);
    expect(motivoValido('abc')).toBe(true);
    expect(motivoValido('x'.repeat(201))).toBe(false);
    expect(motivoValido(null)).toBe(false);
  });

  it('normaliza MAC em qualquer separador e recusa o resto', () => {
    expect(normalizarMac('aa-bb-cc-dd-ee-ff')).toBe('AA:BB:CC:DD:EE:FF');
    expect(normalizarMac('aabb.ccdd.eeff')).toBe('AA:BB:CC:DD:EE:FF');
    expect(normalizarMac('AA:BB:CC:DD:EE')).toBeNull();
    expect(normalizarMac('')).toBeNull();
  });

  it('MAC: 4 ultimos do MAC novo; limpar: LIMPAR', () => {
    expect(confirmacaoEsperada('mac', { macNovo: 'aa:bb:cc:dd:1e:2f' })).toBe('1E2F');
    expect(confirmacaoBate('mac', '1e:2f', { macNovo: 'aa:bb:cc:dd:1e:2f' })).toBe(true);
    expect(confirmacaoBate('mac', '1E2E', { macNovo: 'aa:bb:cc:dd:1e:2f' })).toBe(false);
    expect(confirmacaoBate('mac', 'limpar', { limpar: true })).toBe(true);
    expect(confirmacaoBate('mac', 'LIMPA', { limpar: true })).toBe(false);
    // MAC novo invalido: nada confirma
    expect(confirmacaoBate('mac', '', { macNovo: 'xx' })).toBe(false);
  });

  it('desautorizar: 4 ultimos do serial', () => {
    expect(confirmacaoBate('desautorizar', '2c3d', { serial: '485754430A1B2C3D' })).toBe(true);
    expect(confirmacaoBate('desautorizar', '2C3E', { serial: '485754430A1B2C3D' })).toBe(false);
    expect(confirmacaoEsperada('desautorizar', { serial: 'AB' })).toBeNull();
    expect(confirmacaoEsperada('derrubar', {})).toBeNull();
  });
});

describe('job', () => {
  it('estados finais e tom', () => {
    expect(ehFinal('aceito')).toBe(false);
    expect(ehFinal('enviado')).toBe(false);
    expect(ehFinal(undefined)).toBe(false);
    for (const e of ['confirmado', 'nao_confirmado', 'erro', 'indeterminado', 'ja_ausente']) expect(ehFinal(e)).toBe(true);
    expect(tomDoJob('enviado')).toBe('andamento');
    expect(tomDoJob('confirmado')).toBe('ok');
    expect(tomDoJob('ja_ausente')).toBe('ok');
    expect(tomDoJob('erro')).toBe('erro');
    expect(tomDoJob('sem_resposta')).toBe('erro');
    expect(tomDoJob('nao_confirmado')).toBe('alerta');
    expect(tomDoJob('indeterminado')).toBe('alerta');
  });

  it('texto: andamento com segundos; final com a mensagem do backend ou a frase padrao', () => {
    expect(textoDoJob(null)).toBe('');
    expect(textoDoJob({ estado: 'aceito' }, 0)).toBe('Na fila…');
    expect(textoDoJob({ estado: 'enviado' }, 12)).toBe('Enviado, conferindo… (12 s)');
    expect(textoDoJob({ estado: 'confirmado', mensagem: 'Reconectou as 14:32, IP 10.0.0.9' })).toBe('Reconectou as 14:32, IP 10.0.0.9');
    expect(textoDoJob({ estado: 'indeterminado' })).toMatch(/Nada foi reenviado/);
    expect(textoDoJob({ estado: 'xpto' })).toBe('Terminou: xpto.');
  });
});

describe('erros da escrita', () => {
  const erro = (status, corpo, message = 'msg do servidor') => Object.assign(new Error(message), { status, corpo });

  it('403 de permissao e do dialogo; outros 403 nao', () => {
    expect(ehRecusaDePermissao(erro(403, { codigo: 'precisa_permissao' }))).toBe(true);
    expect(ehRecusaDePermissao(erro(403, { codigo: 'sem_permissao' }))).toBe(true);
    expect(ehRecusaDePermissao(erro(403, { codigo: 'so_dono' }))).toBe(false);
    expect(ehRecusaDePermissao(null)).toBe(false);
  });

  it('codigo conhecido vira frase (com espera); desconhecido usa a mensagem', () => {
    expect(textoDoErro(erro(409, { codigo: 'ja_offline' }))).toBe('O login já está offline — nada foi enviado.');
    expect(textoDoErro(erro(429, { codigo: 'limite_pessoa', esperaS: 30 }))).toBe('Você fez muitas ações destas em pouco tempo. Espere 30 s.');
    expect(textoDoErro(erro(403, { codigo: 'so_dono' }))).toMatch(/acesso total/);
    expect(textoDoErro(erro(404, {}))).toMatch(/não encontrou/);
    expect(textoDoErro(erro(500, {}, 'boom'))).toBe('boom');
    expect(textoDoErro(undefined)).toBe('Não consegui enviar.');
  });
});

describe('chave e previa', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('novaChave usa randomUUID e cai no fallback sem crypto', () => {
    const a = novaChave();
    const b = novaChave();
    expect(a).not.toBe(b);
    vi.stubGlobal('crypto', undefined);
    expect(novaChave()).toMatch(/^k-/);
  });

  it('previa util so com ok e acoes', () => {
    expect(previaUtil(null)).toBe(false);
    expect(previaUtil({ ok: false, acoes: {} })).toBe(false);
    expect(previaUtil({ ok: true })).toBe(false);
    expect(previaUtil({ ok: true, acoes: {} })).toBe(true);
  });
});

describe('pop_relatorio do socio (Equipe)', () => {
  it('socio manda pop_relatorio (vazio = null); outro papel nao manda', () => {
    const socio = { ...formInicial(null, CATALOGO), login: 'ze', nome: 'Zé', papel: 'socio_pop', popRelatorio: 'OURO' };
    expect(montarCorpoUsuario(socio, CATALOGO, { criando: true }).pop_relatorio).toBe('OURO');
    expect(montarCorpoUsuario({ ...socio, popRelatorio: '' }, CATALOGO, { criando: true }).pop_relatorio).toBeNull();
    const tecnico = { ...socio, papel: 'tecnico_campo' };
    expect('pop_relatorio' in montarCorpoUsuario(tecnico, CATALOGO, { criando: true })).toBe(false);
  });

  it('edicao carrega o pop_relatorio salvo', () => {
    const u = { login: 'ze', nome: 'Zé', papeis: ['socio_pop'], pops: ['*'], pop_relatorio: 'MANO' };
    expect(formInicial(u, CATALOGO).popRelatorio).toBe('MANO');
    expect(formInicial({ ...u, pop_relatorio: null }, CATALOGO).popRelatorio).toBe('');
  });
});

describe('guarda da chave (uma por confirmação)', () => {
  it('mesmo pedido = mesma chave; pedido diferente ou renovar = chave nova', () => {
    let n = 0;
    const g = criarGuardaChave(() => `k${++n}`);
    const mac1 = impressaoDoPedido('/api/rede/servico/mac', { contratoId: '1', login: 'a', mac: 'AA:BB:CC:DD:EE:01', derrubarDepois: true, motivo: 'x' });
    const mac1motivo = impressaoDoPedido('/api/rede/servico/mac', { contratoId: '1', login: 'a', mac: 'AA:BB:CC:DD:EE:01', derrubarDepois: true, motivo: 'outro' });
    const mac2 = impressaoDoPedido('/api/rede/servico/mac', { contratoId: '1', login: 'a', mac: 'AA:BB:CC:DD:EE:02', derrubarDepois: true });
    expect(mac1).toBe(mac1motivo); // motivo nao muda o pedido
    expect(g.para(mac1)).toBe('k1');
    expect(g.para(mac1motivo)).toBe('k1');
    expect(g.para(mac2)).toBe('k2');
    g.renovar();
    expect(g.para(mac2)).toBe('k3');
    const s1 = impressaoDoPedido('/api/fttx/autorizar', { serial: 'abc', slot: 0, pon: 3, contratoId: '1', pppoeLogin: 'a' });
    const s2 = impressaoDoPedido('/api/fttx/autorizar', { serial: 'abd', slot: 0, pon: 3, contratoId: '1', pppoeLogin: 'a' });
    expect(s1).not.toBe(s2);
    expect(impressaoDoPedido('/x', { b: 1, a: null })).toBe(JSON.stringify(['/x', '', '1']));
  });

  it('chave_reutilizada: reconhecida e com frase clara', () => {
    const e = Object.assign(new Error('x'), { status: 409, corpo: { codigo: 'chave_reutilizada' } });
    expect(ehChaveReutilizada(e)).toBe(true);
    expect(ehChaveReutilizada({ codigo: 'chave_reutilizada' })).toBe(true);
    expect(ehChaveReutilizada(new Error('x'))).toBe(false);
    expect(textoDoErro(e)).toMatch(/gerou uma confirmação nova/);
  });
});

describe('fatia E4: exige_os e erros de vinculo com OS', () => {
  it('fora da OS (ficha), acoes em exige_os ficam travadas com "abra pela OS"; dentro da OS funcionam', () => {
    const acoes = {
      derrubar: { estado: 'pode', motivo: null },
      reset: { estado: 'pode', motivo: null },
      mac: { estado: 'pedir', motivo: null },
      autorizar: { estado: 'pode', motivo: null },
    };
    const exigeOs = ['rede.reset_onu', 'rede.trocar_mac', 'rede.autorizar_onu'];
    const ficha = planoDeBotoes(acoes, { exigeOs });
    const porId = Object.fromEntries(ficha.botoes.map((b) => [b.id, b]));
    expect(porId.derrubar).toMatchObject({ desabilitado: false, exigeOs: false });
    expect(porId.reset).toMatchObject({ desabilitado: true, exigeOs: true });
    expect(porId.reset.aviso).toMatch(/abra pela OS/i);
    expect(porId.mac).toMatchObject({ desabilitado: true, exigeOs: true });
    expect(porId.autorizar).toMatchObject({ desabilitado: true, exigeOs: true });

    const naOs = planoDeBotoes(acoes, { exigeOs, osId: 'os1' });
    expect(naOs.botoes.every((b) => !b.desabilitado && !b.exigeOs)).toBe(true);
  });

  it('erros E4 viram frase clara e exige_os nao dispara dialogo de permissao', () => {
    const err = (status, codigo) => Object.assign(new Error('x'), { status, corpo: { codigo } });
    expect(ehRecusaDePermissao(err(403, 'exige_os'))).toBe(false);
    expect(textoDoErro(err(403, 'exige_os'))).toMatch(/abra pela OS/i);
    expect(textoDoErro(err(409, 'os_fechada'))).toMatch(/concluída ou cancelada/);
    expect(textoDoErro(err(409, 'contrato_sem_sgp'))).toMatch(/SGP/);
    expect(textoDoErro(err(409, 'os_de_outro_contrato'))).toMatch(/outro contrato/);
    expect(textoDoErro(err(409, 'login_de_outro_contrato'))).toMatch(/login PPPoE/);
  });
});
