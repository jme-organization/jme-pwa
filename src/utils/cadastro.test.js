import { describe, it, expect } from 'vitest';
import {
  cadastroIndisponivel, rotuloStatus, badgeCadastro, faixaCadastro, textoRegistro, notaRede, textoModo,
  pendentesDoContrato, textoPendentes, acoesDoContrato, motivosPara, confirmacaoBate, corpoCancelar, corpoStatus,
  textoErroCadastro, pedeRecarregar, avisosDaResposta, onusParaRemover, abasCadastro, rotuloCampo, valorCampo,
  permAceitar, podeIgnorar, contextoDivergencia, chaveDivergencia, listaTruncada, rotuloTipo, textoCampos,
  textoEquipamentos, onusSemSerial, pedeFluxoCancelamento,
} from './cadastro';

const ESTADO = {
  ligado: true, ponte_sgp_status: false, ponte_status: ['suspenso', 'ativo', 'cancelado'],
  transicoes: { ativo: ['reduzido', 'suspenso', 'inativo', 'cancelado'], suspenso: ['ativo', 'inativo', 'cancelado'], novo: ['ativo', 'inviavel', 'inativo', 'cancelado'] },
};
const nosso = (extra = {}) => ({ id: '101', status: 'ativo', autoridade_registro: 'nosso', versao: 3, transicoes_possiveis: ESTADO.transicoes.ativo, ...extra });
const ids = (r) => r.botoes.map((b) => b.id);

describe('disponibilidade', () => {
  it('503, 404 e 403 escondem; o resto e erro de verdade', () => {
    expect(cadastroIndisponivel({ status: 503 })).toBe(true);
    expect(cadastroIndisponivel({ status: 404 })).toBe(true);
    expect(cadastroIndisponivel({ status: 403 })).toBe(true);
    expect(cadastroIndisponivel({ status: 500 })).toBe(false);
    expect(cadastroIndisponivel(new Error('rede'))).toBe(false);
    expect(cadastroIndisponivel(null)).toBe(false);
  });
});

describe('status e rotulos', () => {
  it('rotulo com acento, sem status e desconhecido', () => {
    expect(rotuloStatus('inviavel')).toBe('Inviável');
    expect(rotuloStatus(null)).toBe('Sem status');
    expect(rotuloStatus('')).toBe('Sem status');
    expect(rotuloStatus('xpto')).toBe('xpto');
  });
  it('cor segue a escala da lista: ativo teal, suspenso laranja, cancelado vermelho, o resto ambar', () => {
    expect(badgeCadastro('ativo')).toEqual({ classe: 'badge-st-ativo', rotulo: 'Ativo' });
    expect(badgeCadastro('suspenso').classe).toBe('badge-st-suspenso');
    expect(badgeCadastro('cancelado').classe).toBe('badge-st-cancelado');
    expect(badgeCadastro('reduzido').classe).toBe('badge-st-outros');
    expect(badgeCadastro(null).classe).toBe('badge-st-sem');
    expect(faixaCadastro('suspenso')).toBe('cli-st--suspenso');
    expect(faixaCadastro(undefined)).toBe('cli-st--sem');
  });
  it('registro, rede e modo em frase', () => {
    expect(textoRegistro('nosso')).toBe('registro nosso');
    expect(textoRegistro('sgp')).toBe('registro no SGP');
    expect(notaRede('nosso', true)).toMatch(/RADIUS próprio ainda não existe/);
    expect(notaRede('sgp', true)).toMatch(/pela ponte/);
    expect(notaRede('sgp', false)).toMatch(/Aplicar no SGP/);
    expect(notaRede('sgp', null)).toBe('A conexão ainda é do SGP.');
    expect(textoModo('divergencia')).toBe('aceito do SGP');
    expect(textoModo('importacao')).toBe('da cópia do SGP');
    expect(textoModo('outra')).toBe('outra');
    expect(textoModo(null)).toBe('');
  });
});

