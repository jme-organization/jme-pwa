// src/components/edicao/BlocoFinanceiro.jsx — plano, vencimento, forma de cobranca e o
// dinheiro do contrato (fatias A3 e A4).
//
// Dinheiro: `contrato.financeiro` (so dono/administrador), auditado como dinheiro;
// sem `financeiro.ver` nenhum valor aparece (so plano, dia, forma e excecoes).
// SIMULAR PRIMEIRO: "Ver o que muda" chama /financeiro/simular (sem gravar) e
// mostra os efeitos — lista de cobranca, ciclo, "Aplicar no SGP", velocidade, o
// valor mes a mes (quando varia) e a oferta do carne Efi — antes do "Confirmar".
// Duas perguntas explicitas, do simular ou do salvar: trocar o dia que muda o
// ciclo de quem nao esta pendente (409 confirmar_mudanca_ciclo) e isencao que
// cobre mes ja vencido (409 confirmar_isencao_mes_vencido). Carne Efi ativo: a
// oferta vira botao para o fluxo do carne que ja existe (ModalSubstituirCarne /
// ModalCancelarParcelas, inclusive so as parcelas dos meses isentos); nada e automatico.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiRepeat, FiXCircle } from 'react-icons/fi';
import { api } from '../../api/client';
import { useEdicaoBloco } from '../../hooks/useEdicaoBloco';
import {
  formFinanceiro, corpoFinanceiro, validarFinanceiro, linhasFinanceiro, linhasMudanca, opcoesVencimento, avisosDaEdicao, lerErroEdicao,
  carnesDaOferta, clienteCancelarParcelas, regraBloco, PERM_CARNE,
} from '../../utils/edicaoCadastro';
import { PERM_VER_DINHEIRO, previaValores, parcelasIsentas, textoMeses } from '../../utils/valoresContrato';
import { FORMAS_COBRANCA, planosDoPop, rotuloPlano } from '../../utils/novoCliente';
import { avisar } from '../../utils/toast';
import { Campo, Segmentado } from '../novoCliente/Campos';
import { ModalSubstituirCarne } from '../efi/ModalSubstituirCarne';
import { ModalCancelarParcelas } from '../efi/ModalCancelarParcelas';
import { BlocoEditavel, LinhasLeitura, ListaAvisos } from './BlocoEditavel';
import { CamposDinheiro, PreviaValores } from './DinheiroContrato';

const PECAS = { formDe: formFinanceiro, linhas: linhasFinanceiro, montar: corpoFinanceiro, validar: validarFinanceiro };

const STATUS_CICLO = { pago: 'pago', promessa: 'com promessa', isento: 'isento', pendente: 'pendente' };
const FLAG = { ciclo: 'confirmar_ciclo', retroativo: 'confirmar_retroativo' };
const ALERTA_CARNE = { plano_aguarda_carne: 'O plano novo', dia_aguarda_carne: 'O dia novo', valor_aguarda_carne: 'O valor novo' };

// Campos que o formulario desenha (o resto dos erros do 400 vira lista solta, nunca some).
const CAMPO_DESENHADO = /^(plano_id|vencimento_dia|forma_cobranca)$/;
const CAMPO_DINHEIRO = /^(valor_centavos|valor_diferenciado_centavos|motivo|ajustes_remover|ajustes_adicionar(\.\d+\.(valor_centavos|inicio|fim|motivo))?|isencao\.(percentual|motivo|inicio|fim))$/;

function usePlanos(ativo) {
  const [lido, setLido] = useState({ estado: 'parado', itens: [] });
  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    api.get('/api/planos')
      .then((r) => { if (vivo) setLido({ estado: 'ok', itens: Array.isArray(r?.planos) ? r.planos : [] }); })
      .catch((e) => { if (vivo) setLido({ estado: e?.status === 403 ? 'sem_acesso' : 'erro', itens: [] }); });
    return () => { vivo = false; };
  }, [ativo]);
  return lido;
}

