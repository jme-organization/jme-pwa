// src/components/os/comum.jsx — pecas que as telas de OS dividem: a escrita com
// versao (e o que fazer no 409), o aviso de sobreposicao e a frase de erro
// dentro de folha. Nenhuma classe nova: `.aviso-*` como no resto do painel.
import React, { useCallback, useState } from 'react';
import { avisar } from '../../utils/toast';
import { conflitoJaFeito, linhasSobreposicao, pedeRelerOs, textoConflitoOs, textoErroOs } from '../../utils/os';

export const TIMEOUT_OS_MS = 20000;
export const baseOs = (id) => `/api/atendimento/os/${encodeURIComponent(id)}`;

export function ErroFolha({ texto, tom = 'erro' }) {
  if (!texto) return null;
  return <div className={`aviso aviso-${tom}`} role={tom === 'erro' ? 'alert' : 'status'}><span className="aviso-corpo">{texto}</span></div>;
}

/** Sobreposicao e aviso (nunca bloqueio): a pessoa le e decide. */
export function AvisoSobreposicao({ lista, nomes }) {
  const linhas = linhasSobreposicao(lista, nomes);
  if (!linhas.length) return null;
  return (
    <div className="aviso aviso-alerta" role="status">
      <span className="aviso-corpo">
        Agenda cheia nesse horário (só aviso, não bloqueia):
        <ul className="ed-conflito-lista">{linhas.map((l) => <li key={l}>{l}</li>)}</ul>
      </span>
    </div>
  );
}

/**
 * Uma escrita de OS: `escrever(fazer, { aviso, acao })` devolve
 *   { ok: true, r }                         — gravou (a tela troca a OS pela devolvida);
 *   { ok: false, conflito: true, atual, texto } — 409 de versao/transicao: a OS
 *                                            nova ja esta na tela, a folha FICA
 *                                            aberta com o texto da pessoa;
 *   { ok: false, texto, erro }              — outro erro (`erro` = o do `api`, com
 *                                            status e corpo: 409 checklist_incompleto).
 * 409 `versao` com a OS ja no status que a acao pedia (toque anterior gravou e
 * a resposta se perdeu) conta como gravado: { ok: true, r: { os: atual } }.
 * `onMudou(os)` poe a versao nova na tela; `reler()` traz a linha do tempo.
 */
export function useEscreverOs({ onMudou, reler }) {
  const [ocupado, setOcupado] = useState(false);
  const escrever = useCallback(async (fazer, { aviso, acao } = {}) => {
    setOcupado(true);
    try {
      const r = await fazer();
      if (r?.os) onMudou?.(r.os);
      if (aviso) avisar(aviso);
      reler?.();
      return { ok: true, r };
    } catch (e) {
      if (pedeRelerOs(e)) {
        const atual = e?.corpo?.atual || null;
        if (atual) onMudou?.(atual);
        if (e?.corpo?.codigo === 'versao' && conflitoJaFeito(atual, acao)) {
          if (aviso) avisar(aviso);
          reler?.();
          return { ok: true, r: { os: atual } };
        }
        reler?.();
        return { ok: false, conflito: true, atual, texto: e?.corpo?.codigo === 'versao' ? textoConflitoOs(atual, acao) : textoErroOs(e) };
      }
      return { ok: false, texto: textoErroOs(e), erro: e };
    } finally {
      setOcupado(false);
    }
  }, [onMudou, reler]);
  return { escrever, ocupado };
}

/** Estado da folha: versao de quando abriu, erro/conflito dentro dela. */
export function useFolha(os) {
  const [folha, setFolha] = useState(null);
  const [versao, setVersao] = useState(null);
  const [msg, setMsg] = useState(null); // { tom, texto }
  const abrir = (f) => { setMsg(null); setVersao(os.versao); setFolha(f); };
  const fechar = () => setFolha(null);
  /** Resultado do `escrever`: fecha no ok; no conflito fica com a versao nova. */
  const depois = (r) => {
    if (r.ok) { setFolha(null); return; }
    if (r.conflito && r.atual && Number.isInteger(r.atual.versao)) setVersao(r.atual.versao);
    setMsg({ tom: r.conflito ? 'alerta' : 'erro', texto: r.texto });
  };
  return { folha, versao, msg, abrir, fechar, depois };
}

