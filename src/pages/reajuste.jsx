// src/pages/reajuste.jsx — /painel/reajuste: "Reajuste em lote" (fatia A4).
//
// Decisao 4 do dono: preco de plano muda so contrato novo; o contrato que ja
// existe muda caso a caso (ficha) ou aqui, em lote SELECIONADO. Filtros (plano,
// POP, status, cobrados) + regra (preco do plano / percentual / valor fixo) ->
// "Simular" (nao grava) -> tabela contrato a contrato, NENHUM marcado -> motivo
// -> confirmar -> 202: o servidor roda em segundo plano e a tela acompanha de
// 3 em 3 s (so com a aba visivel). `?lote=<id>` guarda o lote na URL: recarregar
// a pagina continua acompanhando. So dono/administrador.
import React, { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useEu } from '../contexts/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useAcompanharLote } from '../hooks/useAcompanharLote';
import { api } from '../api/client';
import { Spinner } from '../components/Spinner';
import { Campo, Segmentado } from '../components/novoCliente/Campos';
import { PreviaLote } from '../components/reajuste/PreviaLote';
import { AndamentoLote } from '../components/reajuste/AndamentoLote';
import { rotuloPlano } from '../utils/novoCliente';
import {
  STATUS_LOTE, COBRADOS, REGRAS, formReajuste, corpoSimular, corpoAplicar, novaChaveLote, erroReajuste,
} from '../utils/reajuste';

function Vazio({ emoji, titulo, dica }) {
  return (
    <div className="page">
      <div className="vazio">
        <div className="vazio-emoji">{emoji}</div>
        <div>{titulo}</div>
        <div className="vazio-dica">{dica}</div>
      </div>
    </div>
  );
}

function Chips({ rotulo, opcoes, ativo, onAlternar }) {
  return (
    <div className="cli-chips rj-chips" role="group" aria-label={rotulo}>
      <span className="cli-chips-rotulo" aria-hidden="true">{rotulo}</span>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" className="cli-chip" aria-pressed={ativo(o.valor)} onClick={() => onAlternar(o.valor)}>{o.rotulo}</button>
      ))}
    </div>
  );
}

function Filtros({ form, set, erros, planos, pops, simulando, onSimular }) {
  const alternarStatus = (s) => set('status', form.status.includes(s) ? form.status.filter((x) => x !== s) : [...form.status, s]);
  return (
    <form className="card card-pad rj-filtros" noValidate onSubmit={(e) => { e.preventDefault(); onSimular(); }} aria-label="Quem entra e qual regra">
      {/* Revisao do PR #50: enquanto simula, filtros e regra travam (a previa e do que foi enviado). */}
      <fieldset className="ed-campos rj-campos" disabled={simulando}>
      <h2 className="ed-bloco-titulo">Quem entra</h2>
      <div className="wiz-grade">
        <Campo campo="rj.plano" rotulo="Plano" erro={erros.filtros}
          dica={planos.estado === 'erro' ? 'Não consegui ler a lista de planos.' : 'Plano, POP ou os dois.'}>
          <select className="entrada" value={form.plano} onChange={(e) => set('plano', e.target.value)}>
            <option value="">Todos os planos</option>
            {planos.itens.map((p) => <option key={p.id} value={String(p.id)}>{rotuloPlano(p)}{p.ativo === false ? ' (inativo)' : ''}</option>)}
          </select>
        </Campo>
        <Campo campo="rj.pop" rotulo="POP">
          <select className="entrada" value={form.pop} onChange={(e) => set('pop', e.target.value)}>
            <option value="">Todos os POPs</option>
            {pops.map((p) => <option key={p.id} value={String(p.id)}>{p.nome || p.id}</option>)}
          </select>
        </Campo>
      </div>
      <div className="rj-filtro-linha">
        <Chips rotulo="Status" opcoes={STATUS_LOTE} ativo={(v) => form.status.includes(v)} onAlternar={alternarStatus} />
        <Chips rotulo="Cobrança" opcoes={COBRADOS} ativo={(v) => form.cobrados === v} onAlternar={(v) => set('cobrados', v)} />
      </div>
      {erros.status && <div className="wiz-erro">{erros.status}</div>}

      <h2 className="ed-bloco-titulo rj-titulo-regra">Regra</h2>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="rj-regra-rotulo">Novo valor de tabela</span>
        <Segmentado id="rj-regra" rotuloId="rj-regra-rotulo" grade opcoes={REGRAS} valor={form.regra} onEscolher={(v) => set('regra', v)} erro={erros.regra} />
      </div>
      {form.regra === 'preco_do_plano' && <p className="cli-nota">Cada contrato vai para o preço de hoje do plano dele.</p>}
      {form.regra === 'percentual' && (
        <Campo campo="rj.percentual" rotulo="Percentual (%)" valor={form.percentual} onMudar={(v) => set('percentual', v)} erro={erros.percentual}
          inputMode="decimal" placeholder="Ex.: 8 ou -5" dica="Sobre o valor de tabela de cada contrato, arredondado ao centavo. De -50 a 100." />
      )}
      {form.regra === 'novo_valor' && (
        <Campo campo="rj.valor" rotulo="Valor novo (R$)" valor={form.valor} onMudar={(v) => set('valor', v)} erro={erros.valor} inputMode="decimal" placeholder="109,90" />
      )}
      <p className="cli-nota">Contrato com valor diferenciado (preço negociado) fica de fora: ele muda na ficha, caso a caso.</p>
      </fieldset>
      <div className="ed-pe">
        <button type="submit" className="btn btn-primario ed-btn" disabled={simulando}>{simulando ? 'Simulando…' : 'Simular'}</button>
      </div>
    </form>
  );
}

