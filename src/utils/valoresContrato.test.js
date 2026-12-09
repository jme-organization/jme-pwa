import { describe, it, expect } from 'vitest';
import {
  formDinheiro, corpoDinheiro, validarDinheiro, linhasDinheiro, previaValores, parcelasIsentas, textoAjuste, textoIsencao,
  ajusteNovo, somarMeses, valorMudancaDinheiro,
} from './valoresContrato';
import {
  formFinanceiro, corpoFinanceiro, validarFinanceiro, linhasMudanca, avisosDaEdicao, lerErroEdicao, carnesDaOferta, clienteCancelarParcelas,
} from './edicaoCadastro';

const esp = (s) => String(s).replace(/\s/g, ' ');
const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

const K = {
  id: '101', versao: 3, plano_id: '7', plano_nome: 'Fibra 300', valor_centavos: 9990, vencimento_dia: 10, forma_cobranca: 'boleto_pix',
  ajustes: [{ id: 'aj1', tipo: 'desconto', valor_centavos: 1000, inicio: '2026-12', fim: null, motivo: 'fidelidade' }],
  isencao: null, nao_suspende_auto: false,
  valores: { competencia: '2026-12', efetivo_centavos: 8990 },
};

describe('dinheiro do contrato — corpo', () => {
  it('form intocado nao manda nada', () => {
    expect(corpoDinheiro(formDinheiro(K), K)).toEqual({});
    expect(corpoFinanceiro(formFinanceiro(K), K)).toEqual({});
  });

  it('valor de tabela e diferenciado em centavos, com motivo; diferenciado vazio = null', () => {
    const f = { ...formDinheiro(K), valor: '109,90', diferenciado: '89,90', motivo: ' acordo ' };
    expect(corpoDinheiro(f, K)).toEqual({ valor_centavos: 10990, valor_diferenciado_centavos: 8990, motivo: 'acordo' });
    const comDif = { ...K, valor_diferenciado_centavos: 8990 };
    expect(corpoDinheiro({ ...formDinheiro(comDif), diferenciado: '', motivo: 'volta ao normal' }, comDif))
      .toEqual({ valor_diferenciado_centavos: null, motivo: 'volta ao normal' });
  });

  it('ajustes: remover por id, adicionar fixo (fim null) e temporario (com fim)', () => {
    const f = {
      ...formDinheiro(K), ajustesRemover: ['aj1'],
      ajustesNovos: [
        { ...ajusteNovo(), valor: '15', motivo: 'promo' },
        { tipo: 'acrescimo', valor: '20,00', duracao: 'temporario', inicio: '2027-01', fim: '2027-03', motivo: 'roteador' },
      ],
    };
    expect(corpoDinheiro(f, K)).toEqual({
      ajustes_remover: ['aj1'],
      ajustes_adicionar: [
        { tipo: 'desconto', valor_centavos: 1500, inicio: null, fim: null, motivo: 'promo' },
        { tipo: 'acrescimo', valor_centavos: 2000, inicio: '2027-01', fim: '2027-03', motivo: 'roteador' },
      ],
    });
  });

  it('isencao: dar (sem inicio = proximo mes em aberto), encerrar = null; excecoes so quando mudam', () => {
    const dar = { ...formDinheiro(K), isencaoAcao: 'dar', isencao: { percentual: '100', motivo: 'enchente', inicio: '', fim: '2027-02' } };
    expect(corpoDinheiro(dar, K)).toEqual({ isencao: { percentual: 100, motivo: 'enchente', fim: '2027-02' } });
    expect(corpoDinheiro({ ...formDinheiro(K), isencaoAcao: 'encerrar' }, K)).toEqual({ isencao: null });
    expect(corpoDinheiro({ ...formDinheiro(K), nao_suspende_auto: true }, K)).toEqual({ nao_suspende_auto: true });
  });
});

