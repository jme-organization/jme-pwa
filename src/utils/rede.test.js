import { describe, it, expect } from 'vitest';
import {
  hojeBRT, horaBRT, fmtDuracao, origemOnline, totalRede, pontosSerie, ultimoValor, popsDaSerie,
  tabelaSerie, filtrarQuedas, rotuloGrupoQueda, massaAberta, pendenciasQuedas, juntarPendencias,
  nivelSinal, fmtDbm, pontosSinal, textoMotivoSinal, onlineDoGrupo, vistoEm,
  lerFiltrosRede, compatAbaRede, ordemDaLista, onlineAgora, seloColeta, centralFora,
  gruposForaAgora, eventosForaAgora, juntarQuedasAbertas, quedasObsoletas, textoForaHa, situacaoOnu, mapaForaPorLogin, urlQuedas, linkFicha, contratoDoLogin,
  quedaDaColeta, semQuedaRegistrada, BURACO_MS,
} from './rede';

const AGORA = new Date('2026-12-06T15:00:00Z'); // 12:00 em Brasilia

describe('datas e duração', () => {
  it('hoje e hora no fuso de Brasília', () => {
    expect(hojeBRT(AGORA)).toBe('2026-12-06');
    expect(hojeBRT(new Date('2026-12-07T02:00:00Z'))).toBe('2026-12-06'); // 23h BRT ainda é dia 6
    expect(horaBRT('2026-12-06T17:35:00Z')).toBe('14:35');
    expect(horaBRT(null)).toBeNull();
    expect(horaBRT('lixo')).toBeNull();
  });

  it('duração em min, horas e dias; sem número, traço', () => {
    expect(fmtDuracao(12)).toBe('12 min');
    expect(fmtDuracao(65)).toBe('1h 05min');
    expect(fmtDuracao(120)).toBe('2h');
    expect(fmtDuracao(60 * 24)).toBe('1 dia');
    expect(fmtDuracao(60 * 24 * 3)).toBe('3 dias');
    expect(fmtDuracao(null)).toBe('—');
    expect(fmtDuracao(-1)).toBe('—');
  });
});

describe('origem do online', () => {
  it('ao vivo, cópia e coleta desligada', () => {
    expect(origemOnline({ online_origem: 'ao_vivo', online_em: new Date().toISOString() }).texto).toMatch(/^ao vivo · \d\d:\d\d$/);
    expect(origemOnline({ online_origem: 'ao_vivo', online_em: null })).toEqual({ aoVivo: true, texto: 'ao vivo' });
    expect(origemOnline({ online_origem: 'copia', online_em: new Date().toISOString() }).texto).toMatch(/^foto das /);
    expect(origemOnline({ sessoes_em: new Date().toISOString() }).texto).toMatch(/^foto das /);
    expect(origemOnline(null)).toEqual({ aoVivo: false, texto: null });
  });
});

describe('totalRede', () => {
  const m = { quedas_hoje: 7, pops: [{ nome: 'JME-PE', quedas_hoje: 5 }, { nome: 'OURO-PE' }] };
  it('todos usa o total; POP usa o do POP; ausente é null', () => {
    expect(totalRede(m, 'quedas_hoje', 'Todos')).toBe(7);
    expect(totalRede(m, 'quedas_hoje', 'JME')).toBe(5);
    expect(totalRede(m, 'quedas_hoje', 'OURO')).toBeNull();
    expect(totalRede(m, 'quedas_hoje', 'ERI')).toBeNull();
    expect(totalRede(m, 'onus_criticas', 'Todos')).toBeNull();
    expect(totalRede(m, 'onus_criticas', 'JME')).toBeNull();
    expect(totalRede(null, 'quedas_hoje', 'Todos')).toBeNull();
    expect(totalRede({ quedas_hoje: 3 }, 'quedas_hoje', 'JME')).toBeNull();
  });
});