export function PageReajuste() {
  const eu = useEu();
  const [params, setParams] = useSearchParams();
  const loteId = params.get('lote');
  const [form, setForm] = useState(() => formReajuste({ plano: params.get('plano'), pop: params.get('pop'), regra: params.get('regra') }));
  const [erros, setErros] = useState({});
  const [previa, setPrevia] = useState(null);
  const [simulando, setSimulando] = useState(false);
  const [erroSim, setErroSim] = useState(null);
  const [marcados, setMarcados] = useState(() => new Set());
  const [motivo, setMotivo] = useState('');
  const [errosAplicar, setErrosAplicar] = useState({});
  const [confirmando, setConfirmando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [erroAplicar, setErroAplicar] = useState(null);
  const [chave, setChave] = useState(null);
  const [ultimoCorpo, setUltimoCorpo] = useState(null);
  const [retomando, setRetomando] = useState(false);
  // Revisao do PR #50: cada simular ganha um numero; resposta velha e descartada.
  const pedidoAtual = useRef(0);

  const planosLidos = useFetch('/api/planos');
  const popsLidos = useFetch('/api/gestao/pops');
  const acompanhar = useAcompanharLote(loteId);

  const planos = {
    estado: planosLidos.data ? 'ok' : planosLidos.error ? 'erro' : 'carregando',
    itens: Array.isArray(planosLidos.data?.planos) ? [...planosLidos.data.planos].sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')) : [],
  };
  const pops = useMemo(() => (Array.isArray(popsLidos.data?.pops) ? popsLidos.data.pops.filter((p) => p && p.id !== undefined && p.id !== null) : []), [popsLidos.data]);
  const nomePop = (id) => pops.find((p) => String(p.id) === String(id))?.nome || (id ?? '—');

  if (eu && !eu.acesso_total) {
    return <Vazio emoji="🔒" titulo="O reajuste em lote é só para dono ou administrador." dica="Para mudar o valor de um contrato, use a ficha dele (aba Contrato, Plano e cobrança)." />;
  }

  // Mudou filtro ou regra: a previa velha nao vale (nunca aplicar o que nao foi simulado).
  const limparPrevia = () => { setPrevia(null); setMarcados(new Set()); setConfirmando(false); setErroAplicar(null); setErrosAplicar({}); };
  const set = (k, v) => { pedidoAtual.current += 1; setSimulando(false); limparPrevia(); setErroSim(null); setForm((f) => ({ ...f, [k]: v })); };

  const simular = async () => {
    const { erros: e, corpo } = corpoSimular(form);
    setErros(e);
    if (!corpo) return;
    const meu = ++pedidoAtual.current;
    setSimulando(true);
    setErroSim(null);
    limparPrevia();
    try {
      const r = await api.post('/api/cadastro/reajustes/simular', corpo, 60000);
      if (meu !== pedidoAtual.current) return;
      setPrevia(r);
      setChave(novaChaveLote());
    } catch (err) {
      if (meu !== pedidoAtual.current) return;
      setErroSim(erroReajuste(err));
    }
    setSimulando(false);
  };

  const marcar = (id) => { setConfirmando(false); setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };
  const marcarTodos = () => { setConfirmando(false); setMarcados(new Set((previa?.itens || []).map((i) => String(i.contrato_id)))); };
  const limpar = () => { setConfirmando(false); setMarcados(new Set()); };

  const pedirConfirmacao = () => {
    const { erros: e } = corpoAplicar({ chave, motivo, regra: previa?.regra, itens: previa?.itens, marcados });
    setErrosAplicar(e);
    if (!Object.keys(e).length) setConfirmando(true);
  };

  const enviar = async (corpo) => {
    setAplicando(true);
    setErroAplicar(null);
    setUltimoCorpo(corpo);
    try {
      const r = await api.post('/api/cadastro/reajustes/aplicar', corpo, 60000);
      const id = r?.lote_id;
      if (id) setParams((p) => { const n = new URLSearchParams(p); n.set('lote', id); return n; });
      setConfirmando(false);
    } catch (err) {
      const e = erroReajuste(err);
      // A mesma chave ja foi com outra selecao: pedido novo, a pessoa confirma de novo.
      if (e.tipo === 'chave') { setChave(novaChaveLote()); setConfirmando(false); }
      setErroAplicar(e);
    }
    setAplicando(false);
  };

  const aplicar = () => {
    const { erros: e, corpo } = corpoAplicar({ chave, motivo, regra: previa?.regra, itens: previa?.itens, marcados });
    setErrosAplicar(e);
    if (corpo) enviar(corpo);
  };

  const retomar = async () => {
    setRetomando(true);
    try {
      await api.post(`/api/cadastro/reajustes/${encodeURIComponent(loteId)}/retomar`, {});
    } catch (err) {
      setErroAplicar(erroReajuste(err));
    }
    setRetomando(false);
    acompanhar.recarregar();
  };

  const novo = () => {
    limparPrevia();
    setMotivo('');
    setUltimoCorpo(null);
    setParams((p) => { const n = new URLSearchParams(p); n.delete('lote'); return n; });
  };

  return (
    <div className="page page-larga rj-pagina">
      <div className="page-topo">
        <div>
          <h1 className="page-title">Reajuste em lote</h1>
          <div className="page-sub">Muda o valor de tabela só dos contratos que você marcar. Preço de plano não muda contrato que já existe.</div>
        </div>
      </div>

      {loteId ? (
        <>
          {erroAplicar && <div className="aviso aviso-erro mb-3" role="alert"><span className="aviso-corpo">{erroAplicar.texto}</span></div>}
          <AndamentoLote
            lote={acompanhar.lote} erro={acompanhar.erro} retomando={retomando} onRetomar={retomar} onNovo={novo}
            onTentar={acompanhar.erro === 'rede' ? acompanhar.recarregar : (ultimoCorpo ? () => enviar(ultimoCorpo).then(acompanhar.recarregar) : null)}
          />
        </>
      ) : (
        <div className="rj-grade">
          <Filtros form={form} set={set} erros={erros} planos={planos} pops={pops} simulando={simulando} onSimular={simular} />
          <div className="rj-coluna">
            {erroSim && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erroSim.texto}</span></div>}
            {simulando && <Spinner />}
            {!simulando && !previa && !erroSim && (
              <div className="vazio vazio-curto">
                <span className="vazio-emoji">📈</span>
                Escolha quem entra e a regra, e toque em Simular
                <span className="vazio-dica">A prévia não muda nada: mostra contrato a contrato o valor de hoje e o novo.</span>
              </div>
            )}
            {previa && (
              <PreviaLote
                previa={previa} marcados={marcados} onMarcar={marcar} onMarcarTodos={marcarTodos} onLimpar={limpar} nomePop={nomePop}
                motivo={motivo} onMotivo={(v) => { setMotivo(v); setConfirmando(false); }} erros={errosAplicar}
                confirmando={confirmando} onPedirConfirmacao={pedirConfirmacao} onVoltar={() => setConfirmando(false)}
                onAplicar={aplicar} aplicando={aplicando} erroAplicar={erroAplicar}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
