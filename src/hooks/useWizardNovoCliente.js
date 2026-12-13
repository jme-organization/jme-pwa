// src/hooks/useWizardNovoCliente.js — estado e chamadas do wizard "Novo cliente".
//
// Rotas (jme-back routes/cadastro.js, permissao cliente.cadastrar):
//   GET  /api/cadastro/clientes/verificar?doc=     ao sair do CPF/CNPJ
//   GET  /api/cadastro/sugerir-login?nome=[&login=] sugestao e conferencia do login
//   POST /api/cadastro/clientes/simular            passo 4 (cliente novo)
//   POST /api/cadastro/clientes                    criar (cliente novo)
//   POST /api/cadastro/clientes/:id/contratos[/simular]  contrato novo p/ cliente que ja existe
//
// Chave de idempotencia: nasce uma por sessao do wizard e vai no rascunho.
// Rede caiu na resposta? Tocar de novo manda a MESMA chave (o backend devolve o
// mesmo cadastro). 409 chave_reusada: a chave NAO troca sozinha; so o botao
// "Criar como pedido novo" (com confirmacao: "isso cria outro cadastro").
//
// Rascunho: so para pessoa com login (nao emergencia/legado), some em 8 h, ao
// criar, ao sair e quando a sessao expira (AuthContext).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { avisar } from '../utils/toast';
import { useListasNovoCliente } from './useListasNovoCliente';
import { diasOfertados, fidelidadesOfertadas } from '../utils/cadastroA5';
import {
  PASSOS, VENCIMENTOS_PADRAO, formVazio, escrever, validarPasso, documentoValido, montarCorpo,
  novaChave, chaveParaEnvio, planosDoPop, mapearErros, errosPorCampo, interpretarErro,
  popPadrao, vencimentoPadrao, gravarRascunho, lerRascunho, limparRascunho, formTemDado, soDigitos,
  instalacaoVazia, corpoInstalacaoWizard, errosInstalacaoWizard,
} from '../utils/novoCliente';

const TIMEOUT_ESCRITA_MS = 30000;
const LOGIN_OK = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const CHAVE_VENCIMENTO = 'jme_ultimo_vencimento:';

/** Junta o rascunho no formulario vazio (campo novo no codigo nao quebra rascunho velho). */
function juntar(base, salvo) {
  if (!salvo || typeof salvo !== 'object') return base;
  const saida = { ...base };
  for (const k of Object.keys(base)) {
    const b = base[k];
    const s = salvo[k];
    if (Array.isArray(b)) {
      if (Array.isArray(s)) saida[k] = s.filter((x) => x !== null && x !== undefined).map(String);
    } else if (b && typeof b === 'object') {
      saida[k] = juntar(b, s);
    } else if (s !== undefined && typeof s === typeof b) {
      saida[k] = s;
    } else if (s !== undefined && b === '' && typeof s === 'number') {
      saida[k] = s;
    }
  }
  return saida;
}

const indisponivel = (e) => [403, 404, 503].includes(e?.status);