describe('dinheiro do contrato — validar (mesmos nomes de campo do backend)', () => {
  it('valor muda pede motivo; plano e valor juntos nao vao', () => {
    const f = { ...formFinanceiro(K), valor: '109,90' };
    expect(validarFinanceiro(f, K)).toEqual({ motivo: expect.stringMatching(/motivo/) });
    expect(validarFinanceiro({ ...f, motivo: 'reajuste', plano_id: '8' }, K)).toEqual({ plano_id: expect.stringMatching(/pedidos separados/) });
    expect(validarDinheiro({ ...formDinheiro(K), valor: 'abc', motivo: 'xxx' }, K)).toEqual({ valor_centavos: expect.any(String) });
  });

  it('ajuste: valor, motivo e fim do temporario', () => {
    const f = { ...formDinheiro(K), ajustesNovos: [{ ...ajusteNovo(), duracao: 'temporario', inicio: '2027-03', fim: '2027-01' }] };
    const e = validarDinheiro(f, K);
    expect(Object.keys(e).sort()).toEqual(['ajustes_adicionar.0.fim', 'ajustes_adicionar.0.motivo', 'ajustes_adicionar.0.valor_centavos']);
  });

  it('isencao: percentual 1-100, fim obrigatorio, no maximo 24 meses', () => {
    const base = { ...formDinheiro(K), isencaoAcao: 'dar' };
    expect(Object.keys(validarDinheiro({ ...base, isencao: { percentual: '0', motivo: '', inicio: '', fim: '' } }, K)).sort())
      .toEqual(['isencao.fim', 'isencao.motivo', 'isencao.percentual']);
    expect(validarDinheiro({ ...base, isencao: { percentual: '50', motivo: 'obra', inicio: '2027-01', fim: '2029-01' } }, K))
      .toEqual({ 'isencao.fim': 'No máximo 24 meses.' });
    expect(validarDinheiro({ ...base, isencao: { percentual: '50', motivo: 'obra', inicio: '2027-01', fim: '2028-12' } }, K)).toEqual({});
    expect(somarMeses('2026-12', 2)).toBe('2027-02');
  });
});

describe('dinheiro do contrato — leitura e previa', () => {
  it('linhas: valor do mes (so leitura), tabela, diferenciado, ajustes, isencao, excecoes', () => {
    const l = linhasDinheiro(K);
    expect(l.map((x) => x.chave)).toEqual(['valor_mes', 'valor_tabela', 'valor_diferenciado', 'ajustes', 'isencao', 'excecoes']);
    expect(l[0]).toMatchObject({ rotulo: 'Valor do mês (12/2026)', din: true, soLeitura: true });
    expect(esp(l[3].valor)).toBe('Desconto R$ 10,00 · fixo desde 12/2026');
    expect(l[2].valor).toBe('Não tem (vale o de tabela)');
    expect(linhasDinheiro(K, { verDinheiro: false }).map((x) => x.chave)).toEqual(['excecoes']);
    expect(esp(textoAjuste({ tipo: 'acrescimo', valor_centavos: 500, inicio: '2027-01', fim: '2027-02' }))).toBe('Acréscimo R$ 5,00 · de 01/2027 até 02/2027');
    expect(textoIsencao({ percentual: 100, inicio: '2026-12', fim: '2027-02' })).toBe('100% (isenção total) de 12/2026 até 02/2027');
  });

  it('mudancas do dinheiro em frase', () => {
    expect(linhasMudanca([
      { campo: 'valor_diferenciado_centavos', antes: null, depois: 8990 },
      { campo: 'isencao', antes: null, depois: { percentual: 50, inicio: '2027-01', fim: '2027-03' } },
      { campo: 'nao_suspende_auto', antes: false, depois: true },
      { campo: 'ajustes_historico', antes: [], depois: [] },
    ]).map((m) => ({ ...m, depois: esp(m.depois) }))).toEqual([
      { rotulo: 'Valor diferenciado', antes: 'sem diferenciado', depois: 'R$ 89,90' },
      { rotulo: 'Isenção', antes: 'nenhuma', depois: '50% de 01/2027 até 03/2027' },
      { rotulo: 'Não suspende automático', antes: 'desmarcado', depois: 'marcado' },
    ]);
    expect(valorMudancaDinheiro('plano_id', '7')).toBeUndefined();
  });

  it('previa: antes/depois do mes e a serie so quando varia', () => {
    const r = {
      valores: {
        competencia: '2026-12', antes: { efetivo_centavos: 9990 }, depois: { efetivo_centavos: 0 }, constante: false,
        proximos: [{ competencia: '2026-12', efetivo_centavos: 0 }, { competencia: '2027-01', efetivo_centavos: 9990 }],
      },
    };
    expect(previaValores(r)).toEqual({
      competencia: '2026-12', antes: 9990, depois: 0, constante: false,
      serie: [{ competencia: '2026-12', valor: 0 }, { competencia: '2027-01', valor: 9990 }],
    });
    expect(previaValores({ valores: { ...r.valores, constante: true } }).serie).toEqual([]);
    expect(previaValores({})).toBeNull();
  });
});

