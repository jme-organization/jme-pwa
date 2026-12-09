import { describe, it, expect } from 'vitest';
import {
  conferirArquivo, formatoDosBytes, base64DosBytes, corpoDocumento, textoTamanho, metaDocumento,
  validarListaNegra, corpoListaNegra, lerDocumento,
  validarComodato, corpoComodato, estadoComodato, metaComodato,
  validarPessoaNova, quemDaPessoaNova, corpoTitular, debitoDoTitular, textoDebito, avisosTitular,
  confirmacaoClienteBate, textoBloqueio, textoErroA5, novaChaveA5, erroMotivo,
  diasOfertados, textoDias, validarDias, fidelidadesOfertadas, textoFidelidade, validarFidelidade, corpoFidelidade, formFidelidade,
} from './cadastroA5';

const CPF = '52998224725';
const arquivo = (nome, tipo, tamanho) => ({ name: nome, type: tipo, size: tamanho });
const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

describe('documentos', () => {
  it('confere tamanho e tipo antes de ler (5 MB, PDF/JPG/PNG)', () => {
    expect(conferirArquivo(null)).toMatch(/Escolha/);
    expect(conferirArquivo(arquivo('rg.pdf', 'application/pdf', 0))).toMatch(/vazio/);
    expect(conferirArquivo(arquivo('rg.pdf', 'application/pdf', 6 * 1024 * 1024))).toMatch(/limite é 5 MB/);
    expect(conferirArquivo(arquivo('rg.exe', 'application/octet-stream', 100))).toBe('Só PDF, JPG ou PNG.');
    expect(conferirArquivo(arquivo('foto.JPEG', '', 100))).toBeNull();
    expect(conferirArquivo(arquivo('x', 'image/png', 5 * 1024 * 1024))).toBeNull();
  });

  it('tipo pelos primeiros bytes (o mesmo teste do backend)', () => {
    expect(formatoDosBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe('pdf');
    expect(formatoDosBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(formatoDosBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(formatoDosBytes(new Uint8Array([0x4d, 0x5a, 0x90]))).toBeNull(); // executavel com nome .pdf
  });

  it('base64 em pedaços e corpo do envio', () => {
    expect(base64DosBytes(new Uint8Array([104, 105]))).toBe('aGk=');
    const grande = new Uint8Array(70000).fill(65);
    expect(base64DosBytes(grande).length).toBe(Math.ceil(70000 / 3) * 4);
    expect(corpoDocumento({ tipo: 'rg', descricao: ' frente ', contratoId: 7, nomeArquivo: 'rg.pdf', mime: 'application/pdf', base64: 'AA==' }))
      .toEqual({ tipo: 'rg', descricao: 'frente', contrato_id: '7', nome_arquivo: 'rg.pdf', mime: 'application/pdf', conteudo_base64: 'AA==' });
    expect(corpoDocumento({ tipo: 'foto', base64: 'AA==' })).not.toHaveProperty('contrato_id');
  });

  it('tamanho e linha de apoio', () => {
    expect(textoTamanho(1536 * 1024)).toBe('1,5 MB');
    expect(textoTamanho(300)).toBe('1 KB');
    expect(metaDocumento({ formato: 'pdf', tamanho_bytes: 2048, usuario_nome: 'Ana' })).toBe('PDF · 2 KB · por Ana');
  });
});

describe('lista negra', () => {
  it('CPF ou CNPJ válido e motivo de 3 letras', () => {
    expect(validarListaNegra({ documento: '123', motivo: 'x' })).toEqual({ documento: expect.any(String), motivo: expect.any(String) });
    expect(validarListaNegra({ documento: '529.982.247-25', motivo: 'calote' })).toEqual({});
    expect(corpoListaNegra({ documento: '529.982.247-25', motivo: ' calote ' })).toEqual({ cpfcnpj: CPF, motivo: 'calote' });
    expect(lerDocumento('11.222.333/0001-81')?.tipo).toBe('PJ');
  });
});

describe('comodato', () => {
  it('serial ou MAC obrigatório; valor só com financeiro', () => {
    expect(validarComodato({ tipo: 'onu', serial: '', mac: '' }).serial).toMatch(/Serial ou MAC/);
    expect(validarComodato({ tipo: 'onu', serial: 'zt', mac: '' }).serial).toMatch(/4 a 40/);
    expect(validarComodato({ tipo: 'onu', serial: '', mac: 'AA:BB' }).mac).toMatch(/MAC inválido/);
    expect(validarComodato({ tipo: 'onu', serial: 'ZTEG1234', valor: 'abc' }, { comValor: true }).valor).toBeTruthy();
    expect(validarComodato({ tipo: 'onu', serial: 'ZTEG1234', valor: 'abc' }, { comValor: false })).toEqual({});
    const f = { tipo: 'roteador', modelo: ' AX3 ', serial: ' zteg 1234 ', mac: 'aa-bb-cc-dd-ee-ff', valor: '250,00', data: '2026-12-01', observacao: '' };
    expect(corpoComodato(f, { comValor: true })).toEqual({ tipo: 'roteador', modelo: 'AX3', serial: 'ZTEG1234', mac: 'AA:BB:CC:DD:EE:FF', valor_reposicao_centavos: 25000, data_entrega: '2026-12-01' });
    expect(corpoComodato(f, { comValor: false })).not.toHaveProperty('valor_reposicao_centavos');
  });

  it('situação com texto e cor; valor de reposição só com dinheiro', () => {
    expect(estadoComodato('recolhimento_aberto')).toEqual({ rotulo: 'Recolher', classe: 'badge-cmd--recolher' });
    expect(estadoComodato('perdido').classe).toBe('badge-cmd--perdido');
    const item = { data_entrega: '2026-12-01', valor_reposicao_centavos: 25000 };
    expect(metaComodato(item, { comValor: true })).toMatch(/reposição R\$\s?250,00/);
    expect(metaComodato(item, { comValor: false })).toBe('entregue 01/12/2026');
  });
});

describe('troca de titular', () => {
  it('pessoa nova: o mesmo passo ① do wizard', () => {
    expect(Object.keys(validarPessoaNova({ tipo: 'PF', nome: 'Jo', cpfcnpj: '1', celular: '81' }))).toEqual(['nome', 'cpfcnpj', 'celular']);
    expect(validarPessoaNova({ tipo: 'PF', nome: 'Joana', cpfcnpj: '529.982.247-25', celular: '(81) 99999-0000', email: '' })).toEqual({});
    expect(quemDaPessoaNova({ tipo: 'PF', nome: ' Joana ', cpfcnpj: '529.982.247-25', celular: '(81) 99999-0000', email: 'J@X.COM' }))
      .toEqual({ tipo: 'PF', nome: 'Joana', cpfcnpj: CPF, celulares: ['81999990000'], emails: ['j@x.com'], avancado: {} });
    expect(corpoTitular({ destino: { cliente_id: '9' }, motivo: ' venda ' })).toEqual({ motivo: 'venda', novo_titular: { cliente_id: '9' } });
    expect(corpoTitular({ destino: { cliente_id: '9' }, motivo: 'venda', confirmarDebito: true }).confirmar_debito_atual).toBe(true);
  });

  it('dívida em aberto: do 409 (meses_em_aberto) ou do aviso da prévia', () => {
    const doErro = debitoDoTitular({ erro: erroHttp(409, { codigo: 'confirmar_debito_titular', status: 'pendente', meses_em_aberto: [{ mes: '11-2026', status: 'pendente' }] }) });
    expect(doErro).toEqual({ pede: true, status: 'pendente', meses: ['11/2026'] });
    expect(textoDebito(doErro)).toBe('Mês atual pendente; meses em aberto: 11/2026.');
    const daPrevia = debitoDoTitular({ simulacao: { avisos: ['confirmar_debito_titular: passa para o novo titular (status pago; meses em aberto: 10-2026, 11-2026).'] } });
    expect(daPrevia).toEqual({ pede: true, status: 'pago', meses: ['10/2026', '11/2026'] });
    expect(textoDebito(daPrevia)).toBe('Meses em aberto: 10/2026, 11/2026.');
    expect(debitoDoTitular({ simulacao: { avisos: [] } }).pede).toBe(false);
  });

  it('o que a troca faz, em frase (nunca verde)', () => {
    const a = avisosTitular({
      para: { nome: 'Joana', novo_cadastro: true }, cobranca: { cliente_id: 'c1', campos: ['nome'] },
      carne: { ativos: ['k1'] }, aplicar_no_sgp: [{ estado: 'aplicar_no_sgp' }], comodato_movido: ['q1'],
    }, { previa: true });
    const textos = a.map((x) => x.texto).join(' | ');
    expect(textos).toMatch(/Vai nascer um cadastro novo para Joana/);
    expect(textos).toMatch(/mesmo registro da lista de cobrança \(c1\)/);
    expect(textos).toMatch(/carnê Efí ativo continua no nome do titular anterior/);
    expect(textos).toMatch(/Vai virar tarefa em "Aplicar no SGP"/);
    expect(textos).toMatch(/equipamento emprestado passam/);
    expect(textos).toMatch(/Anotações e documentos ficam com a pessoa/);
    expect(a.every((x) => ['info', 'alerta'].includes(x.tom))).toBe(true);
  });
});

describe('remover cliente', () => {
  it('confirmação é o número do cliente; bloqueios em frase', () => {
    expect(confirmacaoClienteBate(' c9 ', 'c9')).toBe(true);
    expect(confirmacaoClienteBate('c8', 'c9')).toBe(false);
    expect(confirmacaoClienteBate('', '')).toBe(false);
    expect(textoBloqueio({ codigo: 'contrato_nao_cancelado', contrato_id: '7', status: 'ativo' })).toBe('Contrato 7 está ativo: cancele antes.');
    expect(textoBloqueio({ codigo: 'muitos_contratos' })).toMatch(/20 contratos ou mais/);
    expect(textoBloqueio({ codigo: 'comodato_com_cliente', itens: ['a', 'b'] })).toMatch(/2 equipamentos emprestados/);
    expect(textoBloqueio({ codigo: 'novo', mensagem: 'outra coisa' })).toBe('outra coisa');
  });
});

describe('erros e chave', () => {
  it('frases por código; rede diz que repetir é seguro', () => {
    expect(textoErroA5(erroHttp(409, { codigo: 'titular_ja_na_lista' }))).toMatch(/Nunca dois registros/);
    expect(textoErroA5(erroHttp(503, { codigo: 'armazenamento_indisponivel' }))).toMatch(/não está configurado/);
    expect(textoErroA5(erroHttp(400, { codigo: 'dia_nao_suportado_pela_cobranca', dias: [5, 7] }))).toBe('A cobrança (bot) ainda não opera o dia 5 e 7: mexa no bot antes de oferecer.');
    expect(textoErroA5(erroHttp(400, { codigo: 'dados_invalidos', erros: [{ campo: 'x', mensagem: 'ruim' }] }))).toBe('Falta corrigir: ruim.');
    expect(textoErroA5(new Error('rede'))).toMatch(/nada sai em dobro/);
    expect(novaChaveA5('doc', () => 'u')).toBe('doc-u');
    expect(novaChaveA5('doc', () => null)).toMatch(/^doc-[a-z0-9]+-[a-z0-9]+$/);
    expect(erroMotivo('ab')).toMatch(/3 letras/);
    expect(erroMotivo('abc')).toBeNull();
  });
});

describe('ofertados', () => {
  it('dias do servidor e texto', () => {
    expect(diasOfertados({ dias: [20, 10, 10, 40, 'x'] })).toEqual([10, 20]);
    expect(diasOfertados({ dias: [] })).toBeNull();
    expect(diasOfertados(null)).toBeNull();
    expect(textoDias([10, 20, 30])).toBe('10, 20 e 30');
    expect(validarDias([])).toMatch(/pelo menos um/);
  });

  it('fidelidades: só ativas, ordenadas; corpo do PUT só com o que mudou + versão', () => {
    expect(fidelidadesOfertadas([{ meses: 24 }, { meses: 12, ativo: false }, { meses: 6 }, { meses: 'x' }]).map((f) => f.meses)).toEqual([6, 24]);
    expect(textoFidelidade({ meses: 12, multa_centavos: 30000 })).toMatch(/12 meses · multa R\$\s?300,00/);
    expect(textoFidelidade({ meses: 1 })).toBe('1 mês');
    expect(Object.keys(validarFidelidade({ nome: 'ab', meses: '40', multa: 'x' }))).toEqual(['nome', 'meses', 'multa']);
    expect(corpoFidelidade({ nome: 'Fid 12', meses: '12', multa: '', ativo: true })).toEqual({ nome: 'Fid 12', meses: 12, multa_centavos: null, ativo: true });
    const base = { id: 'f1', nome: 'Fid 12', meses: 12, multa_centavos: 30000, ativo: true, versao: 3 };
    expect(corpoFidelidade({ ...formFidelidade(base), meses: '18' }, base)).toEqual({ meses: 18, versao: 3 });
    expect(corpoFidelidade(formFidelidade(base), base)).toEqual({});
  });
});

describe('ficha de cliente removido', () => {
  it('os blocos do cliente ficam só leitura', async () => {
    const { regraBloco } = await import('./edicaoCadastro');
    expect(regraBloco('dados', { cliente: { removido: { em: 'x' } }, pode: () => true })).toEqual({ editavel: false, nota: 'Cliente removido do cadastro: só leitura.' });
    expect(regraBloco('dados', { cliente: {}, pode: () => true }).editavel).toBe(true);
  });
});