export function useWizardNovoCliente({
  usuarioId = null, popTopo = null, podeInstalado = false, osLigada = false, guardarRascunho = true, podeListasFinanceiras = true,
  armazem: armazemDado = globalThis.localStorage,
} = {}) {
  // Sem pessoa (emergencia, senha antiga): nada de rascunho no aparelho.
  const armazem = guardarRascunho ? armazemDado : null;
  const [rascunho, setRascunho] = useState(() => (armazem ? lerRascunho(armazem, usuarioId) : null));
  const [passo, setPasso] = useState(0);
  const [feitos, setFeitos] = useState([]);
  const [form, setForm] = useState(formVazio);
  const [existente, setExistente] = useState(null);
  const [chave, setChave] = useState(() => ({ chave: novaChave() }));
  const [errosCampo, setErrosCampo] = useState({});
  const [errosServidor, setErrosServidor] = useState([]);
  const [verificacao, setVerificacao] = useState(null);
  const [loginInfo, setLoginInfo] = useState(null);
  const [simulacao, setSimulacao] = useState({ estado: 'parado', dados: null, erro: null });
  const [envio, setEnvio] = useState({ estado: 'parado', erro: null });
  const [resultado, setResultado] = useState(null);
  const [instalacao, setInstalacao] = useState(() => instalacaoVazia());
  const [errosInstalacao, setErrosInstalacao] = useState({});
  const [vencimentos, setVencimentos] = useState(VENCIMENTOS_PADRAO);
  const [foco, setFoco] = useState(null);
  // Fatia A5: dias e fidelidades que o cadastro oferece (cad_vencimentos / cad_fidelidades).
  // Backend sem a rota (404), sem acesso ou falha: fica como antes (10/20/30, fidelidade livre).
  const [diasDoServidor, setDiasDoServidor] = useState(false);
  const [fidelidades, setFidelidades] = useState(null);
  useEffect(() => {
    let vivo = true;
    api.get('/api/cadastro/vencimentos')
      .then((r) => { const d = diasOfertados(r); if (vivo && d) { setVencimentos(d); setDiasDoServidor(true); } })
      .catch(() => { /* sem a rota: os dias de sempre */ });
    api.get('/api/cadastro/fidelidades')
      .then((r) => { const f = fidelidadesOfertadas(r?.itens); if (vivo) setFidelidades(f.length ? f : null); })
      .catch(() => { /* sem a rota: fidelidade livre */ });
    return () => { vivo = false; };
  }, []);

  const listas = useListasNovoCliente({ querBases: Boolean(form.plano.cobrar_pelo_painel), podeListasFinanceiras });
  const docAtual = documentoValido(form.quem.cpfcnpj, form.quem.tipo)?.digitos || null;
  const docRef = useRef(docAtual);
  docRef.current = docAtual;
  const sugeridoPara = useRef(null);

  // ── edicao ──
  const set = useCallback((caminho, valor) => {
    setForm((f) => escrever(f, caminho, valor));
    setErrosCampo((e) => {
      if (!e[caminho]) return e;
      const { [caminho]: _fora, ...resto } = e;
      return resto;
    });
  }, []);
  const setVarios = useCallback((mudancas) => {
    setForm((f) => Object.entries(mudancas).reduce((acc, [c, v]) => escrever(acc, c, v), f));
    setErrosCampo((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !(c in mudancas))));
  }, []);
  const mudarInstalacao = useCallback((mudanca) => {
    setInstalacao((i) => ({ ...i, ...mudanca }));
    setErrosInstalacao((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'geral' && !(k in mudanca))));
    setErrosServidor((l) => (l.some((x) => x.campo === 'instalacao') ? l.filter((x) => x.campo !== 'instalacao') : l));
  }, []);

  // ── defaults (so preenchem campo vazio, e so depois de decidido o rascunho) ──
  const pops = listas.pops;
  useEffect(() => {
    if (rascunho || pops.estado !== 'ok' || form.onde.pop_id) return;
    const padrao = popPadrao(pops.itens, popTopo);
    if (padrao) set('onde.pop_id', padrao);
  }, [rascunho, pops.estado, pops.itens, popTopo, form.onde.pop_id, set]);

  useEffect(() => {
    if (rascunho || form.plano.vencimento_dia !== '') return;
    let ultimo = null;
    try { ultimo = armazem?.getItem(CHAVE_VENCIMENTO + (usuarioId || 'anon')); } catch (_) { /* sem storage */ }
    set('plano.vencimento_dia', vencimentoPadrao(vencimentos, ultimo));
  }, [rascunho, form.plano.vencimento_dia, vencimentos, armazem, usuarioId, set]);

  // Revisao do PR #52: com modelos de fidelidade cadastrados, prazo que nao e um deles
  // (rascunho antigo, digitado antes da lista chegar) sai do formulario: o select mostraria
  // "Sem fidelidade" enquanto o corpo mandaria o prazo velho.
  const fidMeses = form.plano.avancado.fidelidade_meses;
  useEffect(() => {
    if (rascunho || !fidelidades || fidMeses === '' || fidMeses === null || fidMeses === undefined) return;
    if (!fidelidades.some((f) => String(f.meses) === String(fidMeses).trim())) set('plano.avancado.fidelidade_meses', '');
  }, [rascunho, fidelidades, fidMeses, set]);

  // O servidor mandou os dias oferecidos e o escolhido (padrao ou rascunho) nao esta entre eles: troca.
  useEffect(() => {
    if (rascunho || !diasDoServidor || form.plano.vencimento_dia === '' || vencimentos.includes(Number(form.plano.vencimento_dia))) return;
    let ultimo = null;
    try { ultimo = armazem?.getItem(CHAVE_VENCIMENTO + (usuarioId || 'anon')); } catch (_) { /* sem storage */ }
    set('plano.vencimento_dia', vencimentoPadrao(vencimentos, ultimo));
  }, [rascunho, diasDoServidor, form.plano.vencimento_dia, vencimentos, armazem, usuarioId, set]);

  // Trocou o POP e o plano escolhido nao e vendido nele: limpa (nunca manda plano de outro POP).
  const planos = listas.planos;
  useEffect(() => {
    if (planos.estado !== 'ok' || !form.plano.plano_id) return;
    const vale = planosDoPop(planos.itens, form.onde.pop_id).some((p) => String(p.id) === String(form.plano.plano_id));
    if (!vale) set('plano.plano_id', '');
  }, [planos.estado, planos.itens, form.onde.pop_id, form.plano.plano_id, set]);

  const bases = listas.bases;
  useEffect(() => {
    if (!form.plano.cobrar_pelo_painel || form.plano.base_id !== '' || bases.estado !== 'ok' || bases.itens.length !== 1) return;
    set('plano.base_id', String(bases.itens[0].id));
  }, [form.plano.cobrar_pelo_painel, form.plano.base_id, bases.estado, bases.itens, set]);

  // ── rascunho: grava a cada mudanca (sair da tela nao perde nada) ──
  useEffect(() => {
    if (rascunho || resultado || !armazem) return;
    if (!formTemDado(form) && !existente) return;
    gravarRascunho(armazem, usuarioId, { form, passo, existente, chave, instalacao });
  }, [rascunho, resultado, armazem, usuarioId, form, passo, existente, chave, instalacao]);

  const continuarRascunho = useCallback(() => {
    if (!rascunho) return;
    setForm(juntar(formVazio(), rascunho.form));
    setExistente(rascunho.existente || null);
    setInstalacao(rascunho.instalacao ? juntar(instalacaoVazia(), rascunho.instalacao) : instalacaoVazia());
    if (rascunho.chave?.chave) setChave({ chave: rascunho.chave.chave });
    const p = Math.max(0, Math.min(3, Number(rascunho.passo) || 0));
    setFeitos(Array.from({ length: p }, (_, i) => i));
    setPasso(p);
    setRascunho(null);
  }, [rascunho]);

  const descartarRascunho = useCallback(() => {
    if (armazem) limparRascunho(armazem, usuarioId);
    setRascunho(null);
  }, [armazem, usuarioId]);

  // ── CPF/CNPJ ja existe? ──
  const verificarDoc = useCallback(async () => {
    const doc = documentoValido(form.quem.cpfcnpj, form.quem.tipo);
    if (!doc) return null;
    if (verificacao?.doc === doc.digitos && verificacao.estado !== 'erro' && verificacao.estado !== 'conferindo') return verificacao;
    setVerificacao({ doc: doc.digitos, estado: 'conferindo' });
    let v;
    try {
      const r = await api.get(`/api/cadastro/clientes/verificar?doc=${encodeURIComponent(doc.digitos)}`);
      const existentes = Array.isArray(r?.existentes) ? r.existentes : [];
      v = {
        doc: doc.digitos, estado: existentes.length || r?.existe ? 'existe' : 'livre',
        existentes, ocultos: r?.ocultos || 0, bloqueado: Boolean(r?.bloqueado),
      };
    } catch (e) {
      v = { doc: doc.digitos, estado: indisponivel(e) ? 'indisponivel' : 'erro' };
    }
    // Resposta de um documento que ja nao esta no campo: descarta.
    if (docRef.current === doc.digitos) setVerificacao(v);
    return v;
  }, [form.quem.cpfcnpj, form.quem.tipo, verificacao]);

  const usarExistente = useCallback((e) => {
    setExistente({ cliente_id: String(e.cliente_id), nome: e.nome || null, cpfcnpj: docRef.current });
    setErrosCampo({});
    setErrosServidor([]);
    setFeitos([0]);
    setPasso(1);
  }, []);
  const sairExistente = useCallback(() => { setExistente(null); setPasso(0); setFeitos([]); }, []);

  // ── login PPPoE ──
  const nomeLogin = existente?.nome || form.quem.nome.trim();
  useEffect(() => {
    if (passo !== 2 || form.plano.login.trim() || !nomeLogin || sugeridoPara.current === nomeLogin) return undefined;
    sugeridoPara.current = nomeLogin;
    let vivo = true;
    api.get(`/api/cadastro/sugerir-login?nome=${encodeURIComponent(nomeLogin)}`)
      .then((r) => {
        if (!vivo || !r?.sugestao) return;
        setForm((f) => (f.plano.login.trim() ? f : escrever(f, 'plano.login', r.sugestao)));
        setLoginInfo({ login: r.sugestao, estado: 'livre', sugerido: true });
      })
      .catch(() => { /* sem sugestao: a pessoa digita, ou o backend sugere ao criar */ });
    return () => { vivo = false; };
  }, [passo, form.plano.login, nomeLogin]);

  const conferirLogin = useCallback(async () => {
    const login = form.plano.login.trim().toLowerCase();
    if (!LOGIN_OK.test(login)) return;
    if (loginInfo?.login === login && ['livre', 'em_uso', 'conferindo'].includes(loginInfo.estado)) return;
    setLoginInfo({ login, estado: 'conferindo' });
    try {
      const r = await api.get(`/api/cadastro/sugerir-login?nome=${encodeURIComponent(nomeLogin)}&login=${encodeURIComponent(login)}`);
      const livre = r?.conferido?.disponivel;
      setLoginInfo({ login, estado: livre === false ? 'em_uso' : livre === true ? 'livre' : 'erro' });
      if (livre === false) setErrosCampo((e) => ({ ...e, 'plano.login': 'Este login já está em uso.' }));
    } catch (_) {
      setLoginInfo({ login, estado: 'erro' });
    }
  }, [form.plano.login, loginInfo, nomeLogin]);

  const loginLivre = loginInfo && loginInfo.login === form.plano.login.trim().toLowerCase()
    ? (loginInfo.estado === 'livre' ? true : loginInfo.estado === 'em_uso' ? false : null)
    : null;

  // ── navegacao ──
  const ctxValidacao = (v = verificacao) => ({
    existente: Boolean(existente),
    verificacao: v && v.doc === docRef.current ? v : null,
    loginLivre,
  });

  const avancar = async () => {
    let v = verificacao;
    if (passo === 0 && !existente) v = await verificarDoc();
    const erros = validarPasso(PASSOS[passo].id, form, ctxValidacao(v));
    if (Object.keys(erros).length) {
      setErrosCampo(erros);
      setFoco(Object.keys(erros)[0]);
      return false;
    }
    setErrosCampo({});
    setFeitos((f) => (f.includes(passo) ? f : [...f, passo]));
    setPasso(passo + 1);
    return true;
  };
  const voltar = () => setPasso((p) => Math.max(0, p - 1));
  const irPara = (i) => { if (i < passo || feitos.includes(i)) setPasso(i); };
  const corrigir = (e) => { setPasso(e.passo); setFoco(e.campo); };
  const focoFeito = useCallback(() => setFoco(null), []);

  // ── passo 4: previa do servidor ──
  const urlBase = existente ? `/api/cadastro/clientes/${encodeURIComponent(existente.cliente_id)}/contratos` : '/api/cadastro/clientes';

  const aplicarErros = useCallback((lista) => {
    setErrosServidor(lista);
    setErrosCampo(errosPorCampo(lista));
    const erroInst = lista.find((x) => x.campo === 'instalacao');
    if (erroInst) setErrosInstalacao((prev) => ({ ...prev, geral: erroInst.mensagem }));
  }, []);

  // So a ultima previa vale: "Tentar de novo" ou voltar/entrar no passo 4 com uma
  // previa ainda no ar descartam a resposta antiga (ela e de outro corpo).
  const rodadaSimular = useRef(0);
  const simular = useCallback(async () => {
    const corpo = montarCorpo(form, { existente: Boolean(existente), podeInstalado });
    const rodada = ++rodadaSimular.current;
    const atual = () => rodada === rodadaSimular.current;
    setSimulacao({ estado: 'carregando', dados: null, erro: null });
    setErrosServidor([]);
    try {
      const r = await api.post(`${urlBase}/simular`, { ...corpo, chave: chave.chave }, TIMEOUT_ESCRITA_MS);
      if (!atual()) return;
      if (Array.isArray(r?.vencimentos) && r.vencimentos.length) setVencimentos(r.vencimentos);
      const erros = mapearErros(r?.erros);
      aplicarErros(erros);
      if (Array.isArray(r?.duplicados) && r.duplicados.length && docRef.current) {
        setVerificacao({ doc: docRef.current, estado: 'existe', existentes: r.duplicados, ocultos: 0, bloqueado: r.duplicados.some((d) => d.bloqueado_cadastro) });
      }
      if (r?.login?.pedido && r.login.disponivel === false) setLoginInfo({ login: r.login.pedido, estado: 'em_uso' });
      setSimulacao({ estado: 'ok', dados: r, erro: null });
    } catch (e) {
      if (!atual()) return;
      const i = interpretarErro(e);
      if (i.tipo === 'duplicado' && docRef.current) setVerificacao({ doc: docRef.current, estado: 'existe', existentes: i.existentes, ocultos: i.ocultos, bloqueado: false });
      aplicarErros(i.erros);
      setSimulacao({ estado: i.erros.length ? 'recusado' : 'erro', dados: null, erro: i.mensagem, tipo: i.tipo });
    }
  }, [form, existente, podeInstalado, urlBase, chave.chave, aplicarErros]);

  // Entrou no passo 4: confere. (So ao entrar; editar volta para o passo do bloco.)
  const simularRef = useRef(simular);
  simularRef.current = simular;
  useEffect(() => {
    if (passo === 3 && !rascunho) simularRef.current();
    // Saiu do passo 4: qualquer previa no ar fica velha, e a que chegou tambem —
    // ao voltar, "Criar" so habilita com a previa nova.
    if (passo !== 3) {
      rodadaSimular.current += 1;
      setSimulacao((s) => (s.estado === 'parado' ? s : { estado: 'parado', dados: null, erro: null }));
    }
  }, [passo, rascunho]);

  // ── criar ──
  const criar = async ({ chaveNova = false } = {}) => {
    const querInst = osLigada && !(podeInstalado && form.plano.instalado) && instalacao.ativo;
    if (querInst) {
      const errsInst = errosInstalacaoWizard(instalacao);
      setErrosInstalacao(errsInst);
      if (Object.keys(errsInst).length) return null;
    } else {
      setErrosInstalacao({});
    }
    setErrosServidor((l) => (l.some((x) => x.campo === 'instalacao') ? l.filter((x) => x.campo !== 'instalacao') : l));
    const corpo = montarCorpo(form, { existente: Boolean(existente), podeInstalado });
    const instCorpo = querInst ? corpoInstalacaoWizard(instalacao) : undefined;
    // chaveNova so vem do botao "Criar como pedido novo", depois da confirmacao.
    const escolha = chaveNova ? { chave: novaChave(), trocou: true } : chaveParaEnvio(chave);
    if (escolha.trocou) setChave({ chave: escolha.chave });
    setEnvio({ estado: 'enviando', erro: null });
    try {
      const payload = { ...corpo, chave: escolha.chave, ...(instCorpo !== undefined ? { instalacao: instCorpo } : {}) };
      const r = await api.post(urlBase, payload, TIMEOUT_ESCRITA_MS);
      setResultado(r);
      setEnvio({ estado: 'parado', erro: null });
      if (armazem) {
        limparRascunho(armazem, usuarioId);
        try { armazem.setItem(CHAVE_VENCIMENTO + (usuarioId || 'anon'), String(corpo.plano.vencimento_dia)); } catch (_) { /* sem storage */ }
      }
      avisar(existente ? 'Contrato criado.' : 'Cliente criado.', 'ok');
      return r;
    } catch (e) {
      const i = interpretarErro(e);
      if (i.tipo === 'duplicado' && docRef.current) setVerificacao({ doc: docRef.current, estado: 'existe', existentes: i.existentes, ocultos: i.ocultos, bloqueado: false });
      if (i.tipo === 'login') setLoginInfo({ login: corpo.plano.login, estado: 'em_uso' });
      if (i.erros.length) aplicarErros(i.erros);
      setEnvio({ estado: 'erro', erro: i });
      return null;
    }
  };

  const reiniciar = () => {
    setForm(formVazio());
    setExistente(null);
    setChave({ chave: novaChave() });
    setErrosCampo({});
    setErrosServidor([]);
    setVerificacao(null);
    setLoginInfo(null);
    setSimulacao({ estado: 'parado', dados: null, erro: null });
    setEnvio({ estado: 'parado', erro: null });
    setResultado(null);
    setInstalacao(instalacaoVazia());
    setErrosInstalacao({});
    setFeitos([]);
    setPasso(0);
    sugeridoPara.current = null;
  };

  const podeCriar = simulacao.estado === 'ok' && Boolean(simulacao.dados?.pode_criar) && envio.estado !== 'enviando';

  return {
    rascunho, continuarRascunho, descartarRascunho,
    passo, feitos, avancar, voltar, irPara, corrigir, foco, focoFeito,
    form, set, setVarios, errosCampo, errosServidor, listas, vencimentos, fidelidades,
    instalacao, mudarInstalacao, errosInstalacao,
    existente, usarExistente, sairExistente,
    verificacao: verificacao && verificacao.doc === docAtual ? verificacao : null, verificarDoc,
    loginInfo, conferirLogin,
    simulacao, simular, envio, criar, podeCriar, resultado, reiniciar, chave,
    docDigitos: docAtual || soDigitos(form.quem.cpfcnpj),
  };
}
