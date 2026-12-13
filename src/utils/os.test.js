import { describe, it, expect, vi } from 'vitest';
import {
  acaoValeAinda, acoesDespacho, acoesExecucao, apagarRascunho, classeStatusOs, classificarErroOs, consultaDaListaOs,
  corpoAgendar, corpoEquipe, corpoGerarOs, descreverEventoOs, ehMembro, errosAgenda, errosGerarOs, escreverFiltrosOs,
  gravarRascunho, hojeBrt, lerFiltrosOs, lerRascunho, linhasSobreposicao, linkMapa, linkTelefone, modeloInicial,
  montarAgenda, ordenarMinhas, pedeGps, pedeRelerOs, pedirLocalizacao, rotuloAgenda, somarDias, tecnicosConhecidos,
  textoConflitoOs, textoErroOs, urlListaOs, urlSondaOs, TRANSICOES_OS, STATUS_OS,
  conflitoJaFeito, esquecerPedidoGps, juntarConcluidas, precisaRevisar, recebidoEmTexto, textoDispensa,
  corpoGerarAtalhoOs, duracaoQuedaOs, errosGerarAtalhoOs, textoRevisaoFotos,
} from './os';
import { descreverEvento } from './atendimento';

const erroHttp = (status, corpo = {}) => Object.assign(new Error(corpo.erro || `HTTP ${status}`), { status, corpo });

describe('maquina de estados (espelho do backend)', () => {
  it('todo status tem linha de transicao; finais nao vao a lugar nenhum', () => {
    for (const s of STATUS_OS) expect(Array.isArray(TRANSICOES_OS[s])).toBe(true);
    expect(TRANSICOES_OS.concluida).toEqual([]);
    expect(TRANSICOES_OS.cancelada).toEqual([]);
  });

  it('botoes do tecnico na ordem do trabalho', () => {
    expect(acoesExecucao({ status: 'aberta' })).toEqual([]);
    expect(acoesExecucao({ status: 'agendada' })).toEqual(['a_caminho', 'checkin']);
    expect(acoesExecucao({ status: 'a_caminho' })).toEqual(['checkin', 'pendente']);
    expect(acoesExecucao({ status: 'em_execucao' })).toEqual(['concluir', 'pendente']);
    expect(acoesExecucao({ status: 'pendente' })).toEqual([]);
    expect(acoesExecucao({ status: 'concluida' })).toEqual([]);
  });

  it('botoes do despacho', () => {
    expect(acoesDespacho({ status: 'aberta' })).toEqual(['agendar', 'atribuir', 'cancelar']);
    expect(acoesDespacho({ status: 'agendada' })).toEqual(['reagendar', 'atribuir', 'cancelar']);
    expect(acoesDespacho({ status: 'a_caminho' })).toEqual(['reagendar', 'cancelar']);
    expect(acoesDespacho({ status: 'em_execucao' })).toEqual(['cancelar']);
    expect(acoesDespacho({ status: 'cancelada' })).toEqual([]);
  });

  it('acao ainda vale depois do conflito?', () => {
    expect(acaoValeAinda({ status: 'em_execucao' }, 'concluir')).toBe(true);
    expect(acaoValeAinda({ status: 'pendente' }, 'concluir')).toBe(false);
    expect(acaoValeAinda({ status: 'pendente' }, 'agendar')).toBe(true);
    expect(acaoValeAinda({ status: 'em_execucao' }, 'atribuir')).toBe(false);
  });

  it('GPS so no check-in e no check-out', () => {
    expect(pedeGps('checkin', 'agendada')).toBe(true);
    expect(pedeGps('concluir', 'em_execucao')).toBe(true);
    expect(pedeGps('pendente', 'em_execucao')).toBe(true);
    expect(pedeGps('pendente', 'a_caminho')).toBe(false);
    expect(pedeGps('a_caminho', 'agendada')).toBe(false);
  });

  it('badge: final e historia, pendente e ambar, o resto neutro', () => {
    expect(classeStatusOs('concluida')).toBe('badge badge-cmd--devolvido');
    expect(classeStatusOs('pendente')).toBe('badge badge-st-outros');
    expect(classeStatusOs('agendada')).toBe('badge badge-st-sem');
  });

  it('membro: tecnico ou auxiliar', () => {
    expect(ehMembro({ equipe: ['t1', 'a1'] }, 'a1')).toBe(true);
    expect(ehMembro({ equipe: ['t1'] }, 'x')).toBe(false);
    expect(ehMembro({ equipe: ['t1'] }, null)).toBe(false);
  });

  it('modelo de aviso inicial: o do status; livre so para quem despacha', () => {
    expect(modeloInicial({ status: 'agendada' }, false)).toBe('agendada');
    expect(modeloInicial({ status: 'em_execucao' }, false)).toBe(null);
    expect(modeloInicial({ status: 'cancelada' }, true)).toBe('livre');
  });
});

