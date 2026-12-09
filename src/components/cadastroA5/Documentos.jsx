// src/components/cadastroA5/Documentos.jsx — bloco "Documentos" da aba Dados (fatia A5).
//
// GET  /api/cadastro/clientes/:id/documentos              lista (clientes.ver)
// POST /api/cadastro/clientes/:id/documentos              envio em base64, ate 5 MB (cliente.editar)
// POST /api/cadastro/clientes/:id/documentos/:doc/baixar  URL assinada de 5 min (cliente.editar, auditado)
// POST /api/cadastro/clientes/:id/documentos/:doc/remover apaga o arquivo; o registro fica (cliente.editar)
//
// O tipo do arquivo e conferido aqui pelos primeiros bytes (o mesmo teste do
// backend) so para o erro aparecer antes de subir 5 MB; o servidor confere de novo.
// 503/404/403 na leitura: o bloco some (como os outros blocos do cadastro proprio).
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { FiDownload, FiTrash2, FiUpload } from 'react-icons/fi';
import { api } from '../../api/client';
import { cadastroIndisponivel } from '../../utils/cadastro';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import {
  TIPOS_DOCUMENTO, ACEITA_DOCUMENTO, rotuloTipoDocumento, conferirArquivo, formatoDosBytes, base64DosBytes,
  corpoDocumento, metaDocumento, textoTamanho, erroMotivo, textoErroA5, novaChaveA5, PERM_EDITAR,
} from '../../utils/cadastroA5';
import { avisar } from '../../utils/toast';
import { Campo } from '../novoCliente/Campos';

const TIMEOUT_ENVIO_MS = 60000;

/** Le o arquivo inteiro com progresso (0-100). */
export function lerArquivo(arquivo, aoProgresso = () => {}) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onprogress = (e) => { if (e.lengthComputable) aoProgresso(Math.round((e.loaded / e.total) * 100)); };
    leitor.onerror = () => reject(new Error('Não consegui ler o arquivo do aparelho.'));
    leitor.onload = () => { aoProgresso(100); resolve(new Uint8Array(leitor.result)); };
    leitor.readAsArrayBuffer(arquivo);
  });
}

