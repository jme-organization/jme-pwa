import { describe, it, expect } from 'vitest';
import {
  formDoPlano, corpoDoPlano, linhaDoPlano, ordenarPlanos, FORM_PLANO_VAZIO, TIPOS_PLANO,
  rotuloVelocidade, rotuloPops, resultadoDoPlano, frasePrecoMudou,
} from './planos';

const esp = (s) => String(s).replace(/\s/g, ' ');

const PLANO = {
  id: 'p1', nome: 'Fibra 300', tipo: 'radio', download_mbps: 300, upload_mbps: 150, velocidade_mb: 300, valor_centavos: 9990,
  ativo: true, pops: ['2', '1'], politica_bloqueio: { auto_bloqueio: true, dias_aviso: 1, dias_reducao: 4, velocidade_reduzida_kbps: 512, dias_bloqueio: 5 },
  versao: 3,
};

describe('planos — formulario', () => {
  it('radio entra na lista de tipos', () => {
    expect(TIPOS_PLANO.map((t) => t.id)).toEqual(['fibra', 'cabo', 'radio']);
  });

  it('form vazio e form de plano existente (radio continua radio)', () => {
    expect(formDoPlano(null)).toEqual(FORM_PLANO_VAZIO);
    expect(formDoPlano(PLANO)).toEqual({
      nome: 'Fibra 300', tipo: 'radio', download: '300', upload: '150', valor: '99,90', ativo: true, pops: ['2', '1'],
      politica: { auto_bloqueio: true, dias_aviso: '1', dias_reducao: '4', velocidade_reduzida_kbps: '512', dias_bloqueio: '5' },
    });
    // Plano antigo: velocidade_mb vira o download.
    expect(formDoPlano({ nome: 'X', tipo: 'cabo', velocidade_mb: 50 }).download).toBe('50');
    // Tipo desconhecido no edit: vazio (o PUT nao manda tipo e o backend mantem).
    expect(formDoPlano({ nome: 'X', tipo: 'zzz' }).tipo).toBe('');
  });

  it('novo plano: corpo inteiro, valor em centavos, POPs e politica', () => {
    const r = corpoDoPlano({ ...FORM_PLANO_VAZIO, nome: ' Rádio 20 ', tipo: 'radio', download: '20', upload: '', valor: '59,90', pops: ['1'] });
    expect(r.corpo).toEqual({ nome: 'Rádio 20', tipo: 'radio', valor_centavos: 5990, ativo: true, pops: ['1'], politica_bloqueio: null, download_mbps: 20 });
  });

  it('edicao: so o que mudou + a versao lida', () => {
    const f = formDoPlano(PLANO);
    expect(corpoDoPlano(f, PLANO)).toEqual({ erros: { geral: 'Nada mudou: os valores já são estes.' }, corpo: null });
    expect(corpoDoPlano({ ...f, valor: '109,90' }, PLANO).corpo).toEqual({ valor_centavos: 10990, versao: 3 });
    expect(corpoDoPlano({ ...f, pops: ['1', '2'] }, PLANO).corpo).toBeNull(); // mesma lista em outra ordem
    expect(corpoDoPlano({ ...f, upload: '' }, PLANO).corpo).toEqual({ upload_mbps: null, versao: 3 });
    // Plano sem versao gravada: manda 0 (o backend compara com 0).
    expect(corpoDoPlano({ ...formDoPlano({ ...PLANO, versao: undefined }), nome: 'Outro' }, { ...PLANO, versao: undefined }).corpo).toEqual({ nome: 'Outro', versao: 0 });
    // Tipo desconhecido no edit nao vira erro nem vai no corpo.
    const velho = { id: 'v', nome: 'Velho', tipo: 'zzz', valor_centavos: 5000 };
    expect(corpoDoPlano({ ...formDoPlano(velho), valor: '60' }, velho).corpo).toEqual({ valor_centavos: 6000, versao: 0 });
  });

  it('politica: ordem aviso <= reducao <= bloqueio, reducao pede velocidade, auto pede dia', () => {
    const base = formDoPlano(null);
    const com = (p) => corpoDoPlano({ ...base, nome: 'A', valor: '50', politica: { ...base.politica, ...p } });
    expect(com({ dias_aviso: '5', dias_reducao: '3', velocidade_reduzida_kbps: '512' }).erros['politica.dias_reducao']).toMatch(/depois de avisar/);
    expect(com({ dias_reducao: '4' }).erros['politica.velocidade_reduzida_kbps']).toMatch(/velocidade reduzida/);
    expect(com({ auto_bloqueio: true }).erros['politica.dias_bloqueio']).toMatch(/dia do bloqueio/);
    expect(com({ dias_bloqueio: '200' }).erros['politica.dias_bloqueio']).toMatch(/0 a 120/);
    expect(com({ dias_aviso: '1', dias_reducao: '4', velocidade_reduzida_kbps: '512', dias_bloqueio: '3' }).erros['politica.dias_bloqueio']).toMatch(/depois/);
    expect(com({ dias_aviso: '1', dias_bloqueio: '5', auto_bloqueio: true }).corpo.politica_bloqueio)
      .toEqual({ auto_bloqueio: true, dias_aviso: 1, dias_reducao: null, velocidade_reduzida_kbps: null, dias_bloqueio: 5 });
  });

  it('recusa nome vazio, valor invalido, tipo e velocidade ruins', () => {
    const r = corpoDoPlano({ ...FORM_PLANO_VAZIO, nome: '', tipo: 'x', download: '1.5', valor: '0' });
    expect(r.corpo).toBeNull();
    expect(Object.keys(r.erros).sort()).toEqual(['download', 'nome', 'tipo', 'valor']);
  });
});