describe('dinheiro do contrato — ofertas e avisos da resposta', () => {
  const R = {
    cobranca: { cliente_id: 'c1', campos: ['valor_centavos'] },
    isencao_total: {
      marcadas: ['2026-12', '2027-01'], removidas: [], puladas: [{ competencia: '2026-11', status: 'pago' }],
      carne: {
        oferta: 'cancelar_parcelas_isentas', competencias: ['2026-12', '2027-01'], carnes: ['k1'],
        cancelar: { rota: 'POST /api/efi/cliente/c%201/cancelar-parcelas', corpo: { competencias: ['2026-12', '2027-01'], motivo: 'isencao', confirmar: true } },
      },
    },
    avisos: ['isencao_total_marcada: 2026-12, 2027-01 marcado(s) como isento na lista de cobranca (o bot nao cobra esses meses).', 'excecoes_so_dado: ...', 'valor_aguarda_carne: ...'],
  };

  it('cancelar so as parcelas dos meses isentos: cliente e competencias', () => {
    expect(parcelasIsentas(R)).toEqual({ clienteId: 'c 1', competencias: ['2026-12', '2027-01'] });
    expect(parcelasIsentas({})).toBeNull();
  });

  it('avisos novos em frase (previa no futuro, salvo no passado)', () => {
    const textos = avisosDaEdicao(R).map((a) => a.texto);
    expect(textos).toContain('Ficaram isentos na lista de cobrança (o bot não cobra): 12/2026, 01/2027.');
    expect(textos).toContain('O valor na lista de cobrança continua o antigo até o carnê Efí ser substituído.');
    expect(textos.some((t) => /hoje quem suspende sozinho é o SGP/.test(t))).toBe(true);
    expect(textos.some((t) => /Meses já pagos .* 11\/2026/.test(t))).toBe(true);
    expect(textos.some((t) => /boletos dos meses isentos continuam valendo/.test(t))).toBe(true);
    expect(avisosDaEdicao(R, { previa: true }).map((a) => a.texto)).toContain('Vão ficar isentos na lista de cobrança (o bot não cobra): 12/2026, 01/2027.');
  });

  it('carne: substituicao leva o valor novo; oferta manual vira botao "a mao"; cancelar so com valor zero', () => {
    const sub = { carne: { oferta: 'substituir_carne', motivo: 'troca_preco', carnes: [{ carne_id: 'k1', simular: { corpo: { motivo: 'troca_preco', cliente_id: 'c1', parcelas: 8, valor_centavos: 10990 } } }] } };
    expect(carnesDaOferta(sub)[0]).toMatchObject({ carneId: 'k1', motivo: 'troca_preco', valorCentavos: 10990, manual: false });
    const manual = {
      carne: {
        oferta: 'revisar_carne_manual', carnes: ['k2'], simular: [{ carne_id: 'k2', corpo: { motivo: 'troca_preco', cliente_id: 'c1' } }],
        cancelar_parcelas: { cancelar: { rota: 'POST /api/efi/cliente/c1/cancelar-parcelas' } },
      },
      valores: { depois: { efetivo_centavos: 5000 } },
    };
    expect(carnesDaOferta(manual)).toEqual([expect.objectContaining({ carneId: 'k2', clienteId: 'c1', motivo: 'troca_preco', manual: true, valorCentavos: null })]);
    expect(clienteCancelarParcelas(manual)).toBeNull();
    expect(clienteCancelarParcelas({ ...manual, valores: { depois: { efetivo_centavos: 0 } } })).toBe('c1');
    expect(avisosDaEdicao(manual).map((a) => a.texto).some((t) => /carnê Efí tem valor único: nada foi substituído/.test(t))).toBe(true);
  });

  it('erros novos: isencao em mes vencido pede confirmacao; ligacao em revisao vira frase com link', () => {
    expect(lerErroEdicao(erroHttp(409, { codigo: 'confirmar_isencao_mes_vencido', meses: ['2026-11'] })))
      .toEqual({ tipo: 'retroativo', meses: ['2026-11'], texto: 'A isenção cobre mês já vencido: 11/2026.' });
    expect(lerErroEdicao(erroHttp(409, { codigo: 'cobranca_em_revisao' }))).toMatchObject({ tipo: 'erro', link: '/painel/cadastro' });
  });
});
