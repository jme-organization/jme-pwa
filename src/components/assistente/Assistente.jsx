// src/components/assistente/Assistente.jsx — F-37: assistente de IA no painel.
//
// Lancador na topbar (icone + "Assistente") que abre uma gaveta lateral de chat.
// Com IA_ACOES_ENABLED no servidor a resposta pode trazer `acao_pendente`: vira um
// cartao com Confirmar/Cancelar (CartaoAcao). Sem o campo, o chat so consulta.
// So aparece para quem tem `ia.usar` (dono e administrador) — quem barra e o backend.
// Desligado no servidor (GET /api/ia/estado -> ligada:false): a gaveta explica e o
// campo fica travado. A conversa (mensagens, "pensando", erro) mora no lancador,
// que fica na topbar o tempo todo: fechar a gaveta ou trocar de tela nao apaga, e
// uma resposta que chega com a gaveta fechada aparece ao reabrir. Recarregar a
// pagina apaga. O servidor lembra as ultimas 12 mensagens por 15 min.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiMessageSquare, FiSend, FiX } from 'react-icons/fi';
import { api } from '../../api/client';
import { usePode } from '../../contexts/AuthContext';
import { erroDaAcao, TIMEOUT_ACAO_MS } from '../../utils/acaoIa';
import { CartaoAcao } from './CartaoAcao';

// A IA pode encadear ate 6 consultas (SGP ao vivo, OLT): leva mais que os 10 s padrao.
const TIMEOUT_CHAT_MS = 90000;
const MAX_CHARS = 2000;

export const SUGESTOES = [
  'Como está o cliente Fulano?',
  'Quem está fora agora?',
  'A ONU do login X está com sinal bom?',
];

// Nome da ferramenta (backend) -> o que o dono le. Desconhecida aparece crua.
const FONTES = {
  consultarCliente: 'cadastro e pagamento',
  statusConexao: 'conexão (RADIUS)',
  statusOnu: 'ONU',
  diagnosticoQueda: 'diagnóstico da OLT',
  resumoCliente: 'resumo do cliente',
};
export const fontesLegiveis = (nomes) => [...new Set((nomes || []).map((n) => FONTES[n] || n))];

const MSG_DESLIGADO = 'Assistente desligado — falta configurar no servidor.';

/** Erro do chat -> { texto, desligou }. */
export function erroDoChat(e) {
  const codigo = e?.corpo?.codigo;
  if (codigo === 'ia_desligada') return { texto: e.corpo.erro || MSG_DESLIGADO, desligou: true };
  if (codigo === 'ia_teto_usuario' || codigo === 'ia_indisponivel' || codigo === 'requisicao_invalida') {
    return { texto: e.corpo.erro, desligou: false };
  }
  if (e?.status === 403) return { texto: 'Seu acesso não inclui o assistente.', desligou: false };
  return { texto: e?.message || 'Não consegui falar com o assistente. Tente de novo.', desligou: false };
}

