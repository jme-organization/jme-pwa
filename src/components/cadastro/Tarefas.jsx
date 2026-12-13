// src/components/cadastro/Tarefas.jsx — pecas comuns das filas "Aplicar no SGP" e
// "Recolhimentos": leitura com filtro de estado e aviso de lista cortada, e a
// conclusao na propria linha (nota opcional + confirmar, sem modal).
import React, { useId, useState } from 'react';
import { api } from '../../api/client';
import { useLeitura } from '../../hooks/useLeitura';
import { listaTruncada, textoErroCadastro } from '../../utils/cadastro';
import { ehRecusaDePermissao } from '../../utils/acoesRede';

export const LIMITE_TAREFAS = 200; // teto do backend nas duas filas

/** GET da fila: { itens, erro, cortada, carregar }. `itens` null = carregando. */
export function useFila(base, estado) {
  const url = `${base}?estado=${encodeURIComponent(estado)}&limite=${LIMITE_TAREFAS}`;
  const { data, error, loading, refetch } = useLeitura(url, 30000);
  const itens = loading ? null : (Array.isArray(data?.itens) ? data.itens : []);
  return { itens, erro: error || '', cortada: Boolean(itens) && listaTruncada(data, itens, LIMITE_TAREFAS), carregar: refetch };
}

export function FiltroEstado({ rotulo, opcoes, valor, onEscolher }) {
  return (
    <div className="cli-chips" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" className="cli-chip" aria-pressed={valor === o.valor} onClick={() => onEscolher(o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

export function AvisoCortada({ cortada }) {
  if (!cortada) return null;
  return (
    <div className="aviso aviso-alerta mb-3">
      <span className="aviso-corpo">Mostrando os {LIMITE_TAREFAS} primeiros. Conclua estes e recarregue para ver o resto.</span>
    </div>
  );
}

/**
 * Concluir na linha. `opcoes`: [{ id, rotulo, corpo, classe }] (ex.: Feito / Ignorar).
 * Dois toques: escolhe a opcao, escreve a nota se quiser, confirma.
 * `marcavel` (fatia A5): { campo, rotulo, dica } — caixa que, marcada, manda `campo: true`
 * (ex.: "equipamento devolvido" no recolhimento). Nasce DESMARCADA: e confirmacao de quem fez.
 * `aviso` (fatia E4): alerta opcional mostrado na confirmacao (ex.: recolhimento ja tem OS aberta).
 */
export function Concluir({ url, opcoes, onFeito, textoFeito, marcavel = null, aviso = null }) {
  const [escolha, setEscolha] = useState(null);
  const [nota, setNota] = useState('');
  const [marcado, setMarcado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const idNota = useId();

  const confirmar = async () => {
    setEnviando(true);
    setErro('');
    try {
      const corpo = { ...escolha.corpo };
      if (nota.trim()) corpo.nota = nota.trim().slice(0, 300);
      if (marcavel && marcado) corpo[marcavel.campo] = true;
      await api.post(url, corpo, 30000);
      onFeito(textoFeito(escolha, { marcado: Boolean(marcavel && marcado) }));
    } catch (e) {
      setEnviando(false);
      if (ehRecusaDePermissao(e)) { setEscolha(null); return; }
      // Ja concluido por outra pessoa: a lista recarrega e o item sai.
      if (e?.status === 409) { onFeito(null, textoErroCadastro(e)); return; }
      setErro(textoErroCadastro(e));
    }
  };

  if (!escolha) {
    return (
      <div className="cad-acoes">
        {opcoes.map((o) => (
          <button key={o.id} type="button" className={`btn ${o.classe || 'btn-fantasma'} cad-btn`} onClick={() => setEscolha(o)}>{o.rotulo}</button>
        ))}
      </div>
    );
  }
  return (
    <div className="cad-concluir">
      {aviso && <div className="aviso aviso-alerta mb-2" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      <div className="campo">
        <label className="rotulo" htmlFor={idNota}>Nota (opcional)</label>
        <input id={idNota} className="entrada" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} />
      </div>
      {marcavel && (
        <label className="marcavel wiz-marcavel cad-marcavel">
          <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
          <span>{marcavel.rotulo}{marcavel.dica && <span className="ed-aviso-dica"> · {marcavel.dica}</span>}</span>
        </label>
      )}
      {erro && <div className="aviso aviso-erro mb-2" role="alert">{erro}</div>}
      <div className="cad-confirma" role="group" aria-label="Confirmar">
        <span className="cad-confirma-frase">{escolha.rotulo}: confirma?</span>
        <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setEscolha(null)} disabled={enviando}>Voltar</button>
        <button type="button" className="btn btn-primario cad-btn" onClick={confirmar} disabled={enviando}>
          {enviando ? 'Enviando…' : 'Confirmar'}
        </button>
      </div>
    </div>
  );
}