describe('acoesDoContrato', () => {
  it('ativo de registro nosso: suspender e cancelar; reativar nao (nao esta nas transicoes)', () => {
    const r = acoesDoContrato(nosso(), { estado: ESTADO });
    expect(ids(r)).toEqual(['suspender', 'cancelar']);
    expect(r.botoes.find((b) => b.id === 'suspender').tom).toBe('reversivel');
    expect(r.botoes.find((b) => b.id === 'cancelar').tom).toBe('definitivo');
    expect(r.nota).toBeNull();
  });
  it('suspenso: reativar (laranja) e cancelar', () => {
    const r = acoesDoContrato(nosso({ status: 'suspenso', transicoes_possiveis: ESTADO.transicoes.suspenso }));
    expect(ids(r)).toEqual(['reativar', 'cancelar']);
    expect(r.botoes[0]).toMatchObject({ para: 'ativo', rotulo: 'Reativar', tom: 'reversivel' });
  });
  it('novo vira "Ativar"', () => {
    const r = acoesDoContrato(nosso({ status: 'novo', transicoes_possiveis: ESTADO.transicoes.novo }));
    expect(r.botoes[0].rotulo).toBe('Ativar');
  });
  it('sem transicoes_possiveis usa as do /estado; sem nenhuma, nenhum botao', () => {
    expect(ids(acoesDoContrato(nosso({ transicoes_possiveis: undefined }), { estado: ESTADO }))).toEqual(['suspender', 'cancelar']);
    expect(ids(acoesDoContrato(nosso({ transicoes_possiveis: undefined }), { estado: null }))).toEqual([]);
  });
  it('permissao esconde: sem cliente.status nao suspende; sem contrato.cancelar nao cancela', () => {
    const soCancelar = (p) => p === 'contrato.cancelar';
    expect(ids(acoesDoContrato(nosso(), { pode: soCancelar }))).toEqual(['cancelar']);
    const soStatus = (p) => p === 'cliente.status';
    expect(ids(acoesDoContrato(nosso(), { pode: soStatus }))).toEqual(['suspender']);
  });
  it('registro no SGP com a ponte desligada: nenhum botao e a frase manda mudar no SGP', () => {
    const r = acoesDoContrato(nosso({ autoridade_registro: 'sgp' }), { estado: ESTADO });
    expect(r.botoes).toEqual([]);
    expect(r.nota).toMatch(/mude o status lá/);
  });
  it('registro no SGP com a ponte ligada: so destinos da ponte', () => {
    const estado = { ...ESTADO, ponte_sgp_status: true, ponte_status: ['suspenso'] };
    expect(ids(acoesDoContrato(nosso({ autoridade_registro: 'sgp' }), { estado }))).toEqual(['suspender']);
    const semLista = { ...ESTADO, ponte_sgp_status: true, ponte_status: undefined };
    expect(ids(acoesDoContrato(nosso({ autoridade_registro: 'sgp' }), { estado: semLista }))).toEqual([]);
  });
  it('cancelado com efeito pendente: so "Concluir efeitos pendentes" (vermelho); sem pendente, nada', () => {
    const pend = nosso({ status: 'cancelado', transicoes_possiveis: [], efeitos_cancelamento: { efi_pendente: true } });
    const r = acoesDoContrato(pend);
    expect(r.botoes).toEqual([{ id: 'pendentes', para: 'cancelado', rotulo: 'Concluir efeitos pendentes', tom: 'definitivo' }]);
    expect(acoesDoContrato(pend, { pode: () => false }).botoes).toEqual([]);
    expect(acoesDoContrato(nosso({ status: 'cancelado', transicoes_possiveis: [] })).botoes).toEqual([]);
  });
  it('status desconhecido do SGP: frase explica, nenhum botao', () => {
    const r = acoesDoContrato(nosso({ status: null, status_desconhecido: true, status_sgp_texto: 'Bloq. Parcial', transicoes_possiveis: [] }));
    expect(r.botoes).toEqual([]);
    expect(r.nota).toMatch(/Bloq\. Parcial/);
    expect(acoesDoContrato(nosso({ status: null, status_desconhecido: true, transicoes_possiveis: [] })).nota).toMatch(/"\?"/);
  });
  it('contrato ausente nao quebra', () => {
    expect(acoesDoContrato(null)).toEqual({ botoes: [], nota: null });
    expect(acoesDoContrato('x')).toEqual({ botoes: [], nota: null });
  });
});