/** Pergunta explicita (do simular ou do salvar): troca de ciclo ou isencao em mes vencido. */
function Pergunta({ pedido, ocupado, rotulo, onConfirmar, onVoltar }) {
  let frase;
  let detalhe;
  if (pedido.tipo === 'retroativo') {
    frase = pedido.texto;
    detalhe = 'Esses meses passam a isentos na lista de cobrança (o bot não cobra). Mês já pago fica como está.';
  } else {
    const st = STATUS_CICLO[pedido.statusAtual] || pedido.statusAtual || '?';
    const novo = pedido.statusNovo ? (STATUS_CICLO[pedido.statusNovo] || pedido.statusNovo) : null;
    frase = `Trocar o dia muda o ciclo atual da cobrança de ${pedido.ciclo?.de || '?'} para ${pedido.ciclo?.para || '?'}.`;
    detalhe = `O cliente está “${st}” no ciclo de agora${novo ? ` e no ciclo novo fica “${novo}”` : ''}: depois da troca vale o status do ciclo novo, pelo histórico de pagamentos.`;
  }
  return (
    <div className="aviso aviso-alerta ed-ciclo" role="alert">
      <span className="aviso-corpo">
        {frase}
        <span className="aviso-detalhe">{detalhe}</span>
      </span>
      <div className="ed-conflito-acoes">
        <button type="button" className="btn btn-fantasma cad-btn" onClick={onVoltar} disabled={ocupado}>Voltar</button>
        <button type="button" className="acao-btn acao-btn--reversivel" onClick={onConfirmar} disabled={ocupado}>{rotulo}</button>
      </div>
    </div>
  );
}

const rotuloPergunta = (pedido, salvar) => {
  if (pedido.tipo === 'retroativo') return salvar ? 'Incluir os meses vencidos e salvar' : 'Incluir os meses vencidos';
  return salvar ? 'Trocar o ciclo e salvar' : 'Entendi, ver o resto';
};

// O modal do carne vive dentro da gaveta: o Escape fecha so ele, nao a ficha.
function SemEscapeDaFicha({ onFechar, children }) {
  const tecla = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.nativeEvent?.stopImmediatePropagation?.();
    onFechar();
  };
  return <div onKeyDown={tecla}>{children}</div>;
}

function OfertasCarne({ resposta, cliente, podeCarne, verDinheiro, onAbrir }) {
  const carnes = carnesDaOferta(resposta);
  const isentas = parcelasIsentas(resposta);
  // Revisao do PR #50: com a oferta dos meses isentos, so ela (filtrada por mes) aparece;
  // "Cancelar parcelas futuras" cancelaria tambem os meses que voltam a ser cobrados.
  const cancelar = isentas ? null : clienteCancelarParcelas(resposta);
  const valores = verDinheiro ? previaValores(resposta) : null;
  const tag = !podeCarne && <span className="acao-tag">pede permissão</span>;
  if (!carnes.length && !cancelar && !isentas && !valores?.serie.length) return null;
  return (
    <>
      {valores?.serie.length > 0 && <PreviaValores previa={valores} />}
      <div className="acao-lista">
        {carnes.map((k) => (
          <button key={k.carneId} type="button" className="acao-btn acao-btn--reversivel" onClick={() => onAbrir({ tipo: 'carne', ...k, clienteId: k.clienteId || cliente?.id })}>
            <FiRepeat aria-hidden="true" /> {k.manual ? 'Substituir carnê à mão' : 'Substituir carnê'}
            {tag}
          </button>
        ))}
        {isentas && (
          <button type="button" className="acao-btn acao-btn--definitivo" onClick={() => onAbrir({ tipo: 'parcelas', clienteId: isentas.clienteId, competencias: isentas.competencias })}>
            <FiXCircle aria-hidden="true" /> Cancelar parcelas dos meses isentos ({textoMeses(isentas.competencias)})
            {tag}
          </button>
        )}
        {cancelar && (
          <button type="button" className="acao-btn acao-btn--definitivo" onClick={() => onAbrir({ tipo: 'parcelas', clienteId: cancelar })}>
            <FiXCircle aria-hidden="true" /> Cancelar parcelas futuras
            {tag}
          </button>
        )}
      </div>
    </>
  );
}

