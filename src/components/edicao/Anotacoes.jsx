// src/components/edicao/Anotacoes.jsx — anotacoes do cliente e o alerta ao abrir a ficha (fatia A3).
//
// GET/POST /api/cadastro/clientes/:id/anotacoes. So acrescenta (nao se edita nem
// apaga), sem `versao`, e vale TAMBEM em registro do SGP (POP do socio). Anotacao
// com alerta valendo hoje vira a faixa ambar no topo da ficha, em qualquer aba.
// A `chave` nasce na primeira tentativa de "Anotar" e vale no retry; depois de
// gravar, a proxima anotacao nasce com outra.
import React, { useState } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { api } from '../../api/client';
import {
  TIPOS_ANOTACAO, rotuloTipoAnotacao, formAnotacao, validarAnotacao, corpoAnotacao, textoAlerta, autoriaAnotacao,
  novaChaveEdicao, lerErroEdicao, PERM_EDITAR,
} from '../../utils/edicaoCadastro';
import { avisar } from '../../utils/toast';
import { Campo } from '../novoCliente/Campos';
import { Spinner } from '../Spinner';

const MAX_NA_FAIXA = 3;

/** Faixa no topo da ficha: as anotacoes com alerta valendo hoje. */
export function AlertaAnotacoes({ alertas, onVer }) {
  if (!Array.isArray(alertas) || !alertas.length) return null;
  const mostra = alertas.slice(0, MAX_NA_FAIXA);
  const resto = alertas.length - mostra.length;
  return (
    <div className="aviso aviso-alerta ed-faixa-alerta" role="alert">
      <FiAlertTriangle aria-hidden="true" className="ed-faixa-icone" />
      <span className="aviso-corpo">
        <span className="ed-faixa-titulo">{alertas.length === 1 ? 'Anotação com alerta' : `${alertas.length} anotações com alerta`}</span>
        <ul className="ed-faixa-lista">
          {mostra.map((a) => (
            <li key={a.id}>
              <span className="ed-faixa-texto">{a.texto}</span>
              <span className="aviso-detalhe">{[autoriaAnotacao(a), textoAlerta(a.alerta)].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
        {resto > 0 && <span className="aviso-detalhe">E mais {resto}.</span>}
      </span>
      {onVer && <button type="button" className="btn btn-fantasma cad-btn" onClick={onVer}>Ver anotações</button>}
    </div>
  );
}

function FormAnotacao({ clienteId, contratoId, onGravado }) {
  const [f, setF] = useState(formAnotacao);
  const [chave, setChave] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState(null);
  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const anotar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const locais = validarAnotacao(f);
    setErros(locais);
    if (Object.keys(locais).length) return;
    const k = chave || novaChaveEdicao();
    setChave(k);
    setEnviando(true);
    setErro(null);
    try {
      const r = await api.post(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/anotacoes`, { ...corpoAnotacao(f, { contratoId }), chave: k });
      setF(formAnotacao());
      setChave(null);
      avisar(r?.repetido ? 'Anotação já estava gravada.' : 'Anotação gravada.', 'ok');
      onGravado?.();
    } catch (err) {
      const x = lerErroEdicao(err);
      if (x.tipo === 'chave') {
        // A anotacao com esta chave ja foi gravada (a resposta se perdeu): relê a lista.
        setChave(null);
        setErro({ texto: 'Uma anotação com este envio já tinha sido gravada. Recarreguei a lista: confira antes de anotar de novo.' });
        onGravado?.();
      } else {
        setErros(x.erros || {});
        setErro(x);
      }
    }
    setEnviando(false);
  };

  // Fechar a ficha so pergunta se ha texto escrito (formulario vazio nao e edicao aberta).
  return (
    <form
      className="ed-form ed-anotar" onSubmit={anotar} noValidate aria-label="Nova anotação"
      data-edicao-aberta={f.texto.trim() ? 'true' : undefined}
    >
      <Campo campo="ed-anot.texto" rotulo="Nova anotação" erro={erros.texto}>
        <textarea className="entrada" value={f.texto} onChange={(e) => mudar('texto')(e.target.value)} maxLength={1000} rows={3} />
      </Campo>
      <div className="wiz-grade">
        <Campo campo="ed-anot.tipo" rotulo="Assunto">
          <select className="entrada" value={f.tipo} onChange={(e) => mudar('tipo')(e.target.value)}>
            {TIPOS_ANOTACAO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
          </select>
        </Campo>
        {f.alerta && (
          <Campo campo="ed-anot.fim" rotulo="Alerta até" opcional tipo="date" valor={f.alertaFim} onMudar={mudar('alertaFim')} erro={erros['alerta.fim']} dica="Vazio = sem data para acabar." />
        )}
      </div>
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={f.alerta} onChange={(e) => mudar('alerta')(e.target.checked)} />
        <span>Mostrar como alerta ao abrir a ficha</span>
      </label>
      {contratoId && (
        <label className="marcavel wiz-marcavel">
          <input type="checkbox" checked={f.doContrato} onChange={(e) => mudar('doContrato')(e.target.checked)} />
          <span>Só sobre o contrato {contratoId}</span>
        </label>
      )}
      {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro.texto}</span></div>}
      <div className="ed-pe">
        <button type="submit" className="btn btn-primario ed-btn" disabled={enviando}>{enviando ? 'Gravando…' : 'Anotar'}</button>
      </div>
    </form>
  );
}

/** Bloco Anotacoes da aba Dados. `anot` = useAnotacoes (a ficha le uma vez). */
export function BlocoAnotacoes({ clienteId, contratoId, anot, pode }) {
  if (anot.estado === 'sumiu') return null;
  return (
    <section className="ed-bloco" aria-labelledby="ed-anot-titulo">
      <div className="ed-bloco-cab">
        <h4 className="ed-bloco-titulo" id="ed-anot-titulo">Anotações</h4>
      </div>
      <p className="cli-nota">Anotação não se apaga nem se edita: fica o registro de quem escreveu e quando. Vale também para cliente do SGP.</p>
      {pode(PERM_EDITAR) && <FormAnotacao clienteId={clienteId} contratoId={contratoId} onGravado={anot.recarregar} />}
      {anot.estado === 'carregando' && <Spinner />}
      {anot.erro && (
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui ler as anotações.<span className="aviso-detalhe">{anot.erro}</span></span>
          <button type="button" className="btn btn-fantasma cad-btn" onClick={anot.recarregar}>Tentar de novo</button>
        </div>
      )}
      {anot.estado === 'ok' && !anot.itens.length && <p className="cli-indisponivel">Nenhuma anotação ainda.</p>}
      {anot.itens.length > 0 && (
        <ul className="ed-anotacoes">
          {anot.itens.map((a) => (
            <li key={a.id} className={`ed-anotacao${a.alerta ? ' ed-anotacao--alerta' : ''}`}>
              <div className="ed-anotacao-cab">
                <span className="ed-etiqueta">{rotuloTipoAnotacao(a.tipo)}</span>
                {a.contrato_id && <span className="ed-etiqueta">contrato {a.contrato_id}</span>}
                {a.alerta && <span className="ed-anotacao-alerta">{textoAlerta(a.alerta)}</span>}
              </div>
              <p className="ed-anotacao-texto">{a.texto}</p>
              <span className="ed-anotacao-autoria">{autoriaAnotacao(a)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
