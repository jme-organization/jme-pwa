import { describe, it, expect } from 'vitest';
import {
  apagarRascunhoChecklist, comodatoParaEnviar, corpoConcluir, errosComodatoConcluir, errosConcluir, faltandoLocal, gravarRascunhoChecklist,
  itensChecklistParaSalvar, lerNumero, lerRascunhoChecklist, linhasRespostas, motivoAceitaComodato, opcoesDoTexto, problemaChecklist,
  respostasParaEnviar, textoFaltando, valorParaEnviar,
} from './osChecklist';

const ITENS = [
  { id: 'serial', nome: 'Serial da ONU', tipo: 'texto', obrigatorio: true, ativo: true },
  { id: 'rx', nome: 'Rx (dBm)', tipo: 'numero', obrigatorio: true, ativo: true },
  { id: 'ok', nome: 'Cliente navegando', tipo: 'marcar', obrigatorio: true, ativo: true },
  { id: 'causa', nome: 'Causa', tipo: 'opcao', obrigatorio: false, ativo: true, opcoes: [{ id: 'drop', nome: 'Drop' }, { id: 'onu', nome: 'ONU' }] },
  { id: 'foto_rx', nome: 'Foto da potência', tipo: 'foto', obrigatorio: true, ativo: true },
  { id: 'velho', nome: 'Velho', tipo: 'texto', obrigatorio: true, ativo: false },
];

function armazemDeMentira() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

describe('rascunho do checklist no aparelho', () => {
  it('grava, le e apaga por OS; rascunho vazio nao ocupa lugar', () => {
    const a = armazemDeMentira();
    gravarRascunhoChecklist('s1', { respostas: { serial: 'ZTE1', rx: '' }, recebido: 'Maria' }, a);
    expect(lerRascunhoChecklist('s1', a)).toEqual({
      respostas: { serial: 'ZTE1' }, recebido: 'Maria', parentesco: '', justificativa: '', comodato: [], comodatoDevolvido: false,
    });
    expect(lerRascunhoChecklist('s2', a).respostas).toEqual({});
    gravarRascunhoChecklist('s1', { respostas: {} }, a);
    expect(a.m.size).toBe(0);
    gravarRascunhoChecklist('s1', { respostas: { ok: true } }, a);
    apagarRascunhoChecklist('s1', a);
    expect(a.m.size).toBe(0);
  });

  it('lixo ou storage quebrado nao derruba', () => {
    const a = armazemDeMentira();
    a.setItem('jme_os_checklist:s1', '{nao e json');
    expect(lerRascunhoChecklist('s1', a).respostas).toEqual({});
    const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('cheio'); }, removeItem: () => {} };
    expect(lerRascunhoChecklist('s1', quebrado).recebido).toBe('');
    expect(() => gravarRascunhoChecklist('s1', { respostas: { a: 1 } }, quebrado)).not.toThrow();
  });
});