describe('série online 24h', () => {
  const serie = [
    { em: '2026-12-06T12:10:00Z', total: 12, por_pop: { 'JME-PE': 2, 'ERI-PE': 10 } },
    { em: '2026-12-06T12:00:00Z', total: 10, por_pop: { 'JME-PE': 1, 'OURO-PE': 9 } },
    { em: '2026-12-06T12:05:00Z', total: 11, por_pop: { 'JME-PE': 'x' } },
    { em: '2026-12-06T12:30:00Z', total: 15, por_pop: {} },
    { em: 'lixo', total: 99 },
  ];

  it('ordena, troca POP e abre buraco quando falta balde (nunca 0)', () => {
    const p = pontosSerie(serie);
    expect(p.map(x => x.v)).toEqual([10, 11, 12, null, 15]);
    expect(p[3].t).toBe(Date.parse('2026-12-06T12:10:00Z') + 1);
    expect(pontosSerie(serie, 'JME').map(x => x.v)).toEqual([1, null, 2, null, null]);
    expect(pontosSerie(undefined)).toEqual([]);
    expect(BURACO_MS).toBe(450000);
  });

  it('último valor ignora o buraco do fim', () => {
    expect(ultimoValor([{ v: 3 }, { v: null }])).toBe(3);
    expect(ultimoValor([])).toBeNull();
    expect(ultimoValor(undefined)).toBeNull();
  });

  it('POPs na ordem do seletor', () => {
    expect(popsDaSerie(serie)).toEqual(['JME', 'OURO', 'ERI']);
    expect(popsDaSerie([{ por_pop: { 'ZZZ-PE': 1, 'AAA': 2, 'MANO-PE': 3 } }])).toEqual(['MANO', 'AAA', 'ZZZ']);
    expect(popsDaSerie(null)).toEqual([]);
  });

  it('tabela: uma linha por hora, mais recente primeiro, último balde da hora', () => {
    const t = tabelaSerie([...serie, { em: '2026-12-06T13:00:00Z', total: 20, por_pop: { 'JME-PE': 4 } }]);
    expect(t.pops).toEqual(['JME', 'OURO', 'ERI']);
    expect(t.linhas.map(l => l.total)).toEqual([20, 15]);
    expect(t.linhas[0].hora).toBe('10:00');
    expect(t.linhas[1].pops).toEqual([null, null, null]);
    expect(tabelaSerie([{ em: '2026-12-06T13:00:00Z' }]).linhas[0].total).toBeNull();
    expect(tabelaSerie(undefined)).toEqual({ pops: [], linhas: [] });
  });
});

const QUEDAS = {
  dia: '2026-12-06', por: 'pon', total: 4, abertos: 3, em_massa: 2,
  grupos: [
    {
      chave: 'OLT1/0/3', total: 3, abertos: 2, em_massa: 2,
      eventos: [
        { id: 'a', pop: 'JME-PE', voltou_em: null, em_massa: true },
        { id: 'b', pop: 'JME-PE', voltou_em: null, em_massa: true },
        { id: 'c', pop: 'OURO-PE', voltou_em: '2026-12-06T12:00:00Z', em_massa: false },
      ],
    },
    { chave: 'sem_dado', total: 1, abertos: 1, em_massa: 0, eventos: [{ id: 'd', pop: 'OURO-PE', voltou_em: null }] },
  ],
};

