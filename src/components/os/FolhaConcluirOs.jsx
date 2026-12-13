// src/components/os/FolhaConcluirOs.jsx — a folha de concluir a OS (E2 + E3).
//
// Checklist do motivo, fotos pela camera, "Serviço prestado" e "Recebido por".
// Tudo que a pessoa escreve fica no aparelho (localStorage por OS) ate gravar:
// sinal ruim, 409 de versao ou 409 `checklist_incompleto` nunca perdem nada.
// No `checklist_incompleto` a folha FICA aberta, lista o que falta e marca os
// campos. As respostas vao no proprio POST /concluir (`checklist`). Foto ainda
// na fila nao bloqueia: o aviso diz quantas faltam chegar. A justificativa de
// "sem foto" so aparece quando o servidor diz que o armazenamento esta fora
// (503 no envio da foto, ou o 409 com `armazenamento_disponivel: false`).
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Folha } from '../cadastro/Folha';
import { Spinner } from '../Spinner';
import { CamposChecklist } from './ChecklistOs';
import { CamposComodatoConcluir, CampoDevolucaoRecolhimento } from './ComodatoConcluirOs';
import { BotaoFoto, FilaFotos } from './FotosOs';
import { ErroFolha, baseOs } from './comum';
import { useFilaFotos } from '../../hooks/useFotosOs';
import { contadoresFotoDaResposta, pendentesPorItem } from '../../utils/fotosOs';
import { gravarRascunho, lerRascunho, textoErroOs } from '../../utils/os';
import {
  JUSTIFICATIVA_MAX, JUSTIFICATIVA_MIN, corpoConcluir, errosConcluir, faltandoLocal, gravarRascunhoChecklist, lerRascunhoChecklist,
  motivoAceitaComodato, respostasParaEnviar, textoFaltando, textoIgnorados,
} from '../../utils/osChecklist';

const TEXTO_OS_MAX = 2000;

/** O checklist da OS: o da gaveta (ja lido) ou um GET /os/:id quando a folha abre (Minhas OS). */
function useChecklist(osId, inicial) {
  const [lido, setLido] = useState({ dados: null, erro: null, carregando: !inicial });
  const [rodada, setRodada] = useState(0);
  const buscar = !inicial;
  useEffect(() => {
    if (!buscar) return undefined;
    let vivo = true;
    api.get(baseOs(osId))
      .then((r) => { if (vivo) setLido({ dados: r?.checklist || { itens: [], faltando: [] }, erro: null, carregando: false }); })
      .catch((e) => { if (vivo) setLido({ dados: null, erro: e, carregando: false }); });
    return () => { vivo = false; };
  }, [osId, buscar, rodada]);
  if (inicial) return { dados: inicial, erro: null, carregando: false, tentar: () => {} };
  return { ...lido, tentar: () => { setLido((a) => ({ ...a, erro: null, carregando: true })); setRodada((n) => n + 1); } };
}

/**
 * `onConfirmar(corpo)` devolve o resultado do `escrever` ({ ok, erro? }).
 * `checklist` = o do GET da OS, se a tela ja tem. `onMudou(os)` = foto gravada
 * mudou `fotos_por_item`.
 */