describe('respostas para o servidor', () => {
  it('converte cada tipo e nunca manda foto nem item desativado', () => {
    expect(lerNumero('-19,5')).toBe(-19.5);
    expect(lerNumero('')).toBeNull();
    expect(Number.isNaN(lerNumero('12a'))).toBe(true);
    expect(valorParaEnviar(ITENS[1], 'abc').erro).toMatch(/número/);
    expect(valorParaEnviar(ITENS[3], 'zzz').valor).toBeUndefined();
    const r = respostasParaEnviar(ITENS, { serial: '  ZTE1 ', rx: '-20,1', ok: true, causa: 'onu', foto_rx: 'x', velho: 'y', estranho: 'z' });
    expect(r).toEqual({ checklist: { serial: 'ZTE1', rx: -20.1, ok: true, causa: 'onu' }, erros: {} });
    expect(respostasParaEnviar(ITENS, { rx: '1e' }).erros).toEqual({ rx: expect.any(String) });
  });

  it('faltandoLocal: obrigatorio sem resposta, marcar desmarcado e foto sem foto', () => {
    const f = faltandoLocal(ITENS, { serial: 'ZTE1', ok: false }, { foto_rx: 0 });
    expect(f.map((x) => x.id)).toEqual(['rx', 'ok', 'foto_rx']);
    expect(faltandoLocal(ITENS, { serial: 'a', rx: '1', ok: true }, { foto_rx: 1 })).toEqual([]);
    expect(textoFaltando(f)).toBe('Falta: Rx (dBm), Cliente navegando, Foto da potência.');
    expect(textoFaltando([])).toBe('');
  });

  it('corpo do concluir: so o que foi preenchido; justificativa so com o campo na tela', () => {
    const rascunho = { respostas: { serial: 'ZTE1' }, recebido: ' Maria ', parentesco: 'mãe', justificativa: 'armazenamento fora do ar' };
    expect(corpoConcluir({ servico: ' Troquei ', rascunho, itens: ITENS })).toEqual({
      servico_prestado: 'Troquei', recebido_por: { nome: 'Maria', parentesco: 'mãe' }, checklist: { serial: 'ZTE1' },
    });
    expect(corpoConcluir({ rascunho, itens: ITENS, comJustificativa: true }).justificativa_sem_foto).toBe('armazenamento fora do ar');
    expect(corpoConcluir({ rascunho: { respostas: {}, recebido: '', parentesco: '', justificativa: '' } })).toEqual({});
  });

  it('erros do concluir: nome curto, parentesco sem nome, justificativa curta', () => {
    expect(errosConcluir({ recebido: 'M' }).recebido).toBeTruthy();
    expect(errosConcluir({ recebido: '', parentesco: 'mãe' }).recebido).toBeTruthy();
    expect(errosConcluir({ justificativa: 'curta' }, { comJustificativa: true }).justificativa).toBeTruthy();
    expect(errosConcluir({ justificativa: 'curta' })).toEqual({});
  });

  it('linhas para ler na gaveta (inclui respostas de itens que nao existem mais na lista)', () => {
    expect(linhasRespostas(ITENS, { serial: 'ZTE1', rx: -19.5, ok: true, causa: 'drop', item_removido: 'valor antigo', flag_antiga: false, num_antigo: -22.5, nulo: null })).toEqual([
      { id: 'serial', nome: 'Serial da ONU', texto: 'ZTE1' },
      { id: 'rx', nome: 'Rx (dBm)', texto: '-19,5' },
      { id: 'ok', nome: 'Cliente navegando', texto: 'Feito' },
      { id: 'causa', nome: 'Causa', texto: 'Drop' },
      { id: 'item_removido', nome: 'item_removido', texto: 'valor antigo' },
      { id: 'flag_antiga', nome: 'flag_antiga', texto: 'Não feito' },
      { id: 'num_antigo', nome: 'num_antigo', texto: '-22,5' },
    ]);
  });
});

describe('cadastro de checklists', () => {
  it('opcoes uma por linha: nome igual ou linha apenas renomeada mantem o id', () => {
    const antigas = [{ id: 'drop', nome: 'Drop rompido' }, { id: 'onu', nome: 'ONU queimada' }];
    // Nome igual mantem id, linha nova ganha id proprio
    expect(opcoesDoTexto('Drop rompido\n\nConector sujo\nconector sujo\n', [{ id: 'drop', nome: 'Drop rompido' }])).toEqual([
      { id: 'drop', nome: 'Drop rompido' }, { id: 'conector_sujo', nome: 'Conector sujo' },
    ]);
    // Renomear a linha 1 mantem o id 'drop' enquanto a linha 2 mantem 'onu'
    expect(opcoesDoTexto('Drop partido na rua\nONU queimada', antigas)).toEqual([
      { id: 'drop', nome: 'Drop partido na rua' }, { id: 'onu', nome: 'ONU queimada' },
    ]);
    // Reordenar mantem os ids originais pelo nome; inserir nova no topo nao rouba id
    expect(opcoesDoTexto('ONU queimada\nDrop rompido', antigas)).toEqual([
      { id: 'onu', nome: 'ONU queimada' }, { id: 'drop', nome: 'Drop rompido' },
    ]);
    expect(opcoesDoTexto('Nova causa\nDrop rompido\nONU queimada', antigas)).toEqual([
      { id: 'nova_causa', nome: 'Nova causa' }, { id: 'drop', nome: 'Drop rompido' }, { id: 'onu', nome: 'ONU queimada' },
    ]);
  });

  it('itens para salvar e problemas antes do PUT', () => {
    const itens = [
      { id: 'a', nome: ' A ', tipo: 'marcar', obrigatorio: true, ativo: true, opcoesTexto: 'x' },
      { id: 'b', nome: 'B', tipo: 'opcao', ativo: false, opcoes: [{ id: 'x', nome: 'X' }, { id: 'y', nome: 'Y' }] },
    ];
    expect(itensChecklistParaSalvar(itens)).toEqual([
      { id: 'a', nome: 'A', tipo: 'marcar', obrigatorio: true, ativo: true },
      { id: 'b', nome: 'B', tipo: 'opcao', obrigatorio: false, ativo: false, opcoes: [{ id: 'x', nome: 'X' }, { id: 'y', nome: 'Y' }] },
    ]);
    expect(problemaChecklist(itens)).toBeNull();
    expect(problemaChecklist([{ id: 'c', nome: 'C', tipo: 'opcao', opcoes: [{ id: 'x', nome: 'X' }] }])).toMatch(/2 a 20/);
    expect(problemaChecklist([{ id: 'c', nome: ' ', tipo: 'texto' }])).toMatch(/nome/);
    expect(problemaChecklist(Array.from({ length: 31 }, (_, i) => ({ id: `i${i}`, nome: 'x', tipo: 'texto' })))).toMatch(/30/);
  });
});

