// src/components/cadastroA5/Comodato.jsx — bloco "Comodato" da aba Contrato (fatia A5).
//
// Equipamento EMPRESTADO ao cliente (nao e estoque): qual ONU/roteador esta com
// quem, e a volta dele.
//   GET  /api/cadastro/contratos/:id/comodato                 lista (clientes.ver)
//   POST /api/cadastro/contratos/:id/comodato                 registrar (cliente.editar, chave)
//   POST /api/cadastro/contratos/:id/comodato/:item/recolher  abre a tarefa em Recolhimentos (versao + chave)
//   POST /api/cadastro/contratos/:id/comodato/:item/devolver  devolvido ou perdido (versao + chave)
// Valor de reposicao so aparece (e so vai no corpo) com `financeiro.ver`: sem ela o
// backend ja manda sem o campo. Contrato de POP do socio (registro do SGP) = so leitura.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiPlus } from 'react-icons/fi';
import { api } from '../../api/client';
import { cadastroIndisponivel } from '../../utils/cadastro';
import { ehRecusaDePermissao } from '../../utils/acoesRede';
import {
  TIPOS_EQUIPAMENTO, formComodato, validarComodato, corpoComodato, estadoComodato, textoItemComodato, metaComodato,
  textoErroA5, novaChaveA5, PERM_EDITAR, PERM_FINANCEIRO_VER,
} from '../../utils/cadastroA5';
import { avisar } from '../../utils/toast';
import { Campo, Segmentado } from '../novoCliente/Campos';

const LINK_RECOLHER = '/painel/cadastro?aba=recolhimentos';

function useComodato(contratoId) {
  const [lido, setLido] = useState({ estado: 'carregando', itens: [], erro: '' });
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    let vivo = true;
    api.get(`/api/cadastro/contratos/${encodeURIComponent(contratoId)}/comodato`)
      .then((r) => { if (vivo) setLido({ estado: 'ok', itens: Array.isArray(r?.itens) ? r.itens : [], erro: '' }); })
      .catch((e) => {
        if (!vivo) return;
        if (cadastroIndisponivel(e)) setLido({ estado: 'sumiu', itens: [], erro: '' });
        else setLido((a) => ({ ...a, estado: a.itens.length ? 'ok' : 'erro', erro: e?.message || 'Erro na requisição' }));
      });
    return () => { vivo = false; };
  }, [contratoId, rodada]);
  const recarregar = useCallback(() => setRodada((n) => n + 1), []);
  return { ...lido, recarregar };
}