describe('planos — tabela e resultado', () => {
  it('linha usa traco onde falta dado e mostra velocidade, POPs e contagem', () => {
    const pops = [{ id: '1', nome: 'JME' }, { id: '2', nome: 'OURO' }];
    expect(esp(linhaDoPlano({ ...PLANO, contratos_no_plano: 12 }, pops).velocidade)).toBe('300 ↓ / 150 ↑ Mbps');
    expect(linhaDoPlano({ ...PLANO, contratos_no_plano: 12 }, pops)).toMatchObject({ tipo: 'Rádio', pops: 'OURO, JME', contratos: 12, politica: true });
    expect(linhaDoPlano({ id: '2', tipo: 'cabo', velocidade_mb: 50, ativo: false })).toMatchObject({ nome: '—', tipo: 'Cabo', velocidade: '50 Mbps', valor: '—', ativo: false, contratos: null, pops: 'Todos' });
    expect(linhaDoPlano({ id: '3' }).tipo).toBe('—');
    expect(rotuloVelocidade({})).toBe('—');
    expect(rotuloPops(['9'], [])).toBe('9');
  });

  it('ordena ativos primeiro, depois por nome', () => {
    const o = ordenarPlanos([{ nome: 'B', ativo: false }, { nome: 'Z' }, { nome: 'A' }]);
    expect(o.map((p) => p.nome)).toEqual(['A', 'Z', 'B']);
    expect(ordenarPlanos(null)).toEqual([]);
  });

  it('preco mudou: contagem, avisos em frase e o link do reajuste filtrado pelo plano', () => {
    const r = resultadoDoPlano({
      id: 'p1', contratos_no_plano: 7, preco_mudou: { de: 9990, para: 10990 },
      avisos: ['preco_so_contrato_novo: ...', 'velocidade_sem_efeito: ...'],
    });
    expect(r.precoMudou).toEqual({ de: 9990, para: 10990 });
    expect(r.contratos).toBe(7);
    expect(r.reajuste).toBe('/painel/reajuste?plano=p1&regra=preco_do_plano');
    expect(r.avisos).toEqual([expect.stringMatching(/mude a velocidade do plano também no SGP/)]);
    expect(resultadoDoPlano({ id: 'p1', contratos_no_plano: 0, preco_mudou: { de: 1, para: 2 } }).reajuste).toBeNull();
    expect(frasePrecoMudou(7)).toBe('7 contratos neste plano continuam no preço antigo.');
    expect(frasePrecoMudou(1)).toBe('1 contrato neste plano continua no preço antigo.');
    expect(frasePrecoMudou(0)).toMatch(/Nenhum contrato/);
  });
});