/** Conversa do assistente. Vive no lancador (Assistente), nao na gaveta. */
export function useConversa() {
  const [mensagens, setMensagens] = useState([]);
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState(null);               // { texto, pergunta }
  const [desligado, setDesligado] = useState(null);     // mensagem quando o chat respondeu ia_desligada
  const ocupado = useRef(false);
  const emVoo = useRef(new Set());                      // ids de acao com chamada em andamento

  const mudarAcao = useCallback((id, patch) => {
    setMensagens((l) => l.map((m) => (m.acao?.id === id ? { ...m, acao: { ...m.acao, ...patch } } : m)));
  }, []);

  const decidir = useCallback(async (id, verbo) => {
    if (emVoo.current.has(id)) return;                  // uma chamada so por vez
    emVoo.current.add(id);
    mudarAcao(id, { estado: verbo === 'confirmar' ? 'confirmando' : 'cancelando', aviso: null });
    try {
      const r = await api.post(`/api/ia/acoes/${encodeURIComponent(id)}/${verbo}`, {}, TIMEOUT_ACAO_MS);
      if (verbo === 'confirmar') {
        mudarAcao(id, { estado: 'executada' });
        setMensagens((l) => [...l, { autor: 'ia', texto: r?.mensagem || 'Ação executada.', ferramentas: [] }]);
      } else {
        mudarAcao(id, { estado: 'cancelada' });
      }
    } catch (e) {
      const { texto, final } = erroDaAcao(e);
      mudarAcao(id, { estado: final ? 'encerrada' : 'aberta', aviso: texto });
    } finally {
      emVoo.current.delete(id);
    }
  }, [mudarAcao]);

  const confirmar = useCallback((id) => decidir(id, 'confirmar'), [decidir]);
  const cancelar = useCallback((id) => decidir(id, 'cancelar'), [decidir]);

  const enviar = useCallback(async (pergunta, { repetir = false } = {}) => {
    const t = String(pergunta || '').trim();
    if (!t || ocupado.current) return false;
    ocupado.current = true;
    setErro(null);
    // Mensagem nova cancela a acao aberta (o servidor cancela a pendente).
    const cancelaAberta = (m) => (m.acao?.estado === 'aberta' ? { ...m, acao: { ...m.acao, estado: 'cancelada', aviso: null } } : m);
    setMensagens((l) => {
      const base = l.map(cancelaAberta);
      return repetir ? base : [...base, { autor: 'eu', texto: t }];
    });
    setPensando(true);
    try {
      const r = await api.post('/api/ia/chat', { texto: t }, TIMEOUT_CHAT_MS);
      const p = r?.acao_pendente;
      const acao = p && p.id && p.resumo
        ? { id: String(p.id), resumo: String(p.resumo), expira_em: p.expira_em, estado: 'aberta', aviso: null }
        : null;
      setMensagens((l) => [...l, { autor: 'ia', texto: r?.resposta || 'Sem resposta.', ferramentas: r?.ferramentas || [], ...(acao && { acao }) }]);
    } catch (e) {
      const { texto: msg, desligou } = erroDoChat(e);
      if (desligou) setDesligado(msg);
      else setErro({ texto: msg, pergunta: t });
    } finally {
      ocupado.current = false;
      setPensando(false);
    }
    return true;
  }, []);

  return { mensagens, pensando, erro, desligado, enviar, confirmar, cancelar };
}

function Mensagem({ m, onConfirmar, onCancelar }) {
  if (m.autor === 'eu') {
    return <div className="ia-msg ia-msg--eu">{m.texto}</div>;
  }
  const fontes = fontesLegiveis(m.ferramentas);
  return (
    <div className="ia-msg ia-msg--ia">
      {m.texto}
      {fontes.length > 0 && <div className="ia-msg-fonte">Consultou: {fontes.join(', ')}</div>}
      {m.acao && (
        <CartaoAcao acao={m.acao} onConfirmar={() => onConfirmar(m.acao.id)} onCancelar={() => onCancelar(m.acao.id)} />
      )}
    </div>
  );
}