describe('quedas', () => {
  it('filtra pelo POP do topo e reconta', () => {
    expect(filtrarQuedas(QUEDAS, 'Todos')).toBe(QUEDAS);
    const ouro = filtrarQuedas(QUEDAS, 'OURO');
    expect(ouro.total).toBe(2);
    expect(ouro.abertos).toBe(1);
    expect(ouro.em_massa).toBe(0);
    expect(ouro.grupos.map(g => [g.chave, g.total])).toEqual([['OLT1/0/3', 1], ['sem_dado', 1]]);
    expect(filtrarQuedas(QUEDAS, 'ERI').grupos).toEqual([]);
    expect(filtrarQuedas({ grupos: [{ chave: 'x' }] }, 'JME').grupos).toEqual([]);
    expect(filtrarQuedas(null, 'JME')).toBeNull();
    expect(filtrarQuedas([], 'Todos')).toBeNull();
  });

  it('rótulo do grupo', () => {
    expect(rotuloGrupoQueda('OLT1/0/3', 'pon')).toBe('PON OLT1/0/3');
    expect(rotuloGrupoQueda('Rua A (Centro)', 'rua')).toBe('Rua A (Centro)');
    expect(rotuloGrupoQueda('sem_dado', 'rua')).toBe('Sem rua no cadastro');
    expect(rotuloGrupoQueda(null, 'pop')).toBe('Sem POP conhecido');
    expect(rotuloGrupoQueda('', 'outro')).toBe('Sem dado');
  });

  it('massa aberta conta só em massa ainda fora', () => {
    expect(massaAberta(QUEDAS.grupos[0])).toBe(2);
    expect(massaAberta(QUEDAS.grupos[1])).toBe(0);
    expect(massaAberta(undefined)).toBe(0);
  });

  it('pendências: só massa aberta, com destino no agrupamento por PON', () => {
    const p = pendenciasQuedas(QUEDAS, 'Todos');
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ tom: 'erro', tipo: 'queda', destino: '/painel/clientes?agrupar=pon' });
    expect(p[0].texto).toBe('Queda em massa: 2 clientes caídos na PON OLT1/0/3 (JME)');
    expect(pendenciasQuedas(QUEDAS, 'OURO')).toEqual([]);
    expect(pendenciasQuedas(null, 'Todos')).toEqual([]);
    const um = pendenciasQuedas({ por: 'rua', grupos: [{ chave: 'Rua B', eventos: [{ em_massa: true }] }] }, 'Todos');
    expect(um[0].texto).toBe('Queda em massa: 1 cliente caído na Rua B');
    const semPor = pendenciasQuedas({ grupos: [{ chave: 'X', eventos: [{ em_massa: true }, { em_massa: true }] }, { chave: 'Y', eventos: [{ em_massa: true }] }] }, 'Todos');
    expect(semPor.map(i => i.id)).toEqual(['queda-massa-X', 'queda-massa-Y']);
  });

  it('juntar põe as quedas na frente, no teto de 6', () => {
    const outras = Array.from({ length: 6 }, (_, i) => ({ id: `o${i}` }));
    const j = juntarPendencias([{ id: 'q' }], outras);
    expect(j).toHaveLength(6);
    expect(j[0].id).toBe('q');
    expect(juntarPendencias(null, null)).toEqual([]);
  });
});

describe('sinal', () => {
  it('nível vem do backend, com texto', () => {
    expect(nivelSinal('critico')).toEqual({ classe: 'sinal-critico', rotulo: 'Crítico' });
    expect(nivelSinal('degradou').classe).toBe('sinal-atencao');
    expect(nivelSinal('atencao').rotulo).toBe('Atenção');
    expect(nivelSinal('ok').classe).toBe('sinal-ok');
    expect(nivelSinal('xyz').classe).toBe('sinal-sem');
  });

  it('dBm com unidade; sem leitura é traço, nunca 0', () => {
    expect(fmtDbm(-27.84)).toBe('-27.8 dBm');
    expect(fmtDbm(null)).toBe('—');
  });

  it('histórico da ficha em ordem, ignora ponto sem data', () => {
    const s = { disponivel: true, pontos: [
      { em: '2026-12-06T14:00:00Z', rx: -28.1, tx: 2.1, nivel: 'critico' },
      { em: '2026-12-05T14:00:00Z', rx: null, nivel: undefined },
      { em: null, rx: -20 },
    ] };
    const p = pontosSinal(s);
    expect(p.map(x => x.v)).toEqual([null, -28.1]);
    expect(p[0].nivel).toBe('sem_sinal');
    expect(p[1].tx).toBe(2.1);
    expect(pontosSinal({ disponivel: false })).toEqual([]);
    expect(textoMotivoSinal('sem_login')).toMatch(/sem login/);
    expect(textoMotivoSinal('sem_onu')).toMatch(/Nenhuma ONU/);
    expect(textoMotivoSinal(undefined)).toBe('Sem histórico de sinal ainda.');
  });
});

