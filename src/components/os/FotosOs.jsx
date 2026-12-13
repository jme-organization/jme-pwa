// src/components/os/FotosOs.jsx — fotos da OS (fatia E3).
//
// BotaoFoto: abre a camera do celular (`capture="environment"`); a foto e
// comprimida no aparelho e vai para a fila (hooks/useFotosOs.js). FilaFotos:
// o que ainda nao chegou ao servidor, cada uma com o estado em texto e
// "Tentar de novo"/"Descartar" — nunca trava o resto. FotosOs: o bloco da
// gaveta, com as fotos gravadas (URL assinada de 5 min) e, para quem
// despacha, "Tirar foto" (foto errada) com o motivo. Botoes de 44-48px, sem
// animacao (acao de toda hora). Classes `.os-foto*` no DESIGN.md.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FiCamera } from 'react-icons/fi';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Spinner } from '../Spinner';
import { ErroFolha, TIMEOUT_OS_MS, baseOs } from './comum';
import { useFilaFotos, useFotosOs } from '../../hooks/useFotosOs';
import { contadoresFotoDaResposta } from '../../utils/fotosOs';
import { textoTamanho } from '../../utils/cadastroA5';
import { fmtQuando } from '../../utils/atendimento';
import { textoErroOs } from '../../utils/os';
import { avisar } from '../../utils/toast';

/** Botao que abre a camera. `onArquivo(file)` recebe a foto tirada. */
export function BotaoFoto({ id, rotulo = 'Tirar foto', desabilitado = false, primario = false, onArquivo }) {
  const entrada = useRef(null);
  return (
    <>
      <button type="button" className={`btn ${primario ? 'btn-primario' : 'btn-fantasma'} ed-btn`} disabled={desabilitado}
        onClick={() => entrada.current?.click()}>
        <FiCamera aria-hidden="true" /> {rotulo}
      </button>
      <input ref={entrada} id={id} type="file" accept="image/*" capture="environment" hidden aria-label={rotulo}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ''; // a mesma foto de novo dispara de novo
          if (f) onArquivo(f);
        }} />
    </>
  );
}

const ESTADO = { enviando: 'Enviando…', esperando: 'Na fila do aparelho', recusada: 'Recusada' };

/** Fotos da OS ainda no aparelho. `nomeDoItem(itemId)` = o rotulo do item do checklist. */
export function FilaFotos({ fila, nomeDoItem = () => null }) {
  const vivo = useRef(true);
  const limparRef = useRef(fila.limparRecusadas);
  limparRef.current = fila.limparRecusadas;
  const recusadasMostradas = useRef(new Set());
  for (const x of fila.itens) {
    if (x.estado === 'recusada') recusadasMostradas.current.add(x.id);
  }
  useEffect(() => {
    vivo.current = true;
    const mostradas = recusadasMostradas.current;
    return () => {
      vivo.current = false;
      const ids = [...mostradas];
      if (!ids.length) return;
      // Microtask: no StrictMode o efeito remonta de imediato (vivo volta a true); no fechar de verdade limpa.
      Promise.resolve().then(() => { if (!vivo.current) limparRef.current?.(ids); });
    };
  }, []);
  if (!fila.itens.length) return null;
  return (
    <>
      <ul className="os-fotos" aria-label="Fotos ainda no aparelho">
        {fila.itens.map((x) => (
          <li key={x.id} className={`os-foto os-foto--fila${x.estado === 'recusada' ? ' os-foto--recusada' : ''}`}>
            <img className="os-foto-img" src={`data:image/jpeg;base64,${x.base64}`} alt={nomeDoItem(x.itemId) || 'Foto na fila'} />
            <span className="os-foto-nome">{nomeDoItem(x.itemId) || 'Foto avulsa'}</span>
            <span className="os-foto-texto" role="status">{ESTADO[x.estado] || x.estado}{x.tamanho ? ` · ${textoTamanho(x.tamanho)}` : ''}</span>
            {x.erro && <span className="os-foto-texto">{x.erro}</span>}
            {x.estado === 'esperando' && (
              <button type="button" className="btn btn-primario" onClick={() => fila.tentar(x.id)}>Tentar de novo</button>
            )}
            {x.estado !== 'enviando' && (
              <button type="button" className="btn btn-fantasma a5-tirar" onClick={() => fila.descartar(x.id)}>Descartar</button>
            )}
          </li>
        ))}
      </ul>
      {fila.soNaMemoria && (
        <div className="aviso aviso-alerta" role="status">
          <span className="aviso-corpo">As fotos não couberam no armazenamento do aparelho: não feche o painel até elas chegarem.</span>
        </div>
      )}
    </>
  );
}

function FolhaRemover({ foto, nome, ocupado, msg, onConfirmar, onFechar }) {
  const [motivo, setMotivo] = useState('');
  const ok = motivo.trim().length >= 3;
  return (
    <Folha titulo="Tirar esta foto da OS" frase="A foto sai da OS e do armazenamento. Se era obrigatória, volta a faltar. Diga o porquê."
      ocupado={ocupado} onFechar={onFechar} id="os-foto-remover">
      <p className="a5-item-meta">{nome}{foto.criado_em ? ` · ${fmtQuando(foto.criado_em)}` : ''}{foto.por?.nome ? ` · por ${foto.por.nome}` : ''}</p>
      <div className="wiz-campo">
        <label className="wiz-rotulo" htmlFor="os-foto-remover-motivo">Motivo</label>
        <textarea id="os-foto-remover-motivo" className="entrada" rows={2} maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ex.: foto de outra casa" />
      </div>
      <ErroFolha texto={msg} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={ocupado}>Voltar</button>
        <button type="button" className="btn btn-perigo ed-btn" disabled={!ok || ocupado} onClick={() => onConfirmar(motivo.trim())}>
          {ocupado ? 'Tirando…' : 'Tirar a foto'}
        </button>
      </div>
    </Folha>
  );
}