describe('datas e agenda', () => {
  it('hoje em BRT e soma de dias', () => {
    expect(hojeBrt(Date.parse('2026-12-10T02:00:00Z'))).toBe('2026-12-09');
    expect(hojeBrt(Date.parse('2026-12-10T04:00:00Z'))).toBe('2026-12-10');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('rotulo da agenda', () => {
    const hoje = '2026-12-10';
    expect(rotuloAgenda({ data: hoje, janela: 'manha' }, hoje)).toBe('Hoje, manhã');
    expect(rotuloAgenda({ data: '2026-12-11', janela: 'horario', hora: '14:30' }, hoje)).toBe('Amanhã, às 14:30');
    expect(rotuloAgenda({ data: '2026-12-20', janela: 'tarde' }, hoje)).toBe('20/12, tarde');
    expect(rotuloAgenda(null, hoje)).toBe('Sem agenda');
  });

  it('Minhas OS: execucao, a caminho, depois o horario', () => {
    const itens = [
      { id: 'c', status: 'agendada', agenda: { data: '2026-12-10', janela: 'tarde' } },
      { id: 'b', status: 'agendada', agenda: { data: '2026-12-10', janela: 'horario', hora: '09:30' } },
      { id: 'a', status: 'a_caminho', agenda: { data: '2026-12-10', janela: 'tarde' } },
      { id: 'z', status: 'agendada', agenda: { data: '2026-12-09', janela: 'tarde' } },
    ];
    expect(ordenarMinhas(itens).map((o) => o.id)).toEqual(['a', 'z', 'b', 'c']);
  });

  it('agenda de 7 dias: dia vazio aparece, OS por tecnico (sem tecnico por ultimo), na ordem da janela', () => {
    const dias = montarAgenda([
      { id: '1', tecnico_id: 'b', tecnico_nome: 'Bia', agenda: { data: '2026-12-10', janela: 'tarde' } },
      { id: '2', tecnico_id: 'b', tecnico_nome: 'Bia', agenda: { data: '2026-12-10', janela: 'manha' } },
      { id: '3', tecnico_id: null, agenda: { data: '2026-12-10', janela: 'manha' } },
      { id: '4', tecnico_id: 'a', tecnico_nome: 'Ari', agenda: { data: '2026-12-12', janela: 'manha' } },
      { id: 'fora', tecnico_id: 'a', agenda: { data: '2026-12-30', janela: 'manha' } },
    ], '2026-12-10');
    expect(dias).toHaveLength(7);
    expect(dias[0].total).toBe(3);
    expect(dias[0].tecnicos.map((t) => t.nome)).toEqual(['Bia', 'Sem técnico']);
    expect(dias[0].tecnicos[0].itens.map((o) => o.id)).toEqual(['2', '1']);
    expect(dias[1].total).toBe(0);
    expect(dias[2].tecnicos[0].nome).toBe('Ari');
  });
});

describe('filtros e URL', () => {
  it('le a URL com padroes seguros', () => {
    const f = lerFiltrosOs(new URLSearchParams('status=xxx&motivo=reparo&tec=<b>&visao=agenda&dia=2026-02-30&os=s1'), '2026-12-10');
    expect(f).toEqual({ status: 'em_aberto', motivo: 'reparo', tec: '', visao: 'agenda', dia: '2026-12-10', os: 's1' });
  });

  it('escreve so o que nao e padrao', () => {
    const p = escreverFiltrosOs(new URLSearchParams('status=agendada&visao=agenda'), { status: 'em_aberto', visao: 'lista', tec: 'eu' });
    expect(p.toString()).toBe('tec=eu');
  });

  it('consulta: "so as minhas" vira o id; agenda vira de/ate de 7 dias', () => {
    expect(consultaDaListaOs({ status: 'em_aberto', tec: 'eu', visao: 'lista' }, { euId: 'ana', pop: 'JME' }))
      .toEqual({ status: 'em_aberto', motivo: undefined, tecnico: 'ana', pop: 'JME' });
    const ag = consultaDaListaOs({ status: 'todas', visao: 'agenda', dia: '2026-12-10' });
    expect([ag.de, ag.ate]).toEqual(['2026-12-10', '2026-12-16']);
  });

  it('url da lista', () => {
    expect(urlListaOs({ status: 'todas', tecnico: 'ana', pop: 'Todos' })).toBe('/api/atendimento/os?tecnico_id=ana&limite=50');
    expect(urlListaOs({ status: 'agendada', de: '2026-12-10', ate: '2026-12-16', pop: 'JME', cursor: 's9' }))
      .toBe('/api/atendimento/os?status=agendada&de=2026-12-10&ate=2026-12-16&pop=JME&cursor=s9&limite=50');
    expect(urlListaOs({ status: 'todas', ocorrencia: 'o1', limite: 20 })).toBe('/api/atendimento/os?ocorrencia_id=o1&limite=20');
  });
});

describe('equipe e formularios', () => {
  it('backend sem /os/tecnicos: tecnicos das OS carregadas e a propria pessoa', () => {
    const r = tecnicosConhecidos({ itens: [{ tecnico_id: 't1', tecnico_nome: 'Tito', auxiliares: ['a1'], auxiliares_nomes: ['Aux'] }], eu: { id: 'eu1', nome: 'Eu' }, euExecuta: true });
    expect(r.map((p) => p.id).sort()).toEqual(['a1', 'eu1', 't1']);
    expect(tecnicosConhecidos({ pessoas: [{ id: 'p', nome: 'P' }] })).toEqual([{ id: 'p', nome: 'P' }]);
  });

  it('equipe: auxiliar repetido ou igual ao tecnico sai; ate 3', () => {
    expect(corpoEquipe({ tecnico: 't', auxiliares: ['t', 'a', 'a', 'b', 'c', 'd'] })).toEqual({ tecnico_id: 't', auxiliares: ['a', 'b', 'c'] });
    expect(corpoEquipe({ tecnico: '' })).toEqual({ tecnico_id: null, auxiliares: [] });
  });

  it('erros da agenda', () => {
    const hoje = '2026-12-10';
    expect(errosAgenda({ data: '2026-12-09', janela: 'manha', tecnico: 't' }, { hoje }).data).toBe('Esse dia já passou.');
    expect(errosAgenda({ data: hoje, janela: 'horario', hora: '25:00', tecnico: 't' }, { hoje }).hora).toBeTruthy();
    expect(errosAgenda({ data: hoje, janela: 'manha' }, { hoje }).tecnico).toBeTruthy();
    expect(errosAgenda({ data: hoje, janela: 'manha' }, { hoje, temEquipe: true })).toEqual({});
  });

  it('gerar OS: motivo obrigatorio; agenda so com o "agendar agora"', () => {
    expect(errosGerarOs({ motivo: '' }).motivo).toBeTruthy();
    expect(errosGerarOs({ motivo: 'reparo', agendar: false })).toEqual({});
    expect(corpoGerarOs({ motivo: 'reparo', descricao: '  ', tecnico: 't', auxiliares: ['a'], agendar: true, data: '2026-12-11', janela: 'horario', hora: '10:00' }, 'k1'))
      .toEqual({ chave: 'k1', motivo: 'reparo', tecnico_id: 't', auxiliares: ['a'], data: '2026-12-11', janela: 'horario', hora: '10:00' });
    expect(corpoGerarOs({ motivo: 'instalacao', prioridade: 'alta', agendar: false, data: 'x' }, 'k2')).toEqual({ chave: 'k2', motivo: 'instalacao', prioridade: 'alta' });
  });

  it('agendar: equipe so vai se a pessoa escolheu', () => {
    expect(corpoAgendar({ data: '2026-12-11', janela: 'manha', tecnico: '' }, 3)).toEqual({ versao: 3, data: '2026-12-11', janela: 'manha' });
    expect(corpoAgendar({ data: '2026-12-11', janela: 'tarde', tecnico: 't', auxiliares: [] }, 3)).toEqual({ versao: 3, data: '2026-12-11', janela: 'tarde', tecnico_id: 't', auxiliares: [] });
  });
});

describe('sobreposicao, leitura e erros', () => {
  it('sobreposicao conta as OS de outro POP sem mostrar numero', () => {
    const l = linhasSobreposicao([
      { usuario_id: 't1', data: '2026-12-11', faixa: 'manha', total: 3, os: [{ id: 's1', numero: 'OS-2026-000001' }], ocultas: 2 },
      { usuario_id: 'a1', data: '2026-12-11', faixa: 'tarde', total: 1, os: [], ocultas: 1 },
    ], new Map([['t1', 'Tito']]));
    expect(l[0]).toBe('Tito já tem 3 OS em 11/12 de manhã: OS-2026-000001, mais 2 de outro POP.');
    expect(l[1]).toBe('a1 já tem 1 OS em 11/12 à tarde: 1 de outro POP.');
  });

  it('links de mapa e telefone', () => {
    expect(linkMapa('Rua A, 10 - Centro')).toBe('https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%2010%20-%20Centro');
    expect(linkMapa('—')).toBe(null);
    expect(linkTelefone('(81) 99999-0000')).toBe('tel:+5581999990000');
    expect(linkTelefone('123')).toBe(null);
    // 12+ digitos ja trazem o pais; com 10-11, DDD 55 (RS) nao e confundido com o pais.
    expect(linkTelefone('5581999990000')).toBe('tel:+5581999990000');
    expect(linkTelefone('55999990000')).toBe('tel:+5555999990000');
  });

  it('linha do tempo', () => {
    expect(descreverEventoOs({ tipo: 'checkin', sem_gps: true })).toEqual({ titulo: 'Chegou (check-in)', texto: 'Sem localização', nota: false });
    expect(descreverEventoOs({ tipo: 'pendente', motivo: 'cliente_ausente', texto: 'ninguém' }).titulo).toBe('Pendente: Cliente ausente');
    expect(descreverEventoOs({ tipo: 'aviso', modelo: 'agendada', estado: 'falhou', texto: 'Olá' }).titulo).toBe('Aviso ao cliente (Visita agendada) — não saiu');
    expect(descreverEventoOs({ tipo: 'nota_interna', texto: 'x' }).nota).toBe(true);
  });

  it('erros: frase pelo codigo; 409 que pede reler', () => {
    expect(textoErroOs(erroHttp(429, { codigo: 'avisos_demais' }))).toMatch(/5 avisos/);
    expect(textoErroOs(erroHttp(404, { codigo: 'os_desligada' }))).toMatch(/desligadas/);
    expect(pedeRelerOs(erroHttp(409, { codigo: 'versao' }))).toBe(true);
    expect(pedeRelerOs(erroHttp(409, { codigo: 'equipe_sem_acesso' }))).toBe(false);
  });

  it('conflito diz o status e a versao nova, e se a acao ainda vale', () => {
    expect(textoConflitoOs({ status: 'em_execucao', versao: 5 }, 'concluir')).toMatch(/"Em execução" \(versão 5\)\. Seu texto continua aqui/);
    expect(textoConflitoOs({ status: 'cancelada', versao: 6 }, 'concluir')).toMatch(/não vale mais/);
  });

  it('sonda: 404/503 desligado; 400 e 403 nomeado ligado; o resto erro', () => {
    expect(classificarErroOs(erroHttp(404, { codigo: 'os_desligada' }))).toBe('desligado');
    expect(classificarErroOs(erroHttp(503, { codigo: 'atendimento_desligado' }))).toBe('desligado');
    expect(classificarErroOs(erroHttp(403, { codigo: 'sem_permissao' }))).toBe('desligado');
    expect(classificarErroOs(erroHttp(403, { codigo: 'sem_permissao', permissao: 'os.ver' }))).toBe('ligado');
    expect(classificarErroOs(erroHttp(400, { codigo: 'pops_demais' }))).toBe('ligado');
    expect(classificarErroOs(new Error('rede'))).toBe('erro');
  });

  it('rota de sonda pela permissao', () => {
    expect(urlSondaOs((p) => p === 'os.ver')).toBe('/api/atendimento/os?limite=1');
    expect(urlSondaOs((p) => p === 'os.executar')).toBe('/api/atendimento/os/minhas');
    expect(urlSondaOs(() => false)).toBe(null);
  });
});

describe('localizacao e rascunho', () => {
  it('posicao vira geo com precisao inteira', async () => {
    const geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: -8.1, longitude: -34.9, accuracy: 12.6 } }) };
    expect(await pedirLocalizacao({ geolocation })).toEqual({ geo: { lat: -8.1, lng: -34.9, precisao_m: 13 } });
  });

  it('negou, sem GPS ou nunca respondeu: segue sem localizacao', async () => {
    const negou = { getCurrentPosition: (_ok, erro) => erro({ code: 1 }) };
    expect(await pedirLocalizacao({ geolocation: negou })).toEqual({ motivo_sem_gps: 'localização negada' });
    expect(await pedirLocalizacao({ geolocation: null })).toEqual({ motivo_sem_gps: 'navegador sem GPS' });
    vi.useFakeTimers();
    try {
      const mudo = { getCurrentPosition: () => {} };
      const ja = { query: () => Promise.resolve({ state: 'granted' }) };
      const p = pedirLocalizacao({ geolocation: mudo, timeoutMs: 100, permissions: ja });
      await vi.advanceTimersByTimeAsync(1200);
      expect(await p).toEqual({ motivo_sem_gps: 'GPS demorou' });
    } finally { vi.useRealTimers(); }
  });

  it('primeiro pedido (vai mostrar a permissao): teto de 30 s, nao o curto', async () => {
    vi.useFakeTimers();
    try {
      let resposta = null;
      const lento = { getCurrentPosition: (ok) => { setTimeout(() => ok({ coords: { latitude: 1, longitude: 2 } }), 20000); } };
      const pergunta = { query: () => Promise.resolve({ state: 'prompt' }) };
      pedirLocalizacao({ geolocation: lento, timeoutMs: 100, permissions: pergunta }).then((r) => { resposta = r; });
      await vi.advanceTimersByTimeAsync(5000);
      expect(resposta).toBe(null); // com o teto curto ja teria desistido
      await vi.advanceTimersByTimeAsync(15500);
      expect(resposta).toEqual({ geo: { lat: 1, lng: 2 } });
      // Sem a API de permissoes: a primeira vez da sessao conta como pedido.
      esquecerPedidoGps();
      resposta = null;
      pedirLocalizacao({ geolocation: { getCurrentPosition: () => {} }, timeoutMs: 100, permissions: null }).then((r) => { resposta = r; });
      await vi.advanceTimersByTimeAsync(5000);
      expect(resposta).toBe(null);
      await vi.advanceTimersByTimeAsync(27000);
      expect(resposta).toEqual({ motivo_sem_gps: 'GPS demorou' });
    } finally { vi.useRealTimers(); }
  });

  it('rascunho no aparelho: grava, le e apaga', () => {
    const mapa = new Map();
    const armazem = { getItem: (k) => mapa.get(k) ?? null, setItem: (k, v) => mapa.set(k, v), removeItem: (k) => mapa.delete(k) };
    gravarRascunho('s1', 'concluir', 'trocou conector', armazem);
    expect(lerRascunho('s1', 'concluir', armazem)).toBe('trocou conector');
    apagarRascunho('s1', 'concluir', armazem);
    expect(lerRascunho('s1', 'concluir', armazem)).toBe('');
    const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lerRascunho('s1', 'concluir', quebrado)).toBe('');
    expect(() => gravarRascunho('s1', 'concluir', 'a', quebrado)).not.toThrow();
  });
});

