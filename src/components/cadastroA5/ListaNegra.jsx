// src/components/cadastroA5/ListaNegra.jsx — aba "Lista negra" de Cadastro · Configurações (fatia A5).
//
// GET  /api/cadastro/lista-negra?ativos=1|0      (so acesso total: o handler exige)
// POST /api/cadastro/lista-negra                 { cpfcnpj, motivo, chave }
// POST /api/cadastro/lista-negra/:doc/retirar    { motivo, chave }
// CPF/CNPJ na lista nao ganha cadastro nem contrato novo (o wizard e a troca de
// titular recusam). Bloquear e laranja (reversivel: retirar desfaz); retirar nao
// apaga — o historico fica no proprio registro.
import React, { useRef, useState } from 'react';
import { FiSlash } from 'react-icons/fi';
import { api } from '../../api/client';
import { useLeitura } from '../../hooks/useLeitura';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import {
  formListaNegra, validarListaNegra, corpoListaNegra, documentoFormatado, autoriaListaNegra, erroMotivo, textoErroA5, novaChaveA5,
} from '../../utils/cadastroA5';
import { fmtQuando } from '../../utils/acesso';
import { avisar } from '../../utils/toast';
import { Campo } from '../novoCliente/Campos';
import { FiltroEstado } from '../cadastro/Tarefas';
import { Spinner } from '../Spinner';

const FILTROS = [{ valor: '1', rotulo: 'Bloqueados' }, { valor: '0', rotulo: 'Retirados' }];

function FormBloquear({ onFeito }) {
  const [f, setF] = useState(formListaNegra);
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(null);
  const mudar = (k) => (v) => { chave.current = null; setF((x) => ({ ...x, [k]: v })); };

  const bloquear = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const locais = validarListaNegra(f);
    setErros(locais);
    if (Object.keys(locais).length) return;
    if (!chave.current) chave.current = novaChaveA5('ln');
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post('/api/cadastro/lista-negra', { ...corpoListaNegra(f), chave: chave.current }, 30000);
      const n = Array.isArray(r?.cadastros_marcados) ? r.cadastros_marcados.length : 0;
      avisar(`${documentoFormatado(r?.cpfcnpj)} bloqueado para cadastro${n ? ` (${n} cadastro${n > 1 ? 's' : ''} marcado${n > 1 ? 's' : ''})` : ''}.`, 'ok');
      setF(formListaNegra());
      chave.current = null;
      setEnviando(false);
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) return;
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = null;
      setErro(textoErroA5(err));
    }
  };

  return (
    <form className="card card-pad ed-form a5-cfg-form" onSubmit={bloquear} noValidate aria-label="Bloquear CPF/CNPJ">
      <h2 className="ed-bloco-titulo mb-2">Bloquear para cadastro</h2>
      <fieldset className="ed-campos" disabled={enviando}>
        <div className="wiz-grade">
          <Campo campo="a5-ln.documento" rotulo="CPF ou CNPJ" valor={f.documento} onMudar={mudar('documento')} erro={erros.documento} autoCapitalize="characters" autoComplete="off" />
          <Campo campo="a5-ln.motivo" rotulo="Motivo" valor={f.motivo} onMudar={mudar('motivo')} erro={erros.motivo} maxLength={300} placeholder="ex.: calote no POP OURO, fraude" />
        </div>
      </fieldset>
      <p className="cli-nota">Bloqueia mesmo quem ainda não tem cadastro aqui. Quem cadastra só vê “bloqueado”, nunca o motivo.</p>
      {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="ed-pe">
        <button type="submit" className="acao-btn acao-btn--reversivel" disabled={enviando}>
          <FiSlash aria-hidden="true" /> {enviando ? 'Bloqueando…' : 'Bloquear cadastro'}
        </button>
      </div>
    </form>
  );
}