/**
 * Bloco de fotos da gaveta. `itens` = checklist do motivo (nome do item de foto).
 * `podeEnviar`: quem executa, com a OS em execucao. `podeRemover`: `os.despachar`.
 */
export function FotosOs({ os, itens = [], podeEnviar, podeRemover, onMudou }) {
  const temFotos = Number(os.fotos_total ?? 0) > 0;
  const lista = useFotosOs(os.id, temFotos);
  const { reler } = lista;
  const enviada = useCallback((r) => {
    const parcial = contadoresFotoDaResposta(r, os.id);
    if (parcial) onMudou?.(parcial);
    reler();
  }, [onMudou, os.id, reler]);
  const fila = useFilaFotos(os.id, { onEnviada: enviada });
  const [erroFoto, setErroFoto] = useState('');
  const [remover, setRemover] = useState(null);
  const [removendo, setRemovendo] = useState(false);
  const [msgRemover, setMsgRemover] = useState('');
  const [quebrada, setQuebrada] = useState(false); // URL assinada venceu (5 min)
  const nomeDoItem = (id) => (id ? itens.find((x) => x.id === id)?.nome || id : null);
  const fotos = temFotos ? (lista.dados?.fotos || []) : [];
  const limite = lista.dados?.limite || 10;

  const tirar = async (arquivo) => {
    setErroFoto('');
    const erro = await fila.adicionar(arquivo, null);
    if (erro) setErroFoto(erro);
  };
  const confirmarRemover = async (motivo) => {
    setRemovendo(true);
    setMsgRemover('');
    try {
      const r = await api.post(`${baseOs(os.id)}/fotos/${encodeURIComponent(remover.id)}/remover`, { motivo }, TIMEOUT_OS_MS);
      if (r?.os) onMudou?.(r.os);
      avisar(r?.arquivo === 'apagar_pendente' ? 'Foto tirada da OS (o arquivo sai do armazenamento depois)' : 'Foto tirada da OS');
      setRemover(null);
      reler();
    } catch (e) {
      setMsgRemover(e?.corpo?.codigo === 'motivo_obrigatorio' ? 'Escreva o motivo (pelo menos 3 letras).' : textoErroOs(e));
    } finally {
      setRemovendo(false);
    }
  };

  return (
    <div>
      {temFotos && lista.carregando && <Spinner />}
      {lista.erro && !lista.dados && (
        <div className="aviso aviso-erro" role="alert">
          <span className="aviso-corpo">Não consegui ler as fotos. {textoErroOs(lista.erro)}</span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={reler}>Tentar de novo</button>
        </div>
      )}
      {lista.dados && lista.dados.armazenamento_disponivel === false && (
        <div className="aviso aviso-alerta" role="status"><span className="aviso-corpo">O armazenamento de fotos está fora do ar: as imagens não abrem agora.</span></div>
      )}
      {fotos.length > 0 && (
        <ul className="os-fotos" aria-label={`Fotos da OS (${fotos.length} de ${limite})`}>
          {fotos.map((f) => (
            <li key={f.id} className="os-foto">
              {f.url
                ? <a className="os-foto-link" href={f.url} target="_blank" rel="noopener noreferrer"><img className="os-foto-img" src={f.url} alt={nomeDoItem(f.item_id) || f.legenda || 'Foto da OS'} loading="lazy" onError={() => setQuebrada(true)} /></a>
                : <span className="os-foto-texto">Imagem indisponível agora.</span>}
              <span className="os-foto-nome">{nomeDoItem(f.item_id) || f.legenda || 'Foto avulsa'}</span>
              <span className="os-foto-texto">{[f.criado_em ? fmtQuando(f.criado_em) : null, f.por?.nome ? `por ${f.por.nome}` : null, f.tamanho_bytes ? textoTamanho(f.tamanho_bytes) : null].filter(Boolean).join(' · ')}</span>
              {podeRemover && (
                <button type="button" className="btn btn-fantasma a5-tirar" onClick={() => { setMsgRemover(''); setRemover(f); }}>Tirar foto</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {quebrada && (
        <div className="ed-pe">
          <button type="button" className="btn btn-fantasma ed-btn" onClick={() => { setQuebrada(false); reler(); }}>Recarregar fotos</button>
        </div>
      )}
      {!temFotos && !fila.itens.length && <p className="cli-nota">Nenhuma foto nesta OS.</p>}
      <FilaFotos fila={fila} nomeDoItem={nomeDoItem} />
      {erroFoto && <ErroFolha texto={erroFoto} />}
      {podeEnviar && (
        <div className="ed-pe">
          <BotaoFoto id={`os-foto-avulsa-${os.id}`} rotulo={fila.preparando ? 'Preparando foto…' : 'Foto avulsa'} desabilitado={fila.preparando} onArquivo={tirar} />
        </div>
      )}
      {remover && (
        <FolhaRemover foto={remover} nome={nomeDoItem(remover.item_id) || remover.legenda || 'Foto avulsa'} ocupado={removendo} msg={msgRemover}
          onConfirmar={confirmarRemover} onFechar={() => setRemover(null)} />
      )}
    </div>
  );
}