describe('ajustes da revisao', () => {
  it('409 com a OS ja no status pedido conta como feito (nao em agendar)', () => {
    expect(conflitoJaFeito({ status: 'concluida' }, 'concluir')).toBe(true);
    expect(conflitoJaFeito({ status: 'em_execucao' }, 'checkin')).toBe(true);
    expect(conflitoJaFeito({ status: 'em_execucao' }, 'concluir')).toBe(false);
    expect(conflitoJaFeito({ status: 'agendada' }, 'agendar')).toBe(false);
    expect(conflitoJaFeito(null, 'concluir')).toBe(false);
  });

  it('Minhas OS: concluida fica 5 min (a do servidor com o mesmo id da lugar)', () => {
    const agora = 1000;
    const r = juntarConcluidas(
      [{ id: 'a', status: 'agendada', agenda: { data: '2026-12-10', janela: 'manha' } }],
      [{ os: { id: 'c', status: 'concluida' }, ate: agora + 1 }, { os: { id: 'v', status: 'concluida' }, ate: agora - 1 }],
      agora,
    );
    expect(r.map((o) => o.id)).toEqual(['a', 'c']);
  });

  it('linha do tempo da ocorrencia: evento de OS', () => {
    expect(descreverEvento({ tipo: 'os', os_evento: 'gerada', texto: 'OS-2026-000001 gerada (reparo)' })).toEqual({ titulo: 'Gerou uma OS', texto: 'OS-2026-000001 gerada (reparo)', nota: false });
    expect(descreverEvento({ tipo: 'os', os_evento: 'concluida' }).titulo).toBe('OS concluída');
    expect(descreverEvento({ tipo: 'os', os_evento: 'outra' }).titulo).toBe('OS: outra');
  });
});