function useDocumentos(clienteId) {
  const [lido, setLido] = useState({ estado: 'carregando', itens: [], disponivel: true, erro: '' });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    let vivo = true;
    api.get(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/documentos?limite=50`)
      .then((r) => {
        if (vivo) setLido({ estado: 'ok', itens: Array.isArray(r?.itens) ? r.itens : [], disponivel: r?.armazenamento_disponivel !== false, erro: '' });
      })
      .catch((e) => {
        if (!vivo) return;
        if (cadastroIndisponivel(e)) setLido({ estado: 'sumiu', itens: [], disponivel: false, erro: '' });
        else setLido((a) => ({ ...a, estado: a.itens.length ? 'ok' : 'erro', erro: e?.message || 'Erro na requisição' }));
      });
    return () => { vivo = false; };
  }, [clienteId, rodada]);
  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  return { ...lido, recarregar };
}

function FormEnviar({ clienteId, contratoId, onEnviado }) {
  const [tipo, setTipo] = useState('rg');
  const [descricao, setDescricao] = useState('');
  const [doContrato, setDoContrato] = useState(false);
  const [arquivo, setArquivo] = useState(null);
  const [fase, setFase] = useState(null); // null | { etapa: 'lendo'|'enviando', pct }
  const [erro, setErro] = useState('');
  const chave = useRef(null);
  const entrada = useRef(null);
  const idArquivo = useId();

  const escolher = (e) => {
    const f = e.target.files?.[0] || null;
    chave.current = null; // arquivo novo = pedido novo
    setErro(f ? (conferirArquivo(f) || '') : '');
    setArquivo(f);
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (fase) return;
    const problema = conferirArquivo(arquivo);
    if (problema) { setErro(problema); return; }
    setErro('');
    setFase({ etapa: 'lendo', pct: 0 });
    try {
      const bytes = await lerArquivo(arquivo, (pct) => setFase({ etapa: 'lendo', pct }));
      if (!formatoDosBytes(bytes)) {
        setFase(null);
        setErro('Este arquivo não é PDF, JPG nem PNG de verdade (o conteúdo não bate com o nome). Exporte de novo e tente.');
        return;
      }
      setFase({ etapa: 'enviando', pct: 100 });
      if (!chave.current) chave.current = novaChaveA5('doc');
      const corpo = corpoDocumento({
        tipo, descricao, contratoId: doContrato ? contratoId : null, nomeArquivo: arquivo.name, mime: arquivo.type, base64: base64DosBytes(bytes),
      });
      const r = await api.post(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/documentos`, { ...corpo, chave: chave.current }, TIMEOUT_ENVIO_MS);
      chave.current = null;
      setArquivo(null);
      setDescricao('');
      setDoContrato(false);
      if (entrada.current) entrada.current.value = '';
      setFase(null);
      avisar(r?.repetido ? 'Este documento já estava gravado.' : `${rotuloTipoDocumento(tipo)}: documento gravado.`, 'ok');
      onEnviado();
    } catch (err) {
      setFase(null);
      if (ehRecusaDePermissao(err)) return;
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') {
        chave.current = null;
        onEnviado();
        setErro('Este envio já tinha chegado ao servidor com outro arquivo (a resposta se perdeu). Recarreguei a lista: confira antes de enviar de novo.');
        return;
      }
      setErro(textoErroA5(err));
    }
  };

  const ocupado = Boolean(fase);
  return (
    <form className="ed-form a5-enviar" onSubmit={enviar} noValidate aria-label="Enviar documento" data-edicao-aberta={arquivo ? 'true' : undefined}>
      <fieldset className="ed-campos" disabled={ocupado}>
        <div className="wiz-grade">
          <Campo campo="a5-doc.tipo" rotulo="Tipo">
            <select className="entrada" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_DOCUMENTO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </Campo>
          <Campo campo="a5-doc.descricao" rotulo="Descrição" opcional valor={descricao} onMudar={setDescricao} maxLength={200} placeholder="ex.: frente e verso" />
        </div>
        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor={idArquivo}>Arquivo</label>
          <input
            ref={entrada} id={idArquivo} type="file" className="entrada a5-arquivo" accept={ACEITA_DOCUMENTO} onChange={escolher}
            aria-describedby={`${idArquivo}-dica`} aria-invalid={erro ? true : undefined}
          />
          <div className="wiz-dica" id={`${idArquivo}-dica`}>
            {arquivo ? `${arquivo.name} · ${textoTamanho(arquivo.size)}` : 'PDF, JPG ou PNG, até 5 MB. No celular dá para tirar a foto na hora.'}
          </div>
        </div>
        {contratoId && (
          <label className="marcavel wiz-marcavel">
            <input type="checkbox" checked={doContrato} onChange={(e) => setDoContrato(e.target.checked)} />
            <span>Só sobre o contrato {contratoId}</span>
          </label>
        )}
      </fieldset>
      {fase && (
        <div className="a5-progresso" role="status">
          <span className="a5-progresso-texto">{fase.etapa === 'lendo' ? `Lendo o arquivo… ${fase.pct}%` : 'Enviando ao servidor…'}</span>
          <div className="rj-barra" role="progressbar" aria-label="Envio do documento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fase.pct}>
            <div className="rj-barra-preenche" style={{ width: `${fase.pct}%` }} />
          </div>
        </div>
      )}
      {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="ed-pe">
        <button type="submit" className="btn btn-primario ed-btn" disabled={ocupado || !arquivo}>
          <FiUpload aria-hidden="true" /> {ocupado ? 'Enviando…' : 'Enviar documento'}
        </button>
      </div>
    </form>
  );
}