describe('grupos e ficha', () => {
  it('online do grupo só com dado ao vivo', () => {
    expect(onlineDoGrupo({ online: 8, caidos_agora: 2, online_em: null })).toEqual({ online: 8, caidos: 2, hora: null });
    expect(onlineDoGrupo({ online: 8 }).caidos).toBe(0);
    expect(onlineDoGrupo({ online: null, caidos_agora: null })).toBeNull();
    expect(onlineDoGrupo(undefined)).toBeNull();
  });

  it('visto em só ao vivo', () => {
    expect(vistoEm({ origem: 'ao_vivo', visto_em: new Date().toISOString() })).toMatch(/^\d\d:\d\d$/);
    expect(vistoEm({ origem: 'copia', visto_em: new Date().toISOString() })).toBeNull();
    expect(vistoEm({ origem: 'ao_vivo', visto_em: null })).toBeNull();
  });

  it('última queda da coleta e "nenhuma registrada"', () => {
    expect(quedaDaColeta({ ultima_queda: { caiu_em: '2026-12-06T10:00:00Z', voltou_em: '2026-12-06T10:30:00Z', duracao_min: 30, em_massa: true } }))
      .toEqual({ caiu: '2026-12-06T10:00:00Z', voltou: '2026-12-06T10:30:00Z', duracaoMin: 30, emMassa: true });
    expect(quedaDaColeta({ ultima_queda: { caiu_em: '2026-12-06T10:00:00Z', voltou_em: 'x' } }))
      .toEqual({ caiu: '2026-12-06T10:00:00Z', voltou: null, duracaoMin: null, emMassa: false });
    expect(quedaDaColeta({ ultima_queda: { caiu_em: 'lixo' } })).toBeNull();
    expect(quedaDaColeta({ ultima_queda: { em: '2026-12-06T10:00:00Z' } })).toBeNull();
    expect(quedaDaColeta({ ultima_queda: '2026-12-06T10:00:00Z' })).toBeNull();
    expect(semQuedaRegistrada({ origem: 'ao_vivo', ultima_queda: null })).toBe(true);
    expect(semQuedaRegistrada({ origem: 'copia', ultima_queda: null })).toBe(true);
    expect(semQuedaRegistrada({ origem: 'copia' })).toBe(false);
    expect(semQuedaRegistrada({ ultima_queda: null })).toBe(false);
    expect(semQuedaRegistrada(null)).toBe(false);
  });
});

