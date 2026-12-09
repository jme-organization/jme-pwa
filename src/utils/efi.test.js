import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  fmtCentavos, reaisParaCentavos, centavosParaCampo, fmtDataISO, fmtDiaMes, fmtCompetencia, cicloDeRef,
  linhasParcelas, separarPendencias, podeGerarCarne, corpoSimulacao, novaChave, codigoDoErro,
  ehResultadoIncerto, mensagemErroEfi, mensagensBoasVindas, bloqueiosBoasVindas, resumoEnvioBoasVindas,
  badgeParcela, badgeCarne, linhasCarne, corpoSubstituicao, trocaIncompleta, resumoSubstituicao,
  resumoCancelamento, resumoResultadoCancelamento, textoBaixaEfi, escolherParcelaDoCiclo, corpoBaixa,
  avisoBaixaEfi, avisoResultadoBaixa, comoResolver, baixaFoiAplicada, avisosDaBaixa,
} from './efi';

afterEach(() => vi.unstubAllGlobals());

const erro = (status, corpo) => Object.assign(new Error(corpo?.erro || 'x'), { status, corpo });
const norm = (s) => s.replaceAll(String.fromCharCode(160), ' ');

describe('dinheiro', () => {
  it('formata centavos e mostra traço sem dado (nunca R$ 0,00 inventado)', () => {
    expect(norm(fmtCentavos(6000))).toBe('R$ 60,00');
    expect(norm(fmtCentavos(0))).toBe('R$ 0,00');
    expect(fmtCentavos(null)).toBe('—');
    expect(fmtCentavos(undefined)).toBe('—');
    expect(fmtCentavos('60')).toBe('—');
  });

  it('converte o texto digitado em centavos inteiros', () => {
    expect(reaisParaCentavos('59,90')).toBe(5990);
    expect(reaisParaCentavos('59.90')).toBe(5990);
    expect(reaisParaCentavos('1.234,56')).toBe(123456);
    expect(reaisParaCentavos('R$ 60')).toBe(6000);
    expect(reaisParaCentavos('1.000')).toBe(100000);
    expect(reaisParaCentavos('0')).toBeNull();
    expect(reaisParaCentavos('')).toBeNull();
    expect(reaisParaCentavos(null)).toBeNull();
    expect(reaisParaCentavos('abc')).toBeNull();
    expect(reaisParaCentavos('1,234')).toBeNull();
  });

  it('centavos para o campo de texto', () => {
    expect(centavosParaCampo(5990)).toBe('59,90');
    expect(centavosParaCampo(null)).toBe('');
  });
});

describe('datas', () => {
  it('formata data, dia/mês, competência e ciclo', () => {
    expect(fmtDataISO('2026-12-10')).toBe('10/12/2026');
    expect(fmtDataISO(null)).toBe('—');
    expect(fmtDiaMes('2026-12-10')).toBe('10/12');
    expect(fmtDiaMes('x')).toBe('—');
    expect(fmtCompetencia('2026-12')).toBe('12/2026');
    expect(fmtCompetencia('')).toBe('—');
    expect(cicloDeRef('12/2026')).toBe('12-2026');
    expect(cicloDeRef('13/2026')).toBeNull();
    expect(cicloDeRef(undefined)).toBeNull();
  });
});