function FormRegistrar({ contratoId, comValor, onFeito, onFechar, onRecarregar }) {
  const [f, setF] = useState(formComodato);
  const [erros, setErros] = useState({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const chave = useRef(null);
  const mudar = (k) => (v) => { chave.current = null; setF((x) => ({ ...x, [k]: v })); };

  const registrar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const locais = validarComodato(f, { comValor });
    setErros(locais);
    if (Object.keys(locais).length) return;
    if (!chave.current) chave.current = novaChaveA5('cmd');
    setEnviando(true);
    setErro('');
    try {
      const r = await api.post(`/api/cadastro/contratos/${encodeURIComponent(contratoId)}/comodato`, { ...corpoComodato(f, { comValor }), chave: chave.current }, 30000);
      avisar(r?.repetido ? 'Este equipamento já estava registrado.' : 'Equipamento registrado no contrato.', 'ok');
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) return;
      if (err?.status === 409 && err?.corpo?.codigo === 'equipamento_em_comodato') {
        const outro = err.corpo.contrato_id;
        setErro(`Este equipamento já está emprestado${outro ? ` no contrato ${outro}` : ' em outro contrato'}: dê baixa lá antes (devolvido ou perdido).`);
        return;
      }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') {
        // Um registro com esta chave chegou com outros dados: relê a lista e o proximo toque e pedido novo.
        chave.current = null;
        onRecarregar();
        setErro('Este registro já tinha chegado ao servidor com outros dados (a resposta se perdeu). Recarreguei a lista: confira se o equipamento já está nela antes de registrar de novo.');
        return;
      }
      setErro(textoErroA5(err));
    }
  };

  return (
    <form className="ed-form a5-cmd-form" onSubmit={registrar} noValidate aria-label="Registrar equipamento" data-edicao-aberta="true">
      <fieldset className="ed-campos" disabled={enviando}>
        <div className="wiz-grade">
          <Campo campo="a5-cmd.tipo" rotulo="Tipo" erro={erros.tipo}>
            <select className="entrada" value={f.tipo} onChange={(e) => mudar('tipo')(e.target.value)}>
              {TIPOS_EQUIPAMENTO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </Campo>
          <Campo campo="a5-cmd.modelo" rotulo="Modelo" opcional valor={f.modelo} onMudar={mudar('modelo')} maxLength={60} />
        </div>
        <div className="wiz-grade">
          <Campo campo="a5-cmd.serial" rotulo="Serial" valor={f.serial} onMudar={(v) => mudar('serial')(v.toUpperCase())} erro={erros.serial}
            autoCapitalize="characters" maxLength={40} dica="Serial ou MAC: um dos dois é obrigatório." />
          <Campo campo="a5-cmd.mac" rotulo="MAC" opcional valor={f.mac} onMudar={(v) => mudar('mac')(v.toUpperCase())} erro={erros.mac}
            placeholder="AA:BB:CC:DD:EE:FF" maxLength={17} />
        </div>
        <div className="wiz-grade">
          {comValor && (
            <Campo campo="a5-cmd.valor" rotulo="Valor de reposição (R$)" opcional valor={f.valor} onMudar={mudar('valor')} erro={erros.valor}
              inputMode="decimal" placeholder="250,00" dica="Quanto custa repor se não voltar." />
          )}
          <Campo campo="a5-cmd.data" rotulo="Entregue em" opcional tipo="date" valor={f.data} onMudar={mudar('data')} erro={erros.data} dica="Vazio = hoje." />
        </div>
        <Campo campo="a5-cmd.observacao" rotulo="Observação" opcional>
          <textarea className="entrada" value={f.observacao} onChange={(e) => mudar('observacao')(e.target.value)} maxLength={300} rows={2} />
        </Campo>
      </fieldset>
      {erro && <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="ed-pe">
        <button type="button" className="btn btn-fantasma ed-btn" onClick={onFechar} disabled={enviando}>Cancelar</button>
        <button type="submit" className="btn btn-primario ed-btn" disabled={enviando}>{enviando ? 'Registrando…' : 'Registrar equipamento'}</button>
      </div>
    </form>
  );
}

const FINAIS = [{ valor: 'devolvido', rotulo: 'Voltou' }, { valor: 'perdido', rotulo: 'Perdido' }];

/**
 * Acao na linha (dois toques, sem modal): `recolher` (abre a tarefa) ou `baixa`
 * (devolvido/perdido). Versao do item vai junto; 409 relê a lista.
 */
function AcaoItem({ contratoId, item, acao, onFeito, onVoltar, onConflito }) {
  const [estado, setEstado] = useState('devolvido');
  const [data, setData] = useState('');
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const prefixo = acao === 'recolher' ? 'cmdrec' : 'cmddev';
  const chave = useRef(novaChaveA5(prefixo));
  const base = `/api/cadastro/contratos/${encodeURIComponent(contratoId)}/comodato/${encodeURIComponent(item.id)}`;
  const idBase = `a5-cmd-${item.id}`;

  const confirmar = async () => {
    setEnviando(true);
    setErro('');
    const corpo = { versao: Number(item.versao) || 0, chave: chave.current };
    if (nota.trim()) corpo.nota = nota.trim().slice(0, 300);
    if (acao !== 'recolher') { corpo.estado = estado; if (data) corpo.data = data; }
    try {
      const r = await api.post(`${base}/${acao === 'recolher' ? 'recolher' : 'devolver'}`, corpo, 30000);
      if (acao === 'recolher') avisar(r?.recolhimento?.ja_existia ? 'O recolhimento já estava aberto.' : 'Recolhimento aberto: está na fila de Recolhimentos.', 'ok');
      else avisar(estado === 'perdido' ? 'Equipamento marcado como perdido.' : 'Equipamento devolvido.', 'ok');
      onFeito();
    } catch (err) {
      setEnviando(false);
      if (ehRecusaDePermissao(err)) { onVoltar(); return; }
      if (err?.status === 409 && ['versao', 'estado_invalido'].includes(err?.corpo?.codigo)) { onConflito(textoErroA5(err)); return; }
      if (err?.status === 409 && err?.corpo?.codigo === 'chave_reusada') {
        chave.current = novaChaveA5(prefixo);
        onConflito('Este pedido já tinha chegado ao servidor com outros dados (a resposta se perdeu). Recarreguei a lista: confira a situação do equipamento.');
        return;
      }
      setErro(textoErroA5(err));
    }
  };

  const frase = acao === 'recolher'
    ? 'Abre a tarefa de buscar o equipamento na fila de Recolhimentos.'
    : (estado === 'perdido' ? 'Perdido é definitivo: o equipamento não volta.' : 'O equipamento voltou para a empresa.');
  return (
    <div className="cad-concluir">
      {acao !== 'recolher' && (
        <>
          <div className="wiz-campo">
            <span className="wiz-rotulo" id={`${idBase}-estado`}>O que aconteceu</span>
            <Segmentado rotuloId={`${idBase}-estado`} opcoes={FINAIS} valor={estado} onEscolher={setEstado} />
          </div>
          <Campo campo={`${idBase}.data`} rotulo="Quando" opcional tipo="date" valor={data} onMudar={setData} dica="Vazio = hoje." />
        </>
      )}
      <Campo campo={`${idBase}.nota`} rotulo="Nota" opcional valor={nota} onMudar={setNota} maxLength={300} />
      {erro && <div className="aviso aviso-erro mb-2" role="alert"><span className="aviso-corpo">{erro}</span></div>}
      <div className="cad-confirma" role="group" aria-label="Confirmar">
        <span className="cad-confirma-frase">{frase}</span>
        <button type="button" className="btn btn-fantasma cad-btn" onClick={onVoltar} disabled={enviando}>Voltar</button>
        <button
          type="button" onClick={confirmar} disabled={enviando}
          className={acao !== 'recolher' && estado === 'perdido' ? 'acao-btn acao-btn--definitivo' : 'btn btn-primario cad-btn'}
        >
          {enviando ? 'Enviando…' : acao === 'recolher' ? 'Abrir recolhimento' : estado === 'perdido' ? 'Marcar perdido' : 'Confirmar devolução'}
        </button>
      </div>
    </div>
  );
}

function ItemComodato({ contratoId, item, podeMexer, comValor, onMudou, onConflito }) {
  const [acao, setAcao] = useState(null); // null | 'recolher' | 'baixa'
  const e = estadoComodato(item.estado);
  const fora = item.estado === 'com_cliente' || item.estado === 'recolhimento_aberto';
  const meta = metaComodato(item, { comValor });
  return (
    <li className={`a5-item a5-cmd--${item.estado || 'sem'}`}>
      <div className="a5-item-cab">
        <div className="a5-item-texto">
          <span className="a5-item-titulo">{textoItemComodato(item)}</span>
          <span className="a5-item-meta">
            <span className={`badge ${e.classe}`}>{e.rotulo}</span>
            {meta && <span>{meta}</span>}
          </span>
          {item.observacao && <span className="a5-item-desc">{item.observacao}</span>}
        </div>
        {podeMexer && fora && !acao && (
          <div className="a5-item-acoes">
            {item.estado === 'com_cliente' && <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setAcao('recolher')}>Pedir recolhimento</button>}
            <button type="button" className="btn btn-fantasma cad-btn" onClick={() => setAcao('baixa')}>Dar baixa</button>
          </div>
        )}
      </div>
      {item.estado === 'recolhimento_aberto' && (
        <Link className="cad-link" to={LINK_RECOLHER}>Na fila de Recolhimentos <FiArrowRight aria-hidden="true" /></Link>
      )}
      {acao && (
        <AcaoItem
          contratoId={contratoId} item={item} acao={acao}
          onVoltar={() => setAcao(null)} onFeito={() => { setAcao(null); onMudou(); }}
          onConflito={(t) => { setAcao(null); onConflito(t); }}
        />
      )}
    </li>
  );
}