/** Erro do simular: frase + o que nao tem campo na tela (nunca some). */
function ErroSimular({ erro, soltos }) {
  if (!erro) return null;
  return (
    <div className="aviso aviso-erro" role="alert">
      <span className="aviso-corpo">
        {erro.texto}
        {soltos.length > 0 && (
          <ul className="ed-conflito-lista">{soltos.map(([k, v]) => <li key={k}>{v}</li>)}</ul>
        )}
        {erro.link && <Link className="cad-link" to={erro.link}>Abrir Pendências</Link>}
      </span>
    </div>
  );
}

export function BlocoFinanceiro({ cad, pode, onMudou }) {
  const { contrato, cliente } = cad;
  const verDinheiro = pode(PERM_VER_DINHEIRO);
  const onSalvo = useCallback(() => { avisar('Plano e cobrança: salvo.', 'ok'); cad.recarregar(); onMudou?.(); }, [cad, onMudou]);
  const enviar = useCallback((corpo) => api.patch(`/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/financeiro`, corpo), [contrato.id]);
  const sessao = useEdicaoBloco({ registro: contrato, ...PECAS, enviar, onSalvo, onAtual: cad.atualizarContrato, onRecarregar: cad.recarregar });
  const planos = usePlanos(sessao.aberto);
  const [previa, setPrevia] = useState(null);
  const [simulando, setSimulando] = useState(false);
  const [erroSim, setErroSim] = useState(null);
  const [pedidoSim, setPedidoSim] = useState(null);
  // O que a pessoa ja confirmou (ciclo, meses vencidos): vai junto no simular seguinte e no salvar.
  const [confirmados, setConfirmados] = useState({});
  const [modal, setModal] = useState(null);
  // Revisao do PR #50: cada simular ganha um numero; resposta de um pedido velho
  // (o formulario mudou, ou outro simular saiu depois) e descartada.
  const pedidoAtual = useRef(0);

  // Previa velha nao vale, nem as perguntas que vieram dela.
  const { fecharPedido } = sessao;
  const limparPrevia = useCallback(() => {
    pedidoAtual.current += 1;
    setSimulando(false);
    setPrevia(null); setErroSim(null); setPedidoSim(null); setConfirmados({}); fecharPedido();
  }, [fecharPedido]);
  // Sessao fechou, ou alguem mudou o contrato (409 versao): a previa velha nao vale.
  useEffect(() => { if (!sessao.aberto || sessao.conflito) limparPrevia(); }, [sessao.aberto, sessao.conflito, limparPrevia]);

  const mudarForm = (fn) => { limparPrevia(); sessao.mudarForm(fn); };
  const mudar = (k) => (v) => mudarForm((f) => ({ ...f, [k]: v }));

  const simular = async (extras = {}) => {
    const errosLocais = validarFinanceiro(sessao.form, sessao.base);
    const n = Object.keys(errosLocais).length;
    if (n) { setErroSim({ tipo: 'campos', erros: errosLocais, texto: `Falta corrigir ${n === 1 ? '1 campo' : `${n} campos`}.` }); return; }
    const corpo = corpoFinanceiro(sessao.form, sessao.base);
    if (!Object.keys(corpo).length) { setErroSim({ tipo: 'erro', texto: 'Nada mudou: os valores já são estes.' }); return; }
    const meu = ++pedidoAtual.current;
    setSimulando(true);
    setErroSim(null);
    setConfirmados(extras);
    try {
      const r = await api.post(`/api/cadastro/contratos/${encodeURIComponent(contrato.id)}/financeiro/simular`, { ...corpo, ...extras });
      if (meu !== pedidoAtual.current) return;
      setPrevia(r);
      setPedidoSim(null);
    } catch (err) {
      if (meu !== pedidoAtual.current) return;
      const e = lerErroEdicao(err);
      if (e.tipo === 'ciclo' || e.tipo === 'retroativo') setPedidoSim(e);
      else setErroSim(e);
    }
    setSimulando(false);
  };

  const f = sessao.form;
  const er = { ...(sessao.errosCampo || {}), ...(erroSim?.erros || {}) };
  const desenhado = (k) => CAMPO_DESENHADO.test(k) || (verDinheiro && CAMPO_DINHEIRO.test(k));
  const soltos = Object.entries(erroSim?.erros || {}).filter(([k]) => !desenhado(k));
  const lista = planosDoPop(planos.itens, contrato.pop_id);
  const planoAtualFora = f && f.plano_id && !lista.some((p) => String(p.id) === f.plano_id);
  const mudancas = linhasMudanca(previa?.mudaria);
  const valores = verDinheiro ? previaValores(previa) : null;
  const ocupado = simulando || sessao.enviando;
  const rotuloPlanoVisivel = (p) => (verDinheiro ? rotuloPlano(p) : (p.nome || p.id));

  const formulario = sessao.aberto && (
    <>
      {!previa && (
        // Enquanto simula, os campos ficam travados (a previa e do formulario que foi enviado).
        <fieldset className="ed-campos" disabled={ocupado}>
          <Campo campo="ed-fin.plano_id" rotulo="Plano" erro={er.plano_id}
            dica={planos.estado === 'sem_acesso' ? 'A lista de planos não está no seu acesso.' : planos.estado === 'erro' ? 'Não consegui ler a lista de planos.' : 'Trocar o plano usa o preço de hoje do plano novo.'}>
            <select className="entrada" value={f.plano_id} onChange={(e) => mudar('plano_id')(e.target.value)} disabled={ocupado}>
              {planoAtualFora && <option value={f.plano_id}>{contrato.plano_nome || `Plano ${f.plano_id}`} (atual)</option>}
              {!f.plano_id && <option value="">— escolha —</option>}
              {lista.map((p) => <option key={p.id} value={String(p.id)}>{rotuloPlanoVisivel(p)}</option>)}
            </select>
          </Campo>
          <div className="wiz-campo">
            <span className="wiz-rotulo" id="ed-fin-venc-rotulo">Dia de vencimento</span>
            <Segmentado id="ed-fin-venc" rotuloId="ed-fin-venc-rotulo" grade erro={er.vencimento_dia}
              opcoes={opcoesVencimento(contrato.vencimento_dia).map((d) => ({ valor: d, rotulo: `Dia ${d}` }))}
              valor={Number(f.vencimento_dia)} onEscolher={mudar('vencimento_dia')} />
          </div>
          <div className="wiz-campo">
            <span className="wiz-rotulo" id="ed-fin-forma-rotulo">Forma de cobrança</span>
            <Segmentado id="ed-fin-forma" rotuloId="ed-fin-forma-rotulo" grade erro={er.forma_cobranca}
              opcoes={FORMAS_COBRANCA} valor={f.forma_cobranca} onEscolher={mudar('forma_cobranca')} />
          </div>
          <CamposDinheiro contrato={contrato} f={f} er={er} mudar={mudar} mudarForm={mudarForm} verDinheiro={verDinheiro} />
        </fieldset>
      )}

      {pedidoSim && (
        <Pergunta pedido={pedidoSim} ocupado={ocupado} rotulo={rotuloPergunta(pedidoSim, false)} onVoltar={() => setPedidoSim(null)}
          onConfirmar={() => simular({ ...confirmados, [FLAG[pedidoSim.tipo]]: true })} />
      )}
      {previa && (sessao.pedir?.tipo === 'ciclo' || sessao.pedir?.tipo === 'retroativo') && (
        <Pergunta pedido={sessao.pedir} ocupado={ocupado} rotulo={rotuloPergunta(sessao.pedir, true)} onVoltar={sessao.fecharPedido}
          onConfirmar={() => {
            const mais = { ...confirmados, [FLAG[sessao.pedir.tipo]]: true };
            setConfirmados(mais);
            sessao.salvar(mais);
          }} />
      )}
      <ErroSimular erro={erroSim} soltos={soltos} />

      {previa && (
        <div className="ed-previa" role="status">
          <h5 className="cli-sub">O que muda</h5>
          {mudancas.length ? (
            <ul className="wiz-efeitos">
              {mudancas.map((m) => <li key={m.rotulo}><strong>{m.rotulo}:</strong> {m.antes} → {m.depois}</li>)}
            </ul>
          ) : <p className="cli-indisponivel">Nada mudou: os valores já são estes.</p>}
          <PreviaValores previa={valores} />
          {confirmados.confirmar_ciclo && <p className="cli-nota">Você confirmou a troca do ciclo da cobrança.</p>}
          {confirmados.confirmar_retroativo && <p className="cli-nota">Você confirmou a isenção dos meses já vencidos.</p>}
          <div className="cad-resultado"><ListaAvisos avisos={avisosDaEdicao(previa, { previa: true })} /></div>
        </div>
      )}

      <div className="ed-pe">
        {previa ? (
          <>
            <button type="button" className="btn btn-fantasma ed-btn" onClick={limparPrevia} disabled={ocupado}>Voltar e mudar</button>
            <button type="button" className="btn btn-primario ed-btn" disabled={ocupado || previa.pode_salvar === false}
              onClick={() => sessao.salvar(confirmados)}>
              {sessao.enviando ? 'Salvando…' : 'Confirmar mudança'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-fantasma ed-btn" onClick={sessao.cancelar} disabled={ocupado}>Cancelar</button>
            <button type="button" className="btn btn-primario ed-btn" onClick={() => simular({})} disabled={ocupado}>
              {simulando ? 'Conferindo…' : 'Ver o que muda'}
            </button>
          </>
        )}
      </div>
    </>
  );

  const alertas = Array.isArray(contrato.alertas) ? contrato.alertas : [];
  const resposta = sessao.resultado?.resposta;

  return (
    <>
      <BlocoEditavel
        id="ed-financeiro" titulo="Plano e cobrança" sessao={sessao} semRodape
        regra={regraBloco('financeiro', { contrato, pode })}
        leitura={(
          <>
            <LinhasLeitura linhas={linhasFinanceiro(contrato, { verDinheiro })} />
            {alertas.filter((a) => ALERTA_CARNE[a.codigo]).map((a) => (
              <div key={a.codigo} className="aviso aviso-alerta"><span className="aviso-corpo">{ALERTA_CARNE[a.codigo]} espera a substituição do carnê Efí há mais de 7 dias: substitua o carnê (ou desfaça a mudança).</span></div>
            ))}
          </>
        )}
        formulario={formulario}
        extraResultado={resposta && <OfertasCarne resposta={resposta} cliente={cliente} podeCarne={pode(PERM_CARNE)} verDinheiro={verDinheiro} onAbrir={setModal} />}
      />
      {modal?.tipo === 'carne' && (
        <SemEscapeDaFicha onFechar={() => setModal(null)}>
          <ModalSubstituirCarne
            carne={{ id: modal.carneId }} cliente={{ id: modal.clienteId, nome: cliente?.nome || 'cliente' }}
            inicial={{ motivo: modal.motivo, planoId: modal.planoId, dia: modal.dia, parcelas: modal.parcelas, valorCentavos: modal.valorCentavos }}
            onClose={() => setModal(null)} onTrocado={() => cad.recarregar()}
          />
        </SemEscapeDaFicha>
      )}
      {modal?.tipo === 'parcelas' && (
        <SemEscapeDaFicha onFechar={() => setModal(null)}>
          <ModalCancelarParcelas
            cliente={{ id: modal.clienteId, nome: cliente?.nome || 'cliente' }}
            competencias={modal.competencias || null} motivo={modal.competencias ? 'isencao' : null}
            onClose={() => setModal(null)} onCancelado={() => cad.recarregar()}
          />
        </SemEscapeDaFicha>
      )}
    </>
  );
}