describe('pendentes', () => {
  it('le efeitos_cancelamento; sem campo = nada', () => {
    expect(pendentesDoContrato({ efeitos_cancelamento: { onu_pendente: true, recolhimento_pendente: false } }))
      .toEqual({ efi: false, onu: true, recolhimento: false, algum: true });
    expect(pendentesDoContrato({}).algum).toBe(false);
    expect(pendentesDoContrato(null).algum).toBe(false);
  });
  it('frase do que falta', () => {
    expect(textoPendentes({ efi: true, recolhimento: true })).toBe('cancelar as parcelas futuras na Efí, abrir o recolhimento do equipamento');
    expect(textoPendentes(null)).toBe('');
  });
});

describe('motivos e corpos', () => {
  const MOTIVOS = [
    { id: 'inadimplencia', descricao: 'Inadimplência', para: ['suspenso', 'cancelado'] },
    { id: 'pagamento_confirmado', descricao: 'Pagamento confirmado', para: ['ativo'] },
    { id: 'pedido_cliente', descricao: 'Pedido do cliente', para: [] },
    { id: 'desligado', descricao: 'Velho', para: [], ativo: false },
    { id: 'sem_para', descricao: 'Sem para' },
    null,
  ];
  it('filtra pelo destino e tira os inativos', () => {
    expect(motivosPara(MOTIVOS, 'suspenso').map((m) => m.id)).toEqual(['inadimplencia', 'pedido_cliente', 'sem_para']);
    expect(motivosPara(MOTIVOS, 'ativo').map((m) => m.id)).toEqual(['pagamento_confirmado', 'pedido_cliente', 'sem_para']);
    expect(motivosPara(null, 'ativo')).toEqual([]);
  });
  it('confirmacao digitada tem que ser o numero exato', () => {
    expect(confirmacaoBate(' 101 ', '101')).toBe(true);
    expect(confirmacaoBate('10', '101')).toBe(false);
    expect(confirmacaoBate('', '')).toBe(false);
    expect(confirmacaoBate(null, undefined)).toBe(false);
  });
  it('corpo do cancelamento: opcoes sempre explicitas; pendentes so com a confirmacao', () => {
    expect(corpoCancelar({ contratoId: 101, motivoId: 'obito', observacao: '  ', versao: 3, opcoes: { efi: true } })).toEqual({
      confirmacao: '101', motivo_id: 'obito', versao: 3, cancelar_parcelas_efi: true, remover_onu: false, abrir_recolhimento: false,
    });
    expect(corpoCancelar({ contratoId: '101', motivoId: 'x', observacao: ' nota ', versao: 1 }).observacao).toBe('nota');
    expect(corpoCancelar({ contratoId: '101', soPendentes: true })).toEqual({ confirmacao: '101' });
  });
  it('corpo do status leva a versao e a observacao so quando tem', () => {
    expect(corpoStatus({ para: 'suspenso', motivoId: 'inadimplencia', versao: 3 })).toEqual({ para: 'suspenso', motivo_id: 'inadimplencia', versao: 3 });
    expect(corpoStatus({ para: 'ativo', motivoId: 'x', versao: 4, observacao: ' pagou ' }).observacao).toBe('pagou');
  });
});

describe('erros', () => {
  const erro = (status, codigo, message = 'msg do servidor') => Object.assign(new Error(message), { status, corpo: { codigo } });
  it('codigo conhecido vira frase; 404 tem frase propria; senao a mensagem', () => {
    expect(textoErroCadastro(erro(409, 'versao'))).toMatch(/Alguém mudou este contrato/);
    expect(textoErroCadastro(erro(409, 'ligacao_cobranca_em_revisao'))).toMatch(/Desmarque as parcelas/);
    expect(textoErroCadastro(erro(404, undefined))).toMatch(/não encontrou/);
    expect(textoErroCadastro(erro(500, 'xpto'))).toBe('msg do servidor');
    expect(textoErroCadastro(null)).toBe('Não consegui enviar.');
  });
  it('409 de versao, sem mudanca e transicao pedem para reler; outros nao', () => {
    expect(pedeRecarregar(erro(409, 'versao'))).toBe(true);
    expect(pedeRecarregar(erro(409, 'transicao_invalida'))).toBe(true);
    expect(pedeRecarregar(erro(409, 'sem_mudanca'))).toBe(true);
    expect(pedeRecarregar(erro(409, 'ligacao_cobranca_em_revisao'))).toBe(false);
    expect(pedeRecarregar(erro(400, 'versao'))).toBe(false);
  });
});