describe('fatia E3: checklist, fotos e revisao', () => {
  it('linha do tempo descreve checklist, foto, foto removida e o concluir com recebido e dispensa', () => {
    expect(descreverEventoOs({ tipo: 'checklist' }).titulo).toBe('Preencheu o checklist');
    expect(descreverEventoOs({ tipo: 'foto', texto: 'Fachada' })).toMatchObject({ titulo: 'Enviou uma foto', texto: 'Fachada' });
    expect(descreverEventoOs({ tipo: 'foto_removida', texto: 'outra casa' }).texto).toBe('Motivo: outra casa');
    expect(descreverEventoOs({ tipo: 'concluida', texto: 'ok', recebido_por: { nome: 'Maria', parentesco: 'mãe' }, fotos_dispensadas: ['a', 'b'] }).texto)
      .toBe('Serviço: ok · Recebido por: Maria (mãe) · Sem 2 fotos obrigatórias (armazenamento fora do ar)');
    expect(descreverEventoOs({ tipo: 'concluida' }).texto).toBeNull();
  });

  it('marca de revisao e o texto da dispensa', () => {
    expect(precisaRevisar({ fotos_dispensadas: { revisar: true } })).toBe(true);
    expect(precisaRevisar({})).toBe(false);
    expect(recebidoEmTexto('Ana')).toBe('Ana');
    expect(recebidoEmTexto({ nome: 'Ana' })).toBe('Ana');
    expect(recebidoEmTexto(null)).toBeNull();
    expect(textoDispensa({ itens: ['a'], causa: 'nao_configurado', motivo: 'sem bucket' }))
      .toBe('Concluída sem 1 foto obrigatória (armazenamento de fotos não configurado). Justificativa do técnico: sem bucket');
    expect(textoErroOs(erroHttp(409, { codigo: 'checklist_incompleto' }))).toMatch(/continua aqui/);
  });
});

