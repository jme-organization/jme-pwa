// src/hooks/useCadastroFicha.js — o NOSSO registro por tras da ficha (fatia A3).
//
// A ficha abre pelo contrato (`?ficha=<id>`). Daqui sai o que os blocos de
// edicao precisam: o contrato do nosso cadastro (com `versao`, servicos e as
// autoridades) e o cliente dele (com `versao`, `contatos_lista` e
// `registro_editavel`). Uma leitura serve a ficha inteira: o aviso de anotacao,
// a aba Dados, a aba Contrato e a aba Conexao.
//
// Estados: 'carregando' | 'ok' | 'sumiu' (503 desligado, 404 backend antigo ou
// contrato fora do nosso cadastro, 403 fora do acesso: os blocos somem sem
// aviso, como o "Nosso cadastro" da A1) | 'erro' (rede/servidor).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { cadastroIndisponivel } from '../utils/cadastro';

const INICIAL = { estado: 'carregando', contrato: null, cliente: null, erro: '' };

export function useCadastroFicha(contratoId, ativo = true) {
  const [lido, setLido] = useState({ id: null, ...INICIAL });
  const [rodada, setRodada] = useState(0);
  const chave = ativo && contratoId ? `${contratoId}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    const id = encodeURIComponent(contratoId);
    (async () => {
      try {
        const r = await api.get(`/api/cadastro/contratos/${id}`);
        const contrato = r?.contrato && typeof r.contrato === 'object' ? r.contrato : null;
        if (!contrato) { if (vivo) setLido({ id: chave, ...INICIAL, estado: 'sumiu' }); return; }
        let cliente = null;
        const cid = contrato.cliente_id;
        if (cid !== null && cid !== undefined && cid !== '') {
          try {
            const c = await api.get(`/api/cadastro/clientes/${encodeURIComponent(cid)}`);
            cliente = c?.cliente && typeof c.cliente === 'object' ? c.cliente : null;
          } catch (e) {
            if (!cadastroIndisponivel(e)) throw e;
          }
        }
        if (vivo) setLido({ id: chave, estado: 'ok', contrato, cliente, erro: '' });
      } catch (e) {
        if (!vivo) return;
        if (cadastroIndisponivel(e)) setLido({ id: chave, ...INICIAL, estado: 'sumiu' });
        // Falhou a releitura: o que ja estava na tela fica, com o aviso.
        else setLido((a) => ({ ...a, id: chave, estado: a.contrato ? 'ok' : 'erro', erro: e?.message || 'Erro na requisição' }));
      }
    })();
    return () => { vivo = false; };
  }, [chave, contratoId]);

  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  // 409 versao: o registro de agora entra por cima (os campos calculados ficam).
  const atualizarCliente = useCallback((atual) => setLido((a) => (a.cliente ? { ...a, cliente: { ...a.cliente, ...atual } } : a)), []);
  const atualizarContrato = useCallback((atual) => setLido((a) => (a.contrato ? { ...a, contrato: { ...a.contrato, ...atual, servicos: a.contrato.servicos } } : a)), []);
  const atualizarServico = useCallback((sid, atual) => setLido((a) => {
    if (!a.contrato) return a;
    const servicos = (a.contrato.servicos || []).map((s) => (String(s.id) === String(sid) ? { ...s, ...atual, id: s.id } : s));
    return { ...a, contrato: { ...a.contrato, servicos } };
  }), []);

  if (!chave) return { ...INICIAL, estado: 'sumiu', recarregar, atualizarCliente, atualizarContrato, atualizarServico };
  // Primeira leitura (ou outro contrato): carregando. Releitura: o anterior fica na tela.
  const valido = lido.id && lido.id.split('#')[0] === String(contratoId);
  if (!valido) return { ...INICIAL, recarregar, atualizarCliente, atualizarContrato, atualizarServico };
  return { estado: lido.estado, contrato: lido.contrato, cliente: lido.cliente, erro: lido.erro, recarregar, atualizarCliente, atualizarContrato, atualizarServico };
}

/**
 * Anotacoes do cliente: { estado, itens, alertas, erro, recarregar }.
 * `alertas` = as que estao com alerta valendo hoje (o backend calcula).
 */
export function useAnotacoes(clienteId) {
  const [lido, setLido] = useState({ id: null, estado: 'carregando', itens: [], alertas: [], erro: '' });
  const [rodada, setRodada] = useState(0);
  const chave = clienteId !== null && clienteId !== undefined && clienteId !== '' ? `${clienteId}#${rodada}` : null;

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    api.get(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/anotacoes?limite=50`)
      .then((r) => {
        if (!vivo) return;
        setLido({
          id: chave, estado: 'ok', erro: '',
          itens: Array.isArray(r?.itens) ? r.itens : [],
          alertas: Array.isArray(r?.alertas) ? r.alertas : [],
        });
      })
      .catch((e) => {
        if (!vivo) return;
        if (cadastroIndisponivel(e)) setLido({ id: chave, estado: 'sumiu', itens: [], alertas: [], erro: '' });
        else setLido((a) => ({ ...a, id: chave, estado: a.itens.length ? 'ok' : 'erro', erro: e?.message || 'Erro na requisição' }));
      });
    return () => { vivo = false; };
  }, [chave, clienteId]);

  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  if (!chave) return { estado: 'sumiu', itens: [], alertas: [], erro: '', recarregar };
  const valido = lido.id && lido.id.split('#')[0] === String(clienteId);
  if (!valido) return { estado: 'carregando', itens: [], alertas: [], erro: '', recarregar };
  return { estado: lido.estado, itens: lido.itens, alertas: lido.alertas, erro: lido.erro, recarregar };
}