describe('avisosDaResposta', () => {
  it('cobranca que mudou + aviso da cobranca', () => {
    const a = avisosDaResposta({ cobranca: { antes: 'bloqueado', depois: 'bloqueado', mudou: false, aviso: 'A cobranca foi bloqueada fora deste contrato.' } });
    expect(a).toEqual([{ tom: 'alerta', texto: 'A cobranca foi bloqueada fora deste contrato.' }]);
    const b = avisosDaResposta({ cobranca: { antes: 'pendente', depois: 'bloqueado', mudou: true } });
    expect(b[0]).toEqual({ tom: 'info', texto: 'Lista de cobrança: pendente → bloqueado.' });
    expect(avisosDaResposta({ cobranca: { antes: null, depois: 'cancelado', mudou: true } })[0].texto).toMatch(/— → cancelado/);
  });
  it('cada estado da rede', () => {
    const tom = (rede) => avisosDaResposta({ rede })[0];
    expect(tom({ estado: 'ponte', job: { id: 'j' } })).toMatchObject({ tom: 'info', texto: expect.stringMatching(/pela ponte/) });
    expect(tom({ estado: 'ponte', reaproveitado: true }).texto).toMatch(/já estava/);
    expect(tom({ estado: 'aplicar_no_sgp', mensagem: 'Mude no SGP: contrato 101 para suspenso' })).toMatchObject({ tom: 'alerta', link: '/painel/cadastro?aba=aplicar' });
    expect(tom({ estado: 'aplicar_no_sgp' }).texto).toMatch(/^Mude no SGP\. Ficou/);
    expect(tom({ estado: 'ponte_recusada', mensagem: 'A ponte nao aceitou' })).toMatchObject({ tom: 'alerta', texto: 'A ponte nao aceitou' });
    expect(tom({ estado: 'ponte_recusada' }).texto).toMatch(/não aceitou/);
    expect(tom({ estado: 'pausado', pausado_ate: '2026-12-06T18:00:00Z' }).texto).toMatch(/pausada até 06\/12 15:00/);
    expect(tom({ estado: 'pausado' }).texto).toMatch(/pausada\. Ficou/);
    expect(tom({ estado: 'falhou_abrir_item', mensagem: 'Mude no SGP a mao: x' })).toMatchObject({ tom: 'erro', texto: expect.stringMatching(/não consegui abrir a tarefa.*O dono foi avisado/) });
    expect(tom({ estado: 'falhou_abrir_item' }).texto).toMatch(/Mude no SGP à mão/);
    expect(tom({ estado: 'sem_efeito', mensagem: 'RADIUS' })).toEqual({ tom: 'info', texto: 'RADIUS' });
    expect(avisosDaResposta({ rede: { estado: 'sgp_decide' } })).toEqual([]);
    expect(tom({ estado: 'novo_estado', mensagem: 'x' })).toEqual({ tom: 'info', texto: 'x' });
    expect(avisosDaResposta({ rede: { estado: 'novo_estado' } })).toEqual([]);
    expect(avisosDaResposta({ rede: 'texto' })).toEqual([]);
  });
  it('Efi: pulado, erro, cancelado e falhas', () => {
    expect(avisosDaResposta({ efi: { pulado: 'x' } })[0].texto).toMatch(/não tem cobrança no painel/);
    expect(avisosDaResposta({ efi: { erro: 'Efi fora' } })[0]).toMatchObject({ tom: 'erro', texto: 'Efí: Efi fora. O cancelamento das parcelas ficou pendente.' });
    expect(avisosDaResposta({ efi: { carnes: [{ cancelados: [1, 2] }, { cancelados: 1 }] } })[0]).toMatchObject({ tom: 'info', texto: expect.stringMatching(/^Efí: 3 parcela/) });
    expect(avisosDaResposta({ efi: { carnes: [{ cancelados: [1], falhas: [2] }, { erro: 'x' }] } })[0]).toMatchObject({ tom: 'alerta', texto: expect.stringMatching(/1 parcela\(s\) cancelada\(s\), 2 falharam/) });
    expect(avisosDaResposta({ efi: { carnes: 'x' } })[0].texto).toMatch(/0 parcela/);
  });
  it('ONU, recolhimento, gravacao e pendentes', () => {
    const a = avisosDaResposta({
      onu: { pedido: true, executar: [], sem_onu_na_copia: true },
      recolhimento: { id: 'cancel-101', ja_existia: false },
      erro_gravando_pendencias: 'quota',
      pendentes: { efi: false, onu: true, recolhimento: false },
    });
    expect(a.map((x) => x.tom)).toEqual(['info', 'info', 'erro', 'alerta']);
    expect(a[1].link).toBe('/painel/cadastro?aba=recolhimentos');
    expect(a[3].texto).toMatch(/remover a ONU da OLT/);
    expect(avisosDaResposta({ recolhimento: { id: 'r', ja_existia: true } })[0].texto).toMatch(/já estava aberto/);
  });
  it('resposta vazia ou sem nada = nenhum aviso, e nunca tom verde', () => {
    expect(avisosDaResposta(null)).toEqual([]);
    expect(avisosDaResposta({ ok: true, pendentes: { efi: false } })).toEqual([]);
    const tudo = avisosDaResposta({ cobranca: { mudou: true, depois: 'x', aviso: 'y' }, rede: { estado: 'ponte' }, efi: { carnes: [] } });
    expect(tudo.every((x) => ['info', 'alerta', 'erro'].includes(x.tom))).toBe(true);
  });
  it('ONUs para remover saem do onu.executar', () => {
    const r = { onu: { executar: [
      { rota: 'POST /api/fttx/operacao', corpo: { onuId: 77, phyAddr: 'ZTEG1', comando: 'desautorizar' } },
      { corpo: { onuId: null, phyAddr: 'x' } }, null,
    ] } };
    expect(onusParaRemover(r)).toEqual([{ onuId: '77', serial: 'ZTEG1' }]);
    expect(onusParaRemover({})).toEqual([]);
  });
});