/** Remover com motivo, na propria linha (dois toques, sem modal). Vermelho: apaga o arquivo. */
function RemoverDocumento({ clienteId, doc, onFeito, onVoltar }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(novaChaveA5('docrm'));

  const id = useId();
  const remover = async () => {
    const m = erroMotivo(motivo, 200);
    if (m) { setErro(m); return; }
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/documentos/${encodeURIComponent(doc.id)}/remover`, { motivo: motivo.trim(), chave: chave.current }, 30000);
      avisar(r?.arquivo === 'apagar_pendente' ? 'Documento removido; o arquivo será apagado do armazenamento depois.' : 'Documento removido.', 'ok');
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) { onVoltar(); return; }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') chave.current = novaChaveA5('docrm');
      setErro(textoErroA5(err));
    }
  };
  return (
    <div className="cad-concluir" data-edicao-aberta={motivo.trim() ? 'true' : undefined}>
      <Campo campo={`a5-docrm-${id}`} rotulo="Motivo da remoção" valor={motivo} onMudar={setMotivo} maxLength={200} />
      {erro && <div className="aviso aviso-erro mb-2" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="cad-confirma" role="group" aria-label="Confirmar remoção">
        <span className="cad-confirma-frase">O arquivo é apagado do armazenamento; fica só o registro de que existiu.</span>
        <button type="button" className="btn btn-fantasma cad-btn" onClick={onVoltar} disabled={enviando}>Voltar</button>
        <button type="button" className="acao-btn acao-btn--definitivo" onClick={remover} disabled={enviando}>
          {enviando ? 'Removendo…' : 'Remover documento'}
        </button>
      </div>
    </div>
  );
}

function ItemDocumento({ clienteId, doc, podeMexer, podeRemover, onMudou }) {
  const [removendo, setRemovendo] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [link, setLink] = useState(null); // aba bloqueada pelo navegador: o link fica na linha
  const [erro, setErro] = useState('');

  const baixar = async () => {
    setErro('');
    setLink(null);
    // A aba abre no toque (senao o navegador bloqueia a janela aberta depois do await).
    const aba = window.open('', '_blank');
    setBaixando(true);
    try {
      const r = await api.post(`/api/cadastro/clientes/${encodeURIComponent(clienteId)}/documentos/${encodeURIComponent(doc.id)}/baixar`, {}, 30000);
      if (!r?.url) throw Object.assign(new Error('O servidor não mandou o link.'), { status: 500 });
      if (aba) { aba.opener = null; aba.location.href = r.url; } else setLink(r.url);
    } catch (err) {
      aba?.close?.();
      if (!ehRecusaDePermissao(err)) setErro(textoErroA5(err));
    }
    setBaixando(false);
  };

  return (
    <li className="a5-item">
      <div className="a5-item-cab">
        <div className="a5-item-texto">
          <span className="a5-item-titulo">{rotuloTipoDocumento(doc.tipo)}</span>
          {doc.descricao && <span className="a5-item-desc">{doc.descricao}</span>}
          <span className="a5-item-meta">
            {metaDocumento(doc)}
            {doc.contrato_id && <span className="ed-etiqueta a5-etiqueta">contrato {doc.contrato_id}</span>}
          </span>
        </div>
        {!removendo && (podeMexer || podeRemover) && (
          <div className="a5-item-acoes">
            {podeMexer && (
              <button type="button" className="btn btn-fantasma cad-btn" onClick={baixar} disabled={baixando} aria-label={`Baixar ${rotuloTipoDocumento(doc.tipo)}`}>
                <FiDownload aria-hidden="true" /> {baixando ? 'Abrindo…' : 'Baixar'}
              </button>
            )}
            {podeRemover && (
              <button type="button" className="btn btn-fantasma cad-btn a5-tirar" onClick={() => setRemovendo(true)} aria-label={`Remover ${rotuloTipoDocumento(doc.tipo)}`}>
                <FiTrash2 aria-hidden="true" /> Remover
              </button>
            )}
          </div>
        )}
      </div>
      {link && (
        <p className="cli-nota">
          O navegador bloqueou a aba nova. <a className="cad-link" href={link} target="_blank" rel="noopener noreferrer">Abrir o arquivo</a> (o link vale 5 minutos).
        </p>
      )}
      {erro && <div className="aviso aviso-erro mt-1" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      {removendo && <RemoverDocumento clienteId={clienteId} doc={doc} onVoltar={() => setRemovendo(false)} onFeito={() => { setRemovendo(false); onMudou(); }} />}
    </li>
  );
}

/**
 * `editavel` = o registro e nosso (cliente.registro_editavel); `removido` = cliente
 * removido do cadastro (so leitura). `pode` = usePode da ficha.
 */
export function BlocoDocumentos({ clienteId, contratoId = null, editavel = true, removido = false, pode }) {
  const docs = useDocumentos(clienteId);
  // Antes da primeira resposta nada aparece: backend antigo (404) faria o bloco piscar e sumir.
  if (docs.estado === 'sumiu' || docs.estado === 'carregando') return null;
  const podeEditar = pode(PERM_EDITAR);
  const podeEnviar = podeEditar && editavel && !removido && docs.disponivel;
  return (
    <section className="ed-bloco" aria-labelledby="a5-docs-titulo">
      <div className="ed-bloco-cab">
        <h4 className="ed-bloco-titulo" id="a5-docs-titulo">Documentos</h4>
      </div>
      {!docs.disponivel && docs.estado === 'ok' && (
        <div className="aviso aviso-info"><span className="aviso-corpo">O armazenamento de arquivos ainda não está ligado no servidor: dá para ver a lista, mas não enviar nem baixar.</span></div>
      )}
      {podeEditar && !editavel && <p className="cli-nota">Cadastro de POP que ainda trabalha no SGP: documento novo vai pelo SGP.</p>}
      {!podeEditar && <p className="cli-nota">Abrir e enviar documento pede “editar cliente”: aqui aparece só a lista.</p>}
      {podeEnviar && <FormEnviar clienteId={clienteId} contratoId={contratoId} onEnviado={docs.recarregar} />}
      {docs.erro && (
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui ler os documentos.<span className="aviso-detalhe">{docs.erro}</span></span>
          <button type="button" className="btn btn-fantasma cad-btn" onClick={docs.recarregar}>Tentar de novo</button>
        </div>
      )}
      {docs.estado === 'ok' && !docs.itens.length && <p className="cli-indisponivel">Nenhum documento ainda.</p>}
      {docs.itens.length > 0 && (
        <ul className="a5-lista" aria-label="Documentos do cliente">
          {docs.itens.map((d) => (
            <ItemDocumento
              key={d.id} clienteId={clienteId} doc={d}
              podeMexer={podeEditar && docs.disponivel}
              podeRemover={podeEditar && editavel && !removido}
              onMudou={docs.recarregar}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
