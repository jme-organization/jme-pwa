// src/components/planos/ModalPlano.jsx — criar/editar plano (fatia A4).
//
// Comercial (nome, tipo, valor, ativo), rede (download/upload), POPs onde e
// vendido e politica de bloqueio (so dado: "regra guardada — passa a valer com o
// RADIUS proprio"). O PUT leva a `versao` lida; 409 = alguem mudou: o formulario
// recarrega do plano de agora e a pessoa confere. Preco mudou: o modal nao fecha
// sozinho — diz quantos contratos continuam no preco antigo e oferece o reajuste
// em lote ja filtrado pelo plano (so dono/administrador).
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiTrendingUp } from 'react-icons/fi';
import { api } from '../../api/client';
import { Campo, Segmentado } from '../novoCliente/Campos';
import {
  TIPOS_PLANO, NOTA_POLITICA, formDoPlano, corpoDoPlano, resultadoDoPlano, frasePrecoMudou,
} from '../../utils/planos';
import { fmtCentavos } from '../../utils/efi';

function Politica({ form, erros, mudar }) {
  const p = form.politica;
  const set = (k) => (v) => mudar((f) => ({ ...f, politica: { ...f.politica, [k]: v } }));
  const num = { inputMode: 'numeric', placeholder: '—' };
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Política de bloqueio</legend>
      <p className="cli-nota pl-nota">{NOTA_POLITICA}</p>
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={p.auto_bloqueio} onChange={(e) => set('auto_bloqueio')(e.target.checked)} />
        Bloquear automaticamente quem não pagar
      </label>
      <div className="wiz-grade">
        <Campo campo="pl.politica.dias_aviso" rotulo="Avisar (dias depois do vencimento)" opcional valor={p.dias_aviso} onMudar={set('dias_aviso')} erro={erros['politica.dias_aviso']} {...num} />
        <Campo campo="pl.politica.dias_reducao" rotulo="Reduzir (dias depois)" opcional valor={p.dias_reducao} onMudar={set('dias_reducao')} erro={erros['politica.dias_reducao']} {...num} />
        <Campo campo="pl.politica.velocidade_reduzida_kbps" rotulo="Velocidade reduzida (kbps)" opcional valor={p.velocidade_reduzida_kbps} onMudar={set('velocidade_reduzida_kbps')} erro={erros['politica.velocidade_reduzida_kbps']} {...num} />
        <Campo campo="pl.politica.dias_bloqueio" rotulo="Bloquear (dias depois)" opcional valor={p.dias_bloqueio} onMudar={set('dias_bloqueio')} erro={erros['politica.dias_bloqueio']} {...num} />
      </div>
    </fieldset>
  );
}

function Pops({ form, pops, mudar }) {
  if (pops.estado !== 'ok' || !pops.itens.length) {
    return (
      <div className="wiz-campo">
        <span className="wiz-rotulo">POPs onde é vendido</span>
        <p className="cli-nota">{pops.estado === 'carregando' ? 'Lendo os POPs…' : 'Não consegui ler a lista de POPs: o plano fica como está nesse ponto.'}</p>
      </div>
    );
  }
  const alternar = (id) => mudar((f) => ({ ...f, pops: f.pops.includes(id) ? f.pops.filter((x) => x !== id) : [...f.pops, id] }));
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">POPs onde é vendido</legend>
      <div className="pl-pops">
        {pops.itens.map((p) => (
          <label key={p.id} className="marcavel wiz-marcavel">
            <input type="checkbox" checked={form.pops.includes(String(p.id))} onChange={() => alternar(String(p.id))} />
            {p.nome || p.id}
          </label>
        ))}
      </div>
      <p className="wiz-dica">Nenhum marcado = vendido em todos os POPs.</p>
    </fieldset>
  );
}

function Resultado({ plano, res, acessoTotal, onFechar }) {
  return (
    <>
      <div className="cad-resultado" role="status">
        {res.precoMudou && (
          <div className="aviso aviso-info">
            <span className="aviso-corpo">
              Preço novo: <span className="din">{fmtCentavos(res.precoMudou.para)}</span> (era {fmtCentavos(res.precoMudou.de)}). Vale só para contrato novo.
              <span className="aviso-detalhe pl-frase">{frasePrecoMudou(res.contratos)}</span>
            </span>
          </div>
        )}
        {res.avisos.map((a) => <div key={a} className="aviso aviso-info"><span className="aviso-corpo">{a}</span></div>)}
        {res.reajuste && (acessoTotal ? (
          <Link className="acao-btn acao-btn--reversivel pl-reajuste" to={res.reajuste}>
            <FiTrendingUp aria-hidden="true" /> Reajustar contratos de {plano?.nome || 'este plano'}
          </Link>
        ) : <p className="cli-nota">O reajuste em lote é do dono ou do administrador.</p>)}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-primario ed-btn" onClick={onFechar}>Fechar</button>
      </div>
    </>
  );
}