describe('tela única: números, selo e fora agora', () => {
  it('online agora pelo POP; sem dado é null', () => {
    const m = { totais: { online: 412 }, pops: [{ nome: 'OURO-PE', online: 90 }] };
    expect(onlineAgora(m, 'Todos')).toBe(412);
    expect(onlineAgora(m, 'OURO')).toBe(90);
    expect(onlineAgora(m, 'ERI')).toBeNull();
    expect(onlineAgora({ totais: {} }, 'Todos')).toBeNull();
    expect(onlineAgora(null, 'Todos')).toBeNull();
  });

  it('selo da coleta em linguagem de dono', () => {
    expect(seloColeta(null)).toBeNull();
    expect(seloColeta({ habilitado: false })).toMatchObject({ tom: 'neutro', texto: 'Leitura ao vivo desligada' });
    expect(seloColeta({ habilitado: true, fresco: true, ultima_ok_em: '2026-12-06T17:35:00Z' }).texto).toMatch(/^dados de /);
    expect(seloColeta({ habilitado: true, fresco: false, ultima_ok_em: '2026-12-06T17:35:00Z' })).toMatchObject({ tom: 'alerta' });
  });

  it('central: só com o campo novo e ok=false', () => {
    expect(centralFora({})).toBeNull();
    expect(centralFora({ central: { ok: true } })).toBeNull();
    const agora = Date.parse('2026-12-06T17:20:00Z');
    const c = (extra = {}) => ({ habilitado: true, central: { ok: false, desde: '2026-12-06T17:10:00Z', atualizado_em: '2026-12-06T17:19:00Z', ...extra } });
    expect(centralFora(c(), agora).desde).toBeTruthy();
    expect(centralFora({ ...c(), habilitado: false }, agora)).toBeNull();
    expect(centralFora(c({ atualizado_em: '2026-12-06T17:16:00Z' }), agora)).toBeNull(); // 4 min: velho
    expect(centralFora(c({ atualizado_em: null }), agora)).toBeNull();
    expect(centralFora(c({ desde: null }), agora)).toEqual({ desde: null });
  });

  it('quedas obsoletas: só com a marca do backend', () => {
    expect(quedasObsoletas({ abertas: true })).toBeNull();
    expect(quedasObsoletas(null)).toBeNull();
    expect(quedasObsoletas({ obsoleto: true, lido_em: null })).toEqual({ hora: null });
    expect(quedasObsoletas({ obsoleto: true, lido_em: '2026-12-06T17:10:00Z' }).hora).toBeTruthy();
  });

  it('junta quedas abertas de hoje e ontem sem repetir', () => {
    const hoje = { grupos: [{ chave: '0/1', eventos: [{ id: 'a', voltou_em: null }, { id: 'b', voltou_em: 'x' }] }] };
    const ontem = { grupos: [
      { chave: '0/1', rua_provavel: 'Rua X', eventos: [{ id: 'a', voltou_em: null }, { id: 'c', voltou_em: null, em_massa: true }] },
      { chave: '9/9', eventos: [{ id: 'd', voltou_em: 'y' }] },
    ] };
    const r = juntarQuedasAbertas(hoje, null, ontem);
    expect(r).toMatchObject({ abertas: true, total: 2, abertos: 2, em_massa: 1 });
    expect(r.grupos).toHaveLength(1);
    expect(r.grupos[0]).toMatchObject({ chave: '0/1', rua_provavel: 'Rua X', total: 2 });
    expect(r.grupos[0].eventos.map(e => e.id)).toEqual(['a', 'c']);
  });

  it('fora agora: só abertas, por PON, maior primeiro, com POP e rua provável', () => {
    const agora = Date.parse('2026-12-06T15:00:00Z');
    const quedas = {
      grupos: [
        { chave: '0/1', eventos: [{ id: 'a', login: 'a', pop: 'JME-PE', caiu_em: '2026-12-06T14:50:00Z', voltou_em: null }] },
        {
          chave: '7/2', rua_provavel: ' Rua X ',
          eventos: [
            { id: 'b', login: 'b', pop: 'OURO-PE', caiu_em: '2026-12-06T14:48:00Z', voltou_em: null, em_massa: true },
            { id: 'c', login: 'c', pop: 'OURO-PE', caiu_em: '2026-12-06T14:40:00Z', voltou_em: null },
            { id: 'd', login: 'd', pop: 'OURO-PE', caiu_em: '2026-12-06T14:00:00Z', voltou_em: '2026-12-06T14:30:00Z' },
          ],
        },
        { chave: '9/9', eventos: [{ id: 'e', login: 'e', caiu_em: '2026-12-06T14:00:00Z', voltou_em: '2026-12-06T14:10:00Z' }] },
      ],
    };
    const g = gruposForaAgora(quedas, agora);
    expect(g.map(x => x.chave)).toEqual(['7/2', '0/1']);
    expect(g[0]).toMatchObject({ rotulo: 'PON 7/2', pop: 'OURO', total: 2, foraMin: 20, ruaProvavel: 'Rua X', emMassa: true });
    expect(g[1].ruaProvavel).toBeNull();
    expect(textoForaHa(g[0].foraMin)).toBe('fora há 20 min');
    expect(textoForaHa(null)).toBe('fora agora');
    const ev = eventosForaAgora(quedas, agora);
    expect(ev.map(e => e.id)).toEqual(['c', 'b', 'a']);
    expect(gruposForaAgora(null)).toEqual([]);
  });

  it('situação da linha: fora só com queda aberta; sem coleta não afirma nada', () => {
    const mapa = mapaForaPorLogin([{ login: 'Ana', foraMin: 12 }]);
    expect(situacaoOnu({ login: 'ana' }, mapa, true)).toEqual({ tom: 'fora', texto: 'fora há 12 min' });
    expect(situacaoOnu({ login: 'bia' }, mapa, true)).toEqual({ tom: 'ok', texto: 'Normal' });
    expect(situacaoOnu({ login: 'bia' }, mapa, false).tom).toBe('sem');
    expect(situacaoOnu({ login: null }, mapa, true).tom).toBe('sem');
  });
});