describe('pagina Pendencias do cadastro', () => {
  it('abas pela permissao', () => {
    expect(abasCadastro().map((a) => a.valor)).toEqual(['divergencias', 'aplicar', 'recolhimentos']);
    expect(abasCadastro((p) => p === 'atendimento.ver').map((a) => a.valor)).toEqual(['recolhimentos']);
    expect(abasCadastro(() => false)).toEqual([]);
  });
  it('campo e valor em texto; vazio e um valor', () => {
    expect(rotuloCampo('vencimento_dia')).toBe('Dia de vencimento');
    expect(rotuloCampo('outro')).toBe('outro');
    expect(rotuloCampo(undefined)).toBe('');
    expect(valorCampo('status', 'suspenso')).toBe('Suspenso');
    expect(valorCampo('vencimento_dia', 10)).toBe('dia 10');
    expect(valorCampo('plano_sgp_id', '7')).toBe('plano 7');
    expect(valorCampo('pop_id', '2')).toBe('POP 2');
    expect(valorCampo('cobranca_cliente_id', 'c9')).toBe('cliente c9 da lista');
    expect(valorCampo('cobranca_cliente_id', null)).toBe('sem ligação');
    expect(valorCampo('status', null)).toBe('vazio');
    expect(valorCampo('x', 5)).toBe('5');
  });
  it('permissao de aceitar e quem se ignora', () => {
    expect(permAceitar('status')).toBe('cliente.status');
    expect(permAceitar('pop_id')).toBe('cliente.editar');
    expect(podeIgnorar('status')).toBe(true);
    expect(podeIgnorar('cobranca_cliente_id')).toBe(false);
  });
  it('contexto da divergencia: ligacao em revisao, painel na frente, comum', () => {
    expect(contextoDivergencia({ campo: 'cobranca_cliente_id' })).toMatch(/ligação/);
    expect(contextoDivergencia({ campo: 'status', motivo: 'painel_mais_novo' })).toMatch(/ignorar mantém o do painel/);
    expect(contextoDivergencia({ campo: 'status' })).toMatch(/Aceitar traz o do SGP/);
    expect(contextoDivergencia(null)).toMatch(/Aceitar/);
    expect(chaveDivergencia({ contrato_id: '1', campo: 'status' })).toBe('1:status');
  });
  it('lista cortada: flag do backend ou pagina cheia', () => {
    expect(listaTruncada({ truncado: true }, [], 200)).toBe(true);
    expect(listaTruncada({}, new Array(200).fill(0), 200)).toBe(true);
    expect(listaTruncada({}, [1], 200)).toBe(false);
    expect(listaTruncada(null, null, 200)).toBe(false);
  });
  it('tipo, campos e equipamentos em texto', () => {
    expect(rotuloTipo('status')).toBe('Status');
    expect(rotuloTipo('xpto')).toBe('xpto');
    expect(rotuloTipo(undefined)).toBe('Outro');
    expect(textoCampos({ status: 'suspenso', vencimento_dia: null })).toBe('Status → Suspenso · Dia de vencimento → vazio');
    expect(textoCampos({ foo: 1 })).toBe('foo → 1');
    expect(textoCampos(null)).toBe('');
    // Fatia A4: tarefas de dinheiro do contrato.
    expect(rotuloTipo('valor')).toBe('Valor');
    expect(rotuloTipo('excecoes')).toBe('Exceções');
    expect(textoCampos({ valor_mensal_centavos: 8990, competencia: '2026-12' }).replace(/\s/g, ' ')).toBe('Valor mensal → R$ 89,90 · A partir de → 12/2026');
    expect(textoCampos({ nao_suspende_auto: true, nao_cancela_auto: false })).toBe('Não suspende automático → marcado · Não cancela automático → desmarcado');
    expect(textoEquipamentos([{ serial: 'ZTEG1', login: 'ana' }, { serial: 'ZTEG2' }, { login: 'so-login' }, {}])).toBe('ZTEG1 (login ana), ZTEG2, login so-login');
    expect(textoEquipamentos([])).toMatch(/sem equipamento/);
    expect(textoEquipamentos(null)).toMatch(/sem equipamento/);
  });
});