describe('fatia E4: comodato e devolucao no concluir', () => {
  it('motivoAceitaComodato so instalacao e troca_equipamento', () => {
    expect(motivoAceitaComodato('instalacao')).toBe(true);
    expect(motivoAceitaComodato('troca_equipamento')).toBe(true);
    expect(motivoAceitaComodato('reparo')).toBe(false);
    expect(motivoAceitaComodato('recolhimento')).toBe(false);
  });

  it('valida comodato preenchido (ignora linha vazia, barra repetido) e monta corpoConcluir', () => {
    expect(errosComodatoConcluir([{ tipo: 'onu', serial: '', mac: '', modelo: '', observacao: '' }])).toEqual({});
    expect(errosComodatoConcluir([{ tipo: 'onu', modelo: 'F660', serial: '', mac: '' }])['comodato.0.serial']).toMatch(/Serial ou MAC/);
    expect(errosComodatoConcluir([
      { tipo: 'onu', serial: 'zteg1234' },
      { tipo: 'onu', serial: 'ZTEG1234' },
    ])['comodato.1.serial']).toMatch(/repetido/);
    expect(comodatoParaEnviar([
      { tipo: 'onu', serial: ' zteg 1234 ', modelo: ' F660 ' },
      { tipo: 'roteador', serial: '', mac: '' },
    ])).toEqual([{ tipo: 'onu', modelo: 'F660', serial: 'ZTEG1234' }]);

    const cInst = corpoConcluir({
      rascunho: { respostas: {}, recebido: '', parentesco: '', justificativa: '', comodato: [{ tipo: 'onu', serial: 'ZTEG1234' }], comodatoDevolvido: true },
      aceitaComodato: true,
      temRecolhimentoComodato: false,
    });
    expect(cInst).toEqual({ comodato: [{ tipo: 'onu', serial: 'ZTEG1234' }] });

    const cRec = corpoConcluir({
      rascunho: { respostas: {}, recebido: '', parentesco: '', justificativa: '', comodato: [{ tipo: 'onu', serial: 'ZTEG1234' }], comodatoDevolvido: true },
      aceitaComodato: false,
      temRecolhimentoComodato: true,
    });
    expect(cRec).toEqual({ comodato_devolvido: true });
  });

  it('rascunho guarda comodato e comodatoDevolvido no aparelho', () => {
    const a = armazemDeMentira();
    gravarRascunhoChecklist('s2', { comodato: [{ tipo: 'onu', serial: 'ZTEG9' }], comodatoDevolvido: true }, a);
    expect(lerRascunhoChecklist('s2', a)).toMatchObject({
      comodato: [{ tipo: 'onu', serial: 'ZTEG9', modelo: '', mac: '', observacao: '' }],
      comodatoDevolvido: true,
    });
  });
});