describe('URL da tela Rede', () => {
  it('lê filtros da lista, gaveta, dia e agrupamento; inválido cai no padrão', () => {
    expect(lerFiltrosRede('', AGORA)).toEqual({
      busca: '', sinal: '', fora: false, pagina: 1, onu: '', gaveta: '', por: 'pon', dia: '2026-12-06', hoje: '2026-12-06', ehHoje: true,
    });
    expect(lerFiltrosRede('sinal=critico&fora=1&pagina=3&onu=77&busca=ana', AGORA))
      .toMatchObject({ sinal: 'critico', fora: false, pagina: 3, onu: '77', busca: 'ana' });
    expect(lerFiltrosRede('fora=1&sinal=xyz&pagina=-2&gaveta=nada', AGORA)).toMatchObject({ sinal: '', fora: true, pagina: 1, gaveta: '' });
    expect(lerFiltrosRede(new URLSearchParams('gaveta=quedas&por=rua&dia=2026-12-01'), AGORA))
      .toMatchObject({ gaveta: 'quedas', por: 'rua', dia: '2026-12-01', ehHoje: false });
    expect(lerFiltrosRede('dia=2027-01-01', AGORA).dia).toBe('2026-12-06');
  });

  it('compatibilidade com as abas antigas', () => {
    expect(compatAbaRede('')).toBeNull();
    expect(compatAbaRede('busca=x')).toBeNull();
    expect(compatAbaRede('aba=olt')).toBe('');
    expect(compatAbaRede('aba=coleta')).toBe('');
    expect(compatAbaRede('aba=onus')).toBe('sinal=critico');
    expect(compatAbaRede('aba=quedas')).toBe('');
    expect(compatAbaRede('aba=quedas&dia=2026-12-01')).toBe('dia=2026-12-01&gaveta=quedas');
  });

  it('ordem da lista: pior sinal primeiro quando filtra sinal ruim/atenção', () => {
    expect(ordemDaLista('critico')).toBe('sinal');
    expect(ordemDaLista('atencao')).toBe('sinal');
    expect(ordemDaLista('')).toBe('recentes');
  });

  it('url das quedas e link da ficha', () => {
    expect(urlQuedas({ dia: '2026-12-06', por: 'rua' })).toBe('/api/gestao/rede/quedas?dia=2026-12-06&por=rua');
    expect(urlQuedas()).toBe('/api/gestao/rede/quedas');
    expect(linkFicha('10 1')).toBe('/painel/clientes?ficha=10%201&aba=conexao');
    expect(linkFicha('5', 'onu')).toBe('/painel/clientes?ficha=5&aba=onu');
    expect(linkFicha(null)).toBeNull();
  });

  it('contrato do login: só com um contrato exato', () => {
    const r = { clientes: [{ id: '1', login: 'Ana' }, { id: '2', login: 'ana2' }] };
    expect(contratoDoLogin(r, ' ana ')).toBe('1');
    expect(contratoDoLogin({ clientes: [{ id: '1', login: 'a' }, { id: '2', login: 'a' }] }, 'a')).toBeNull();
    expect(contratoDoLogin(r, 'zz')).toBeNull();
    expect(contratoDoLogin(r, '')).toBeNull();
    expect(contratoDoLogin(null, 'a')).toBeNull();
  });
});