export function ModalPlano({ plano, pops, acessoTotal = false, onClose, onSalvo }) {
  const [base, setBase] = useState(plano);
  const [form, setForm] = useState(() => formDoPlano(plano));
  const [erros, setErros] = useState({});
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [res, setRes] = useState(null);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const salvar = async () => {
    const { erros: e, corpo } = corpoDoPlano(form, base);
    setErros(e);
    if (!corpo) { setMsg(e.geral ? { tom: 'erro', texto: e.geral } : null); return; }
    setSalvando(true);
    setMsg(null);
    try {
      if (base) {
        const r = await api.put(`/api/planos/${encodeURIComponent(base.id)}`, corpo);
        onSalvo?.();
        const lido = resultadoDoPlano(r);
        if (lido && (lido.precoMudou || lido.avisos.length)) { setBase(r); setRes(lido); } else onClose();
      } else {
        await api.post('/api/planos', corpo);
        onSalvo?.();
        onClose();
      }
    } catch (err) {
      const c = err?.corpo || {};
      if (err?.status === 409 && (c.codigo === 'versao' || c.codigo === 'versao_obrigatoria')) {
        // Alguem mudou o plano: recarrega do plano de agora (sem juntar — a pessoa confere e refaz).
        if (c.atual && typeof c.atual === 'object') { setBase(c.atual); setForm(formDoPlano(c.atual)); }
        setMsg({ tom: 'alerta', texto: 'Alguém mudou este plano agora. Recarreguei o plano como está: confira e salve de novo.' });
        onSalvo?.();
      } else if (err?.status === 400 && Array.isArray(c.detalhes)) {
        setMsg({ tom: 'erro', texto: c.detalhes.join(' · ') });
      } else {
        setMsg({ tom: 'erro', texto: c.erro || err?.message || 'Não consegui salvar o plano.' });
      }
    }
    setSalvando(false);
  };

  return (
    <div className="modal-overlay" onClick={salvando ? undefined : onClose}>
      <div className="modal-box modal-grande pl-modal" role="dialog" aria-modal="true" aria-labelledby="plano-titulo" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title" id="plano-titulo">{res ? `Plano salvo · ${base?.nome || ''}` : (plano ? 'Editar plano' : 'Novo plano')}</div>

        {res ? <Resultado plano={base} res={res} acessoTotal={acessoTotal} onFechar={onClose} /> : (
          <form noValidate onSubmit={(e) => { e.preventDefault(); salvar(); }}>
            <fieldset className="ed-campos" disabled={salvando}>
              <Campo campo="pl.nome" rotulo="Nome" valor={form.nome} onMudar={set('nome')} erro={erros.nome} placeholder="Ex: Fibra 300" maxLength={80} />
              <div className="wiz-campo">
                <span className="wiz-rotulo" id="pl-tipo-rotulo">Tipo</span>
                <Segmentado id="pl-tipo" rotuloId="pl-tipo-rotulo" opcoes={TIPOS_PLANO.map((t) => ({ valor: t.id, rotulo: t.rotulo }))} valor={form.tipo} onEscolher={set('tipo')} erro={erros.tipo} />
              </div>
              <div className="wiz-grade">
                <Campo campo="pl.valor" rotulo="Valor (R$)" valor={form.valor} onMudar={set('valor')} erro={erros.valor} inputMode="decimal" placeholder="99,90"
                  dica={plano ? 'Preço novo vale só para contrato novo.' : undefined} />
                <div className="wiz-campo pl-ativo">
                  <span className="wiz-rotulo">Situação</span>
                  <label className="marcavel wiz-marcavel">
                    <input type="checkbox" checked={form.ativo} onChange={(e) => set('ativo')(e.target.checked)} />
                    Plano ativo (vende)
                  </label>
                </div>
              </div>
              <div className="wiz-grade">
                <Campo campo="pl.download" rotulo="Download (Mbps)" opcional valor={form.download} onMudar={set('download')} erro={erros.download} inputMode="numeric" placeholder="300" />
                <Campo campo="pl.upload" rotulo="Upload (Mbps)" opcional valor={form.upload} onMudar={set('upload')} erro={erros.upload} inputMode="numeric" placeholder="150" />
              </div>
              <Pops form={form} pops={pops} mudar={setForm} />
              <Politica form={form} erros={erros} mudar={setForm} />
            </fieldset>

            {msg && (
              <div className={`aviso ${msg.tom === 'alerta' ? 'aviso-alerta' : 'aviso-erro'} pl-msg`} role="alert">
                <span className="aviso-corpo">{msg.texto}</span>
              </div>
            )}

            <div className="modal-footer">
              <button type="button" className="btn btn-fantasma ed-btn" onClick={onClose} disabled={salvando}>Cancelar</button>
              <button type="submit" className="btn btn-primario ed-btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar plano'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