describe('revisao do PR #44', () => {
  const erro = (status, codigo) => Object.assign(new Error('x'), { status, corpo: { codigo } });
  it('usar_cancelamento e valor_mudou viram frase', () => {
    expect(textoErroCadastro(erro(409, 'usar_cancelamento'))).toMatch(/fluxo de cancelamento/);
    expect(textoErroCadastro(erro(409, 'valor_mudou'))).toMatch(/valor do SGP mudou/);
  });
  it('status cancelado no SGP pede o fluxo de cancelamento; o resto nao', () => {
    expect(pedeFluxoCancelamento({ campo: 'status', sgp: 'cancelado' })).toBe(true);
    expect(pedeFluxoCancelamento({ campo: 'status', sgp: 'suspenso' })).toBe(false);
    expect(pedeFluxoCancelamento({ campo: 'pop_id', sgp: 'cancelado' })).toBe(false);
    expect(pedeFluxoCancelamento(null)).toBe(false);
  });
  it('ONU sem serial: lista, numero, true, codigo, ou item de executar sem phyAddr', () => {
    expect(onusSemSerial({ onu: { onu_sem_serial: [{ login: 'a' }, { login: 'b' }] } })).toBe(2);
    expect(onusSemSerial({ onu: { onu_sem_serial: 3 } })).toBe(3);
    expect(onusSemSerial({ onu: { onu_sem_serial: true } })).toBe(1);
    expect(onusSemSerial({ onu: { codigo: 'onu_sem_serial' } })).toBe(1);
    expect(onusSemSerial({ onu: { executar: [{ corpo: { onuId: '7', phyAddr: null } }, { corpo: { onuId: '8', phyAddr: 'S' } }] } })).toBe(1);
    expect(onusSemSerial({ onu: { onu_sem_serial: false } })).toBe(0);
    expect(onusSemSerial({})).toBe(0);
    expect(onusSemSerial(null)).toBe(0);
  });
  it('ONU sem serial vira linha ambar com link para a tela de ONUs (singular e plural)', () => {
    const um = avisosDaResposta({ onu: { onu_sem_serial: true } });
    expect(um).toEqual([expect.objectContaining({ tom: 'alerta', link: '/painel/rede?aba=olt', texto: expect.stringMatching(/^Uma ONU .* não tem serial/) })]);
    expect(avisosDaResposta({ onu: { onu_sem_serial: 2 } })[0].texto).toMatch(/^2 ONUs .* não têm serial/);
  });
  it('frase do backend sem ponto ganha ponto antes de emendar', () => {
    expect(avisosDaResposta({ rede: { estado: 'aplicar_no_sgp', mensagem: 'Mude no SGP: x (ponte desligada)' } })[0].texto)
      .toBe('Mude no SGP: x (ponte desligada). Ficou em "Aplicar no SGP".');
  });
});