export function GavetaAssistente({ onFechar, conversa }) {
  const [estadoServidor, setEstado] = useState(null);  // { ligada, mensagem } | null = carregando
  const [texto, setTexto] = useState('');
  const { mensagens, pensando, erro, desligado } = conversa;
  // O chat ter respondido ia_desligada vale mais que o estado lido ao abrir.
  const estado = desligado ? { ligada: false, mensagem: desligado } : estadoServidor;
  const campoRef = useRef(null);
  const fimRef = useRef(null);

  useEffect(() => {
    let vivo = true;
    api.get('/api/ia/estado')
      .then((r) => { if (vivo) setEstado({ ligada: Boolean(r?.ligada), mensagem: r?.mensagem || null }); })
      .catch((e) => { if (vivo) setEstado({ ligada: false, mensagem: erroDoChat(e).texto }); });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onFechar]);

  const ligada = estado?.ligada === true;
  useEffect(() => {
    if (ligada) campoRef.current?.focus();
  }, [ligada]);

  useEffect(() => {
    fimRef.current?.scrollIntoView?.({ block: 'end' });
  }, [mensagens, pensando, erro]);

  const enviar = (pergunta, opcoes = {}) => {
    if (!ligada || pensando || !String(pergunta || '').trim()) return;
    if (!opcoes.repetir) setTexto('');
    conversa.enviar(pergunta, opcoes);
  };

  const aoTeclar = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enviar(texto);
    }
  };

  return createPortal(
    <div className="ia-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <aside className="ia-gaveta" role="dialog" aria-modal="true" aria-labelledby="ia-titulo">
        <header className="ia-cab">
          <div className="ia-cab-titulo">
            <h2 id="ia-titulo" className="ia-titulo">Assistente</h2>
            <p className="ia-sub">Consulta e prepara ações — nada muda sem você confirmar.</p>
          </div>
          <button type="button" className="cli-ficha-fechar" onClick={onFechar} aria-label="Fechar assistente">
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className="ia-corpo" role="log" aria-live="polite" aria-busy={pensando}>
          {estado === null && <p className="ia-nota">Conferindo o assistente…</p>}

          {estado && !ligada && (
            <div className="aviso aviso-alerta" role="status">{estado.mensagem || MSG_DESLIGADO}</div>
          )}

          {ligada && mensagens.length === 0 && (
            <div className="ia-boas-vindas">
              <p className="ia-nota">Pergunte sobre cliente, conexão ou ONU. A resposta vem do SGP, da OLT e do RADIUS, na hora.</p>
              <div className="ia-sugestoes">
                {SUGESTOES.map((s) => (
                  <button key={s} type="button" className="ia-sugestao" onClick={() => enviar(s)} disabled={pensando}>{s}</button>
                ))}
              </div>
            </div>
          )}

          {mensagens.map((m, i) => <Mensagem key={i} m={m} onConfirmar={conversa.confirmar} onCancelar={conversa.cancelar} />)}

          {pensando && (
            <div className="ia-pensando" role="status">
              <span className="spinner-botao ia-pensando-giro" aria-hidden="true" />
              Pensando…
            </div>
          )}

          {erro && (
            <div className="aviso aviso-erro ia-erro" role="alert">
              <span>{erro.texto}</span>
              <button type="button" className="btn btn-pequeno" onClick={() => enviar(erro.pergunta, { repetir: true })}>Tentar de novo</button>
            </div>
          )}
          <div ref={fimRef} />
        </div>

        <form className="ia-rodape" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
          <textarea
            id="ia-campo"
            aria-label="Pergunta para o assistente"
            ref={campoRef}
            className="entrada ia-campo"
            rows={2}
            maxLength={MAX_CHARS}
            placeholder={ligada ? 'Ex.: o João Pereira está conectado?' : 'Assistente desligado'}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={aoTeclar}
            disabled={!ligada}
          />
          <button type="submit" className="btn btn-primario ia-enviar" disabled={!ligada || pensando || !texto.trim()}>
            <FiSend aria-hidden="true" />
            <span>Enviar</span>
          </button>
        </form>
      </aside>
    </div>,
    document.body,
  );
}

/** Lancador da topbar + gaveta. Nada aparece sem `ia.usar`. */
export function Assistente() {
  const pode = usePode();
  const [aberto, setAberto] = useState(false);
  const conversa = useConversa();
  const fechar = useCallback(() => setAberto(false), []);
  if (!pode('ia.usar')) return null;
  return (
    <>
      <button
        type="button"
        className="pilula ia-gatilho"
        onClick={() => setAberto(true)}
        aria-label="Abrir o assistente"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        title="Assistente (só consulta)"
      >
        <FiMessageSquare aria-hidden="true" />
        <span className="pilula-txt">Assistente</span>
      </button>
      {aberto && <GavetaAssistente onFechar={fechar} conversa={conversa} />}
    </>
  );
}