/** `contrato` = o nosso contrato (useCadastroFicha). */
export function BlocoComodato({ contrato, pode }) {
  const cmd = useComodato(String(contrato.id));
  const [abrindo, setAbrindo] = useState(false);
  const [aviso, setAviso] = useState('');
  if (cmd.estado === 'sumiu' || cmd.estado === 'carregando') return null;
  const nosso = contrato.autoridade_registro === 'nosso';
  const podeMexer = nosso && pode(PERM_EDITAR);
  const comValor = pode(PERM_FINANCEIRO_VER);
  const cancelado = contrato.status === 'cancelado';
  const fora = cmd.itens.filter((i) => i.estado === 'com_cliente' || i.estado === 'recolhimento_aberto').length;

  const recarregar = () => { setAviso(''); cmd.recarregar(); };
  return (
    <section className="ed-bloco" aria-labelledby="a5-cmd-titulo">
      <div className="ed-bloco-cab">
        <h4 className="ed-bloco-titulo" id="a5-cmd-titulo">Comodato{fora ? <span className="a5-contagem"> · {fora} com o cliente</span> : null}</h4>
        {podeMexer && !cancelado && !abrindo && (
          <button type="button" className="btn btn-fantasma ed-editar" onClick={() => setAbrindo(true)}>
            <FiPlus aria-hidden="true" /> Registrar
          </button>
        )}
      </div>
      <p className="cli-nota">Equipamento emprestado ao cliente. Não é estoque: é o que precisa voltar quando o contrato acaba.</p>
      {!nosso && <p className="cli-nota">Contrato de POP que ainda trabalha no SGP: o comodato fica lá.</p>}
      {nosso && cancelado && podeMexer && <p className="cli-nota">Contrato cancelado não recebe equipamento novo; o que está fora ainda pode ter baixa.</p>}
      {aviso && <div className="aviso aviso-alerta" role="alert"><span className="aviso-corpo">{aviso}</span></div>}
      {abrindo && <FormRegistrar contratoId={String(contrato.id)} comValor={comValor} onRecarregar={cmd.recarregar} onFechar={() => setAbrindo(false)} onFeito={() => { setAbrindo(false); recarregar(); }} />}
      {cmd.erro && (
        <div className="aviso aviso-erro">
          <span className="aviso-corpo">Não consegui ler o comodato.<span className="aviso-detalhe">{cmd.erro}</span></span>
          <button type="button" className="btn btn-fantasma cad-btn" onClick={recarregar}>Tentar de novo</button>
        </div>
      )}
      {cmd.estado === 'ok' && !cmd.itens.length && <p className="cli-indisponivel">Nenhum equipamento emprestado neste contrato.</p>}
      {cmd.itens.length > 0 && (
        <ul className="a5-lista" aria-label="Equipamentos do contrato">
          {cmd.itens.map((i) => (
            <ItemComodato
              key={i.id} contratoId={String(contrato.id)} item={i} podeMexer={podeMexer} comValor={comValor}
              onMudou={recarregar} onConflito={(t) => { cmd.recarregar(); setAviso(t); }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