describe('simulação do carnê', () => {
  const sim = {
    valor_centavos: 6000,
    parcelas: [
      { parcela: 1, competencia: '2026-12', ciclo_id: '12-2026', vencimento: '2026-12-10' },
      { competencia: '2027-01', vencimento: '2027-01-10' },
    ],
  };

  it('monta as linhas da tabela de parcelas', () => {
    const l = linhasParcelas(sim);
    expect(l).toHaveLength(2);
    expect(l[0]).toMatchObject({ numero: 1, competencia: '12/2026', vencimento: '10/12/2026' });
    expect(norm(l[0].valor)).toBe('R$ 60,00');
    expect(l[1].numero).toBe(2);
    expect(linhasParcelas(null)).toEqual([]);
  });

  it('separa o que bloqueia, o que avisa e a confirmação do SGP', () => {
    const r = separarPendencias([
      { campo: 'cpf', bloqueia: true, mensagem: 'CPF inválido' },
      { campo: 'email', bloqueia: false, mensagem: 'Sem e-mail' },
      { campo: 'sgp_contrato', bloqueia: true, mensagem: 'Sem contrato' },
    ]);
    expect(r.bloqueantes).toHaveLength(1);
    expect(r.bloqueantes[0].comoResolver).toMatch(/CPF/);
    expect(r.avisos).toHaveLength(1);
    expect(r.pedeConfirmacaoSgp).toBe(true);
    expect(separarPendencias(undefined)).toEqual({ bloqueantes: [], avisos: [], pedeConfirmacaoSgp: false });
    expect(comoResolver('qualquer')).toBe('');
  });

  it('só libera gerar com simulação limpa e sem nada em curso', () => {
    const ok = { simulacao: { bloqueado: false }, simulando: false, gerando: false, resultado: null, erroSimulacao: null };
    expect(podeGerarCarne(ok)).toBe(true);
    expect(podeGerarCarne({ ...ok, simulacao: { bloqueado: true } })).toBe(false);
    expect(podeGerarCarne({ ...ok, simulacao: null })).toBe(false);
    expect(podeGerarCarne({ ...ok, simulando: true })).toBe(false);
    expect(podeGerarCarne({ ...ok, gerando: true })).toBe(false);
    expect(podeGerarCarne({ ...ok, resultado: {} })).toBe(false);
    expect(podeGerarCarne({ ...ok, erroSimulacao: 'x' })).toBe(false);
  });

  it('monta o corpo mandando valor em centavos e só o que existe', () => {
    expect(corpoSimulacao({ clienteId: 'c1', planoId: 'p1', valorTexto: '59,90', parcelas: '12', primeiroVencimento: '', semCarneSgp: false }))
      .toEqual({ cliente_id: 'c1', parcelas: 12, plano_id: 'p1', valor_centavos: 5990 });
    expect(corpoSimulacao({ clienteId: 'c1', planoId: '', valorTexto: '', parcelas: 3, primeiroVencimento: '2026-12-10', semCarneSgp: true }))
      .toEqual({ cliente_id: 'c1', parcelas: 3, primeiro_vencimento: '2026-12-10', sem_carne_sgp_confirmado: true });
  });

  it('gera chave uuid, com e sem crypto.randomUUID', () => {
    expect(novaChave()).toMatch(/^[0-9a-f-]{36}$/);
    vi.stubGlobal('crypto', {});
    const k = novaChave();
    expect(k).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('erros do backend', () => {
  it('lê o código do corpo', () => {
    expect(codigoDoErro(erro(409, { codigo: 'ja_enviada' }))).toBe('ja_enviada');
    expect(codigoDoErro(erro(503, { erro: 'efi_desligada' }))).toBe('efi_desligada');
    expect(codigoDoErro(new Error('x'))).toBeNull();
  });

  it('reconhece resultado incerto (502)', () => {
    expect(ehResultadoIncerto(erro(502, { codigo: 'incerto' }))).toBe(true);
    expect(ehResultadoIncerto(erro(502, { codigo: 'efi_falhou' }))).toBe(false);
    expect(ehResultadoIncerto(erro(409, { codigo: 'incerto' }))).toBe(false);
    expect(ehResultadoIncerto(null)).toBe(false);
  });

  it('traduz código em frase do painel', () => {
    expect(mensagemErroEfi(erro(503, { erro: 'efi_desligada' }))).toBe('Efí desligada no servidor.');
    expect(mensagemErroEfi(erro(503, {}))).toBe('Efí desligada no servidor.');
    expect(mensagemErroEfi(erro(409, { codigo: 'em_andamento' }))).toMatch(/em andamento/);
    expect(mensagemErroEfi(erro(409, { codigo: 'liquidada_na_efi' }))).toMatch(/baixado na Efí/);
    expect(mensagemErroEfi(erro(502, { codigo: 'incerto' }))).toMatch(/incerto/i);
    expect(mensagemErroEfi(erro(500, { codigo: 'zzz', erro: 'Falhou feio' }))).toBe('Falhou feio');
    expect(mensagemErroEfi(null)).toBe('');
    expect(mensagemErroEfi({})).toMatch(/Tente de novo/);
  });
});

describe('boas-vindas', () => {
  it('rotula as mensagens da prévia', () => {
    const m = mensagensBoasVindas({ mensagens: [
      { tipo: 'texto', conteudo: 'Olá' },
      { tipo: 'pdf', nome_arquivo: 'carne.pdf' },
      { tipo: 'link', conteudo: 'http://x' },
      { tipo: 'instalacao', conteudo: 'Boleto' },
    ] });
    expect(m.map(x => x.rotulo)).toEqual(['Mensagem', 'PDF do carnê', 'Link do carnê', 'Boleto da instalação']);
    expect(m[1].texto).toBe('Arquivo carne.pdf');
    expect(mensagensBoasVindas(null)).toEqual([]);
  });

  it('traduz bloqueios', () => {
    expect(bloqueiosBoasVindas({ bloqueios: ['sem_telefone', 'sem_carne', 'outro'] })).toEqual([
      'O cliente não tem telefone cadastrado.', 'O cliente ainda não tem carnê Efí ativo.', 'outro',
    ]);
    expect(bloqueiosBoasVindas(undefined)).toEqual([]);
  });

  it('resume o envio: o PDF pode falhar sozinho', () => {
    const r = resumoEnvioBoasVindas({ ok: true, texto: true, pdf: { ok: false, erro: 'pdf_maior_que_5mb' }, link: { ok: true }, instalacao: null });
    expect(r).toEqual([
      { rotulo: 'Mensagem', ok: true, erro: null },
      { rotulo: 'PDF do carnê', ok: false, erro: 'pdf_maior_que_5mb' },
      { rotulo: 'Link do carnê', ok: true, erro: null },
    ]);
    expect(resumoEnvioBoasVindas(null)).toEqual([]);
  });
});

describe('carnês do cliente', () => {
  it('badge de parcela e de carnê, com fallback', () => {
    expect(badgeParcela('paid').classe).toBe('badge-pago');
    expect(badgeParcela('unpaid').rotulo).toBe('Vencida');
    expect(badgeParcela('estranho')).toEqual({ rotulo: 'estranho', classe: 'badge-neutro' });
    expect(badgeParcela(null).rotulo).toBe('—');
    expect(badgeCarne(undefined).rotulo).toBe('Ativo');
    expect(badgeCarne('substituido').rotulo).toBe('Substituído');
    expect(badgeCarne('xyz').classe).toBe('badge-neutro');
  });

  it('monta as linhas do carnê', () => {
    const l = linhasCarne({ id: 'c1', parcelas: [{ parcela: 1, competencia: '2026-12', vencimento: '2026-12-10', valor_centavos: 6000, status: 'waiting', link: 'http://b' }] });
    expect(l[0]).toMatchObject({ numero: 1, competencia: '12/2026', vencimento: '10/12/2026', link: 'http://b' });
    expect(l[0].badge.classe).toBe('badge-pendente');
    expect(linhasCarne(null)).toEqual([]);
  });
});

describe('troca e cancelamento', () => {
  const base = { motivo: 'troca_plano', planoId: 'p2', valorTexto: '', diaVencimento: '', parcelas: 12 };

  it('corpo da troca leva só o campo do motivo', () => {
    expect(corpoSubstituicao({ ...base, chave: 'k', clienteId: 'c1' })).toEqual({ motivo: 'troca_plano', parcelas: 12, cliente_id: 'c1', chave: 'k', plano_id: 'p2' });
    expect(corpoSubstituicao({ ...base, motivo: 'troca_preco', valorTexto: '70', clienteId: 'c1' }).valor_centavos).toBe(7000);
    expect(corpoSubstituicao({ ...base, motivo: 'troca_vencimento', diaVencimento: '15', clienteId: 'c1' }).dia_vencimento).toBe(15);
    expect(corpoSubstituicao({ ...base, clienteId: 'c1' }).chave).toBeUndefined();
    // revisao do PR #50: valor preenchido vai junto em qualquer motivo
    expect(corpoSubstituicao({ ...base, valorTexto: '89,90', clienteId: 'c1' })).toMatchObject({ plano_id: 'p2', valor_centavos: 8990 });
    expect(corpoSubstituicao({ ...base, motivo: 'troca_vencimento', diaVencimento: '15', valorTexto: '89,90', clienteId: 'c1' })).toMatchObject({ dia_vencimento: 15, valor_centavos: 8990 });
    expect(corpoSubstituicao({ ...base, clienteId: 'c1' }).valor_centavos).toBeUndefined();
    expect(trocaIncompleta({ ...base, valorTexto: 'x' })).toBe(true);
    // revisao do PR #47: troca de plano decidida junto com o dia (edicao do contrato) leva o dia
    expect(corpoSubstituicao({ ...base, diaVencimento: '20', clienteId: 'c1' }).dia_vencimento).toBe(20);
    expect(corpoSubstituicao({ ...base, diaVencimento: '', clienteId: 'c1' }).dia_vencimento).toBeUndefined();
    expect(corpoSubstituicao({ ...base, motivo: 'troca_preco', valorTexto: '70', diaVencimento: '20', clienteId: 'c1' }).dia_vencimento).toBeUndefined();
    // revisao 2: com o dia na tela (comDia) o dia precisa ser inteiro de 1 a 31
    expect(trocaIncompleta({ ...base, comDia: true, diaVencimento: '20' })).toBe(false);
    for (const d of ['', '0', '32', '2.5', 'x']) expect(trocaIncompleta({ ...base, comDia: true, diaVencimento: d })).toBe(true);
    expect(trocaIncompleta({ ...base, diaVencimento: '' })).toBe(false);
  });

  it('diz quando falta dado para simular', () => {
    expect(trocaIncompleta(base)).toBe(false);
    expect(trocaIncompleta({ ...base, planoId: '' })).toBe(true);
    expect(trocaIncompleta({ ...base, parcelas: 1 })).toBe(true);
    expect(trocaIncompleta({ ...base, motivo: 'troca_preco', valorTexto: 'x' })).toBe(true);
    expect(trocaIncompleta({ ...base, motivo: 'troca_preco', valorTexto: '60' })).toBe(false);
    expect(trocaIncompleta({ ...base, motivo: 'troca_vencimento', diaVencimento: '32' })).toBe(true);
    expect(trocaIncompleta({ ...base, motivo: 'troca_vencimento', diaVencimento: '10' })).toBe(false);
    expect(trocaIncompleta({ ...base, motivo: 'outro' })).toBe(true);
  });

  it('resume o que a troca cancela, mantém e gera', () => {
    const r = resumoSubstituicao({
      aviso: 'Atenção',
      cancelar: [{ parcela: 4, competencia: '2027-03', valor_centavos: 6000 }],
      manter: [{ parcela: 3, competencia: '2027-02', valor_centavos: 6000 }],
      gerar: { valor_centavos: 7000, bloqueado: false, parcelas: [{ parcela: 1, competencia: '2027-03', vencimento: '2027-03-10' }], pendencias: [{ campo: 'cpf', bloqueia: true, mensagem: 'm' }] },
    });
    expect(r.cancelar[0]).toMatch(/^4 \(03\/2027/);
    expect(r.manter).toHaveLength(1);
    expect(r.gerar).toHaveLength(1);
    expect(r.bloqueado).toBe(false);
    expect(r.pendencias.bloqueantes).toHaveLength(1);
    expect(resumoSubstituicao(null)).toBeNull();
    expect(resumoSubstituicao({ bloqueado: true }).bloqueado).toBe(true);
  });

  it('resume cancelamento e o resultado, com falhas visíveis', () => {
    const r = resumoCancelamento({ aviso: 'a', total_a_cancelar: 2, carnes: [{ carne_id: 'c1', cancelar: [{ parcela: 5, competencia: '2027-04', valor_centavos: 6000 }], manter_vencidas: [] }] });
    expect(r.total).toBe(2);
    expect(r.carnes[0].cancelar).toHaveLength(1);
    expect(resumoCancelamento(null)).toBeNull();
    expect(resumoCancelamento({}).total).toBeNull();
    expect(resumoResultadoCancelamento({ carnes: [{ carne_id: 'c1', cancelados: [1, 2], falhas: [3] }, { carne_id: 'c2', erro: 'Efí fora' }] })).toEqual([
      { id: 'c1', cancelados: 2, falhas: 1, erro: null },
      { id: 'c2', cancelados: 0, falhas: 0, erro: 'Efí fora' },
    ]);
    expect(resumoResultadoCancelamento(null)).toEqual([]);
  });
});

describe('baixa manual', () => {
  const p = { carne_id: 'c1', parcela: 3, total_parcelas: 12, valor_centavos: 6000, vencimento: '2026-12-10', carne_status: 'ativo' };

  it('frase do checkbox', () => {
    expect(norm(textoBaixaEfi(p))).toBe('Dar baixa também na Efí: parcela 3/12, R$ 60,00, vence 10/12');
    expect(norm(textoBaixaEfi({ ...p, total_parcelas: undefined }))).toMatch(/parcela 3, /);
    expect(textoBaixaEfi(null)).toBe('');
  });

  it('só escolhe quando há uma única parcela de carnê ativo', () => {
    expect(escolherParcelaDoCiclo({ parcelas: [p] })).toBe(p);
    expect(escolherParcelaDoCiclo({ parcelas: [p, { ...p, parcela: 4 }] })).toBeNull();
    expect(escolherParcelaDoCiclo({ parcelas: [{ ...p, carne_status: 'cancelado' }] })).toBeNull();
    expect(escolherParcelaDoCiclo({ parcelas: [] })).toBeNull();
    expect(escolherParcelaDoCiclo(null)).toBeNull();
  });

  it('efi_parcela só vai se o dono deixou marcado', () => {
    expect(corpoBaixa({ forma: 'pix', parcela: p, marcado: true })).toEqual({ forma_pagamento: 'pix', efi_parcela: { carne_id: 'c1', parcela: 3 } });
    expect(corpoBaixa({ forma: 'pix', parcela: p, marcado: false })).toEqual({ forma_pagamento: 'pix' });
    expect(corpoBaixa({ forma: null, parcela: null, marcado: true })).toEqual({ forma_pagamento: null });
  });

  it('avisa quando a Efí não foi baixada ou já estava paga', () => {
    expect(avisoBaixaEfi({ ok: true })).toBeNull();
    expect(avisoBaixaEfi({ efi: { liquidada: true } }).tom).toBe('ok');
    expect(avisoBaixaEfi({ efi: { liquidada: true, ja_liquidada: true } }).texto).toMatch(/já estava/);
    expect(avisoBaixaEfi({ efi: { liquidada: false, motivo: 'ja_pago' } }).tom).toBe('erro');
    const f = avisoBaixaEfi({ efi: { liquidada: false, motivo: 'efi_desligada' } });
    expect(f.tom).toBe('alerta');
    expect(f.texto).toMatch(/NÃO foi baixada/);
    const efi = { clienteEfi: true };
    expect(avisoResultadoBaixa({ resultado: 'dobro' }, efi).tom).toBe('alerta');
    expect(avisoResultadoBaixa({ resultado: 'dobro' }, efi).texto).toMatch(/outra origem/);
    expect(avisoResultadoBaixa({ resultado: 'ja_aplicado' }, efi)).toMatchObject({ tom: 'info', texto: expect.stringMatching(/Já estava pago/) });
    expect(avisoResultadoBaixa({ resultado: 'aplicado' }, efi)).toBeNull();
    expect(baixaFoiAplicada({ resultado: 'aplicado' })).toBe(true);
    expect(baixaFoiAplicada({ ok: true })).toBe(true);
    expect(baixaFoiAplicada({ resultado: 'dobro' })).toBe(false);
    expect(baixaFoiAplicada({ resultado: 'ja_aplicado' })).toBe(false);
    expect(avisosDaBaixa({ resultado: 'dobro', efi: { liquidada: false, motivo: 'ja_pago' } }, efi)).toHaveLength(2);
    expect(avisosDaBaixa({ resultado: 'aplicado' }, efi)).toEqual([]);
  });

  it('jme-back#55: texto de dobro/ja_aplicado so para cliente Efí', () => {
    expect(avisoResultadoBaixa({ resultado: 'dobro' })).toBeNull();
    expect(avisoResultadoBaixa({ resultado: 'ja_aplicado' })).toBeNull();
    expect(avisoResultadoBaixa({ resultado: 'dobro' }, { clienteEfi: false })).toBeNull();
    expect(avisosDaBaixa({ resultado: 'dobro' })).toEqual([]);
  });
});