export function FolhaConcluirOs({ os, checklist: inicial, ocupado, gps, msg, valeAinda, fixa, onConfirmar, onFechar, onMudou }) {
  const ck = useChecklist(os.id, inicial);
  const itens = ck.dados?.itens || [];
  const [servico, setServico] = useState(() => lerRascunho(os.id, 'concluir'));
  const [rascunho, setRascunho] = useState(() => lerRascunhoChecklist(os.id));
  const [faltando, setFaltando] = useState([]); // do 409
  const [ignorados, setIgnorados] = useState([]); // do 409
  const [semArmazenamento, setSemArmazenamento] = useState(false); // do 409
  const [tentou, setTentou] = useState(false);
  const [erroFoto, setErroFoto] = useState('');
  const [enviandoFila, setEnviandoFila] = useState(false);
  const [confirmarPerda, setConfirmarPerda] = useState(false);
  const enviada = useCallback((r) => {
    const parcial = contadoresFotoDaResposta(r, os.id);
    if (parcial) onMudou?.(parcial);
  }, [onMudou, os.id]);
  const fila = useFilaFotos(os.id, { onEnviada: enviada });

  const comJustificativa = semArmazenamento || fila.itens.some((x) => x.armazenamento);
  const aceitaComodato = motivoAceitaComodato(os.motivo);
  const temRecolhimentoComodato = Boolean(os.recolhimento_id && Array.isArray(os.comodato_recolher_ids) && os.comodato_recolher_ids.length > 0);
  const mudarRascunho = (mudar) => setRascunho((r) => { const n = { ...r, ...mudar(r) }; gravarRascunhoChecklist(os.id, n); return n; });
  const responder = (id, valor) => mudarRascunho((r) => ({ respostas: { ...r.respostas, [id]: valor } }));
  const mudarServico = (v) => { setServico(v); gravarRascunho(os.id, 'concluir', v); };

  const naFila = pendentesPorItem(fila.itens);
  const pendentes = fila.itens.filter((x) => x.estado !== 'recusada').length;
  const travado = ocupado || enviandoFila;
  const pedindoConfirmacao = confirmarPerda && pendentes > 0;
  const { erros: errosCk } = respostasParaEnviar(itens, rascunho.respostas);
  const erros = errosConcluir(rascunho, { comJustificativa, aceitaComodato });
  // Marca no campo: o que o servidor disse que falta, mais valor que nao e numero.
  const marcados = {};
  if (tentou) for (const [id, frase] of Object.entries(errosCk)) marcados[id] = frase;

  const confirmar = async (forcar = false) => {
    setTentou(true);
    if (Object.keys(errosCk).length || Object.keys(erros).length) return;
    if (!forcar && fila.pendentesAgora() > 0) {
      setEnviandoFila(true);
      try {
        await fila.tentarTodas();
      } finally {
        setEnviandoFila(false);
      }
      if (fila.pendentesAgora() > 0) {
        setConfirmarPerda(true);
        return;
      }
    }
    setConfirmarPerda(false);
    const corpo = corpoConcluir({ servico, rascunho, itens, comJustificativa, aceitaComodato, temRecolhimentoComodato });
    const r = await onConfirmar(corpo);
    if (r && !r.ok) {
      if (r.erro?.corpo?.codigo === 'checklist_incompleto') {
        const lista = Array.isArray(r.erro.corpo.faltando) ? r.erro.corpo.faltando : [];
        setFaltando(lista);
        if (r.erro.corpo.armazenamento_disponivel === false) setSemArmazenamento(true);
      }
      if (r.erro?.status === 409 && Array.isArray(r.erro?.corpo?.ignorados)) {
        setIgnorados(r.erro.corpo.ignorados);
      }
    } else if (r?.ok) {
      setFaltando([]);
      setIgnorados([]);
    }
  };
  const foto = async (arquivo, itemId) => {
    setErroFoto('');
    setConfirmarPerda(false);
    const e = await fila.adicionar(arquivo, itemId);
    if (e) setErroFoto(e);
  };
  const nomeDoItem = (id) => (id ? itens.find((x) => x.id === id)?.nome || id : null);
  // Depois do 409, o que falta some da lista conforme a pessoa preenche (a conferencia final e do servidor).
  const faltaAinda = faltando.filter((f) => {
    const it = itens.find((x) => x.id === f.id);
    return !it || faltandoLocal([{ ...it, obrigatorio: true }], rascunho.respostas, os.fotos_por_item).length > 0;
  });
  for (const f of faltaAinda) marcados[f.id] = marcados[f.id] || 'Falta preencher.';
  const faltaTexto = textoFaltando(faltaAinda);
  const ignoradosTexto = textoIgnorados(ignorados);

  return (
    <Folha titulo={`Concluir ${os.numero || 'OS'}`} ocupado={travado} onFechar={onFechar} id="os-concluir" fixa={fixa}
      frase="Checklist, fotos e o que foi feito. Fica tudo guardado neste aparelho até gravar. A localização é pedida agora, uma vez; se negar, conclui sem ela.">
      <div>
        {ck.carregando && <Spinner />}
        {ck.erro && (
          <div className="aviso aviso-alerta" role="status">
            <span className="aviso-corpo">Não consegui ler o checklist desta OS. {textoErroOs(ck.erro)} Pode concluir assim mesmo: o servidor confere o que falta.</span>
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={ck.tentar}>Tentar de novo</button>
          </div>
        )}
        <CamposChecklist itens={itens} respostas={rascunho.respostas} onResponder={responder} marcados={marcados}
          fotosPorItem={os.fotos_por_item} naFila={naFila} podeFotografar={valeAinda} preparando={fila.preparando} onFoto={foto} idBase={`os-ck-${os.id}`} />

        <FilaFotos fila={fila} nomeDoItem={nomeDoItem} />
        {erroFoto && <ErroFolha texto={erroFoto} />}
        {valeAinda && (
          <div className="ed-pe mb-2">
            <BotaoFoto id={`os-concluir-foto-${os.id}`} rotulo={fila.preparando ? 'Preparando foto…' : 'Foto avulsa'} desabilitado={fila.preparando} onArquivo={(f) => foto(f, null)} />
          </div>
        )}

        <div className="wiz-campo">
          <label className="wiz-rotulo" htmlFor="os-concluir-texto">Serviço prestado</label>
          <textarea id="os-concluir-texto" className="entrada" rows={4} maxLength={TEXTO_OS_MAX} value={servico} onChange={(e) => mudarServico(e.target.value)}
            placeholder="Ex.: conector trocado na CTO, sinal -19 dBm, cliente navegando" />
        </div>
        <div className="wiz-grade">
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor="os-concluir-recebido">Recebido por</label>
            <input id="os-concluir-recebido" className="entrada" maxLength={120} value={rascunho.recebido} autoComplete="off"
              onChange={(e) => { const v = e.target.value; mudarRascunho(() => ({ recebido: v })); }} placeholder="Nome de quem recebeu"
              aria-invalid={tentou && erros.recebido ? true : undefined} aria-describedby={tentou && erros.recebido ? 'os-concluir-recebido-erro' : undefined} />
            {tentou && erros.recebido && <div className="wiz-erro" id="os-concluir-recebido-erro">{erros.recebido}</div>}
          </div>
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor="os-concluir-parentesco">Parentesco (opcional)</label>
            <input id="os-concluir-parentesco" className="entrada" maxLength={40} value={rascunho.parentesco} autoComplete="off"
              onChange={(e) => { const v = e.target.value; mudarRascunho(() => ({ parentesco: v })); }} placeholder="Ex.: titular, mãe, vizinho" />
          </div>
        </div>

        {aceitaComodato && (
          <CamposComodatoConcluir
            osId={os.id} comodato={rascunho.comodato} erros={erros} tentou={tentou}
            onMudar={(comodato) => mudarRascunho(() => ({ comodato }))}
          />
        )}
        <CampoDevolucaoRecolhimento
          os={os} devolvido={rascunho.comodatoDevolvido}
          onMudar={(comodatoDevolvido) => mudarRascunho(() => ({ comodatoDevolvido }))}
        />

        {comJustificativa && (
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor="os-concluir-justificativa">Por que ficou sem foto</label>
            <textarea id="os-concluir-justificativa" className="entrada" rows={2} maxLength={JUSTIFICATIVA_MAX} value={rascunho.justificativa}
              onChange={(e) => { const v = e.target.value; mudarRascunho(() => ({ justificativa: v })); }} placeholder="Ex.: armazenamento fora do ar, tentei 3 vezes"
              aria-describedby="os-concluir-justificativa-dica" aria-invalid={tentou && erros.justificativa ? true : undefined} />
            <div className="wiz-dica" id="os-concluir-justificativa-dica">
              O armazenamento de fotos está fora do ar. Com a justificativa ({JUSTIFICATIVA_MIN}+ letras), a OS conclui sem as fotos obrigatórias e fica marcada para o escritório revisar.
            </div>
            {tentou && erros.justificativa && <div className="wiz-erro">{erros.justificativa}</div>}
          </div>
        )}

        {pendentes > 0 && !pedindoConfirmacao && (
          <div className="aviso aviso-alerta" role="status">
            <span className="aviso-corpo">{pendentes === 1 ? '1 foto ainda não chegou' : `${pendentes} fotos ainda não chegaram`} ao servidor. Foto obrigatória na fila ainda conta como faltando.</span>
          </div>
        )}
        {pedindoConfirmacao && (
          <div className="aviso aviso-alerta" role="alert">
            <span className="aviso-corpo">
              {pendentes === 1
                ? '1 foto não chegou e será perdida — concluir mesmo assim?'
                : `${pendentes} fotos não chegaram e serão perdidas — concluir mesmo assim?`}
            </span>
          </div>
        )}
        {faltaTexto && (
          <div className="aviso aviso-alerta" role="alert">
            <span className="aviso-corpo">{faltaTexto}</span>
          </div>
        )}
        {ignoradosTexto && (
          <div className="aviso aviso-alerta" role="status">
            <span className="aviso-corpo">{ignoradosTexto}</span>
          </div>
        )}
      </div>
      <ErroFolha texto={msg?.texto} tom={msg?.tom} />
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={travado}>Voltar</button>
        {pedindoConfirmacao ? (
          <button type="button" className="acao-btn acao-btn--definitivo" disabled={travado || !valeAinda} onClick={() => confirmar(true)}>
            {gps ? 'Pegando localização…' : ocupado ? 'Gravando…' : 'Concluir mesmo assim'}
          </button>
        ) : (
          <button type="button" className="btn btn-primario ed-btn" disabled={travado || !valeAinda} onClick={() => confirmar(false)}>
            {enviandoFila ? 'Enviando fotos…' : gps ? 'Pegando localização…' : ocupado ? 'Gravando…' : 'Concluir OS'}
          </button>
        )}
      </div>
    </Folha>
  );
}