function Retirar({ item, onFeito, onVoltar }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(novaChaveA5('lnr'));
  const retirar = async () => {
    const m = erroMotivo(motivo);
    if (m) { setErro(m); return; }
    setEnviando(true);
    setErro('');
    try {
      await api.post(`/api/cadastro/lista-negra/${encodeURIComponent(item.cpfcnpj || item.id)}/retirar`, { motivo: motivo.trim(), chave: chave.current }, 30000);
      avisar(`${documentoFormatado(item.cpfcnpj || item.id)} pode ganhar cadastro de novo.`, 'ok');
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) { onVoltar(); return; }
      if (err?.status === 404) { onFeito(); return; }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = novaChaveA5('lnr');
      setErro(textoErroA5(err));
    }
  };
  return (
    <div className="cad-concluir">
      <Campo campo={`a5-lnr-${item.id}`} rotulo="Por que retirar" valor={motivo} onMudar={setMotivo} maxLength={300} placeholder="ex.: dívida quitada" />
      {erro && <div className="aviso aviso-erro mb-2" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="cad-confirma" role="group" aria-label="Confirmar retirada">
        <span className="cad-confirma-frase">O CPF/CNPJ volta a poder ganhar cadastro e contrato.</span>
        <button type="button" className="btn btn-fantasma cad-btn" onClick={onVoltar} disabled={enviando}>Voltar</button>
        <button type="button" className="btn btn-primario cad-btn" onClick={retirar} disabled={enviando}>{enviando ? 'Retirando…' : 'Retirar da lista'}</button>
      </div>
    </div>
  );
}

function Item({ item, onMudou }) {
  const [retirando, setRetirando] = useState(false);
  const hist = Array.isArray(item.historico) ? [...item.historico].reverse() : [];
  return (
    <li className={`cad-item a5-ln-item${item.ativo ? ' a5-ln-item--ativo' : ''}`}>
      <div className="a5-item-cab">
        <div className="a5-item-texto">
          <span className="a5-item-titulo cli-mono a5-doc">{documentoFormatado(item.cpfcnpj || item.id)}</span>
          <span className="a5-item-desc">{item.ativo ? item.motivo : (item.motivo_retirada ? `Retirado: ${item.motivo_retirada}` : 'Retirado da lista')}</span>
          <span className="a5-item-meta">
            {item.ativo ? autoriaListaNegra(item) : [item.retirado_por ? `por ${item.retirado_por}` : null, item.retirado_em ? fmtQuando(item.retirado_em) : null].filter(Boolean).join(' · ')}
          </span>
        </div>
        {item.ativo && !retirando && (
          <div className="a5-item-acoes">
            <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setRetirando(true)}>Retirar</button>
          </div>
        )}
      </div>
      {hist.length > 1 && (
        <details className="wiz-detalhe a5-hist">
          <summary>Histórico ({hist.length})</summary>
          <ul className="a5-hist-lista">
            {hist.map((h, i) => (
              <li key={`${h.em}-${i}`}>
                <b>{h.acao === 'adicionado' ? 'Bloqueado' : 'Retirado'}</b> · {h.motivo} · {[h.por, h.em ? fmtQuando(h.em) : null].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        </details>
      )}
      {retirando && <Retirar item={item} onVoltar={() => setRetirando(false)} onFeito={() => { setRetirando(false); onMudou(); }} />}
    </li>
  );
}

export function ListaNegra() {
  const [ativos, setAtivos] = useState('1');
  const { data, error, loading, refetch } = useLeitura(`/api/cadastro/lista-negra?ativos=${ativos}&limite=200`, 30000);
  const itens = Array.isArray(data?.itens) ? data.itens : [];
  return (
    <div className="a5-cfg">
      <FormBloquear onFeito={refetch} />
      <div className="eq-topo mt-3">
        <FiltroEstado rotulo="Quais CPF/CNPJ" opcoes={FILTROS} valor={ativos} onEscolher={setAtivos} />
      </div>
      {loading && <Spinner />}
      {error && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">Não consegui ler a lista negra.<span className="aviso-detalhe">{error}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={refetch}>Tentar de novo</button>
        </div>
      )}
      {!loading && !error && !itens.length && (
        <div className="vazio">
          <div className="vazio-emoji">🗂️</div>
          <div>{ativos === '1' ? 'Nenhum CPF/CNPJ bloqueado.' : 'Nenhum CPF/CNPJ retirado da lista ainda.'}</div>
          <div className="vazio-dica">Bloqueie acima quem não pode ganhar cadastro novo.</div>
        </div>
      )}
      {!loading && itens.length > 0 && (
        <ul className="cad-lista" aria-label={ativos === '1' ? 'CPF/CNPJ bloqueados' : 'CPF/CNPJ retirados'}>
          {itens.map((it) => <Item key={it.id} item={it} onMudou={refetch} />)}
        </ul>
      )}
    </div>
  );
}