describe('fatia E4: ligacoes, job_rede, diagnostico, comodato e revisao de fotos', () => {
  it('linha do tempo descreve job_rede, diagnostico, comodato, fotos_revisadas e concluida com recolhimento', () => {
    expect(descreverEventoOs({ tipo: 'job_rede', acao: 'derrubar_sessao', job_id: 'j1', alvo: { login: 'ana' } }))
      .toEqual({ titulo: 'Ação de rede: Derrubar sessão', texto: 'login ana · job j1', nota: false });
    expect(descreverEventoOs({ tipo: 'job_rede', acao: 'reset_onu', job_id: 'j2', alvo: { serial: 'ZTEG1' } }))
      .toEqual({ titulo: 'Ação de rede: Reiniciar ONU', texto: 'serial ZTEG1 · job j2', nota: false });
    expect(descreverEventoOs({ tipo: 'diagnostico', online: false, texto: 'Faltou energia', causa: 'dying-gasp' }))
      .toEqual({ titulo: 'Diagnóstico da ONU (Offline)', texto: 'Faltou energia · código: dying-gasp', nota: false });
    expect(descreverEventoOs({ tipo: 'comodato', itens: [{ tipo: 'onu', serial: 'ZTEG1' }] }))
      .toEqual({ titulo: 'Comodato registrado', texto: 'ONU · ZTEG1', nota: false });
    expect(descreverEventoOs({ tipo: 'fotos_revisadas', texto: 'conferido pelo despacho' }))
      .toEqual({ titulo: 'Marcou fotos como revisadas', texto: 'conferido pelo despacho', nota: false });
    expect(descreverEventoOs({ tipo: 'concluida', recolhimento: { estado: 'concluido', comodato_devolvidos: ['c1'] } }).texto)
      .toBe('Recolhimento concluído (1 equipamento devolvido)');
  });

  it('revisao de fotos: texto, acaoValeAinda, conflitoJaFeito e erros E4', () => {
    expect(textoRevisaoFotos({ revisar: false, revisada_por: { nome: 'Ana' }, revisada_em: '2026-12-10T15:00:00Z', revisada_nota: 'ok' }))
      .toMatch(/Revisada por Ana.*— ok$/);
    expect(textoRevisaoFotos({ revisar: true })).toBeNull();
    expect(acaoValeAinda({ fotos_dispensadas: { revisar: true } }, 'revisar_fotos')).toBe(true);
    expect(acaoValeAinda({ fotos_dispensadas: { revisar: false } }, 'revisar_fotos')).toBe(false);
    expect(conflitoJaFeito({ fotos_dispensadas: { revisar: false } }, 'revisar_fotos')).toBe(true);
    expect(pedeRelerOs(erroHttp(409, { codigo: 'ja_revisada' }))).toBe(true);
    expect(textoErroOs(erroHttp(409, { codigo: 'recolhimento_com_os' }))).toMatch(/OS de retirada/);
    expect(textoErroOs(erroHttp(409, { codigo: 'recolhimento_fechado' }))).toMatch(/já foi fechado/);
    expect(duracaoQuedaOs(45)).toBe('45 s');
    expect(duracaoQuedaOs(180)).toBe('3 min');
    expect(duracaoQuedaOs(5400)).toBe('1,5 h');
    expect(duracaoQuedaOs(null)).toBeNull();
  });

  it('atalho E4 (instalacao/recolhimento): corpo e validacao sem motivo', () => {
    expect(corpoGerarAtalhoOs({}, 'k1')).toEqual({ chave: 'k1' });
    expect(corpoGerarAtalhoOs({ prioridade: 'alta', descricao: ' levar escada ', tecnico: 't1', agendar: true, data: '2026-12-20', janela: 'horario', hora: '10:30' }, 'k2'))
      .toEqual({ chave: 'k2', prioridade: 'alta', descricao: 'levar escada', tecnico_id: 't1', auxiliares: [], data: '2026-12-20', janela: 'horario', hora: '10:30' });
    expect(errosGerarAtalhoOs({ agendar: false })).toEqual({});
    expect(errosGerarAtalhoOs({ agendar: true, data: '2026-12-20', janela: 'manha', tecnico: '' }, { hoje: '2026-12-10' }).tecnico).toBeTruthy();
  });
});
