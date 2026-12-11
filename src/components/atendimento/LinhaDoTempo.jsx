// src/components/atendimento/LinhaDoTempo.jsx — comentar e a linha do tempo da ocorrencia.
//
// Comentario so acrescenta (o mesmo desenho das anotacoes da ficha: `.ed-anotar`
// e `.ed-anotacao`). A `chave` nasce com o rascunho e vale ate gravar: toque
// repetido e retry de rede mandam a mesma (o backend devolve o mesmo evento).
// 409 `chave_reusada` = o anterior ja gravou e este texto e outro: chave nova e
// a pessoa toca de novo (aqui e seguro: comentario nao muda estado).
// Em ocorrencia encerrada/cancelada o texto vira "nota interna" e nao reabre:
// a tela diz isso antes do toque.
//
// A OS (fatia E2) usa os mesmos dois: `url` do comentario e `descrever` do evento.
import React, { useRef, useState } from 'react';
import { api } from '../../api/client';
import { novaChave } from '../../utils/acoesRede';
import { descreverEvento, fmtQuando, textoErroAtd, TEXTO_MAX } from '../../utils/atendimento';

const TIMEOUT_MS = 20000;
const chaveNova = () => `cm-${novaChave()}`;

export function Comentar({ oc, onGravou, url, idCampo = 'atd-comentario', alvo = 'ocorrência' }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const chave = useRef(null);
  const fechada = oc.em_aberto === false;

  const enviar = async (e) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || enviando) return;
    if (!chave.current) chave.current = chaveNova();
    setEnviando(true);
    setErro('');
    try {
      await api.post(url || `/api/atendimento/ocorrencias/${encodeURIComponent(oc.id)}/comentarios`, { chave: chave.current, texto: t }, TIMEOUT_MS);
      chave.current = null;
      setTexto('');
      onGravou?.();
    } catch (err) {
      if (err?.corpo?.codigo === 'chave_reusada') {
        chave.current = null;
        setErro('O comentário anterior já tinha sido gravado. Confira a linha do tempo e toque de novo para gravar este.');
      } else {
        setErro(textoErroAtd(err));
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="ed-anotar" onSubmit={enviar} {...(texto.trim() ? { 'data-edicao-aberta': '' } : {})}>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor={idCampo}>{fechada ? 'Nota interna' : 'Comentário'}</label>
        <textarea id={idCampo} className="entrada" rows={2} maxLength={TEXTO_MAX} value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder={fechada ? 'Algo a registrar depois de fechada' : 'O que foi feito, o que o cliente disse…'} aria-describedby={`${idCampo}-dica`} />
        <div className="wiz-dica" id={`${idCampo}-dica`}>
          {fechada ? `A ${alvo} está fechada: a nota entra na linha do tempo e não reabre.` : 'Só a equipe vê. Não se apaga nem se edita.'}
        </div>
      </div>
      {erro && <div className="aviso aviso-erro mb-2" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="ed-pe">
        <button type="submit" className="btn btn-primario ed-btn" disabled={!texto.trim() || enviando}>
          {enviando ? 'Gravando…' : (fechada ? 'Gravar nota' : 'Comentar')}
        </button>
      </div>
    </form>
  );
}

export function LinhaDoTempo({ eventos, cortados, config, descrever = descreverEvento }) {
  const lista = Array.isArray(eventos) ? [...eventos].reverse() : [];
  if (!lista.length) return <p className="cli-nota">Nada registrado ainda.</p>;
  return (
    <>
      <ol className="ed-anotacoes" aria-label="Linha do tempo, mais novo primeiro">
        {lista.map((ev, i) => {
          const d = descrever(ev, config);
          return (
            <li key={ev.id || i} className="ed-anotacao">
              <div className="ed-anotacao-cab">
                <span className="a5-item-titulo">{d.titulo}</span>
              </div>
              {d.texto && <p className="ed-anotacao-texto">{d.texto}</p>}
              <span className="ed-anotacao-autoria">{ev.por?.nome || 'painel'} · {fmtQuando(ev.em)}</span>
            </li>
          );
        })}
      </ol>
      {cortados && <p className="cli-nota">A linha do tempo passou de 200 registros: aqui estão os 200 mais antigos.</p>}
    </>
  );
}
