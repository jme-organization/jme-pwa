// src/components/edicao/DinheiroContrato.jsx — campos do DINHEIRO do contrato no
// bloco "Plano e cobranca" (fatia A4) e a previa mes a mes.
//
// Valor de tabela (reajuste caso a caso), valor diferenciado, descontos e
// acrescimos (fixo ou temporario), isencao (com fim) e as excecoes "nao suspende /
// nao cancela automatico". Logica em utils/valoresContrato.js; vocabulario no
// DESIGN.md, "Dinheiro do contrato, planos e reajuste em lote (fatia A4)".
import React from 'react';
import { FiPlus, FiTrash2, FiRotateCcw } from 'react-icons/fi';
import { Campo, Segmentado } from '../novoCliente/Campos';
import { fmtCentavos, fmtCompetencia } from '../../utils/efi';
import {
  TIPOS_AJUSTE, DURACOES_AJUSTE, ACOES_ISENCAO, MAX_AJUSTES_POR_PEDIDO, NOTA_EXCECOES,
  ajusteNovo, ajustesDoContrato, textoAjuste, textoIsencao,
} from '../../utils/valoresContrato';

function Valores({ f, er, mudar }) {
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Valor</legend>
      <div className="wiz-grade">
        <Campo campo="ed-fin.valor" rotulo="Valor de tabela (R$)" valor={f.valor} onMudar={mudar('valor')} erro={er.valor_centavos} inputMode="decimal"
          dica="Reajuste deste contrato. O preço do plano não muda contrato que já existe." />
        <Campo campo="ed-fin.diferenciado" rotulo="Valor diferenciado (R$)" opcional valor={f.diferenciado} onMudar={mudar('diferenciado')} erro={er.valor_diferenciado_centavos} inputMode="decimal"
          dica="Preço negociado. Vazio = vale o de tabela. Fica fora do reajuste em lote." />
      </div>
      <Campo campo="ed-fin.motivo" rotulo="Motivo da mudança de valor" opcional valor={f.motivo} onMudar={mudar('motivo')} erro={er.motivo} maxLength={200}
        dica="Obrigatório quando o valor de tabela ou o diferenciado mudam." />
    </fieldset>
  );
}

function AjusteNovo({ a, i, er, mudarAjuste, tirar }) {
  const p = `ajustes_adicionar.${i}`;
  const set = (k) => (v) => mudarAjuste(i, k, v);
  return (
    <li>
      <fieldset className="ed-contato-campos">
        <legend className="ed-contato-legenda">Novo {a.tipo === 'acrescimo' ? 'acréscimo' : 'desconto'} {i + 1}</legend>
        <div className="wiz-campo">
          <span className="wiz-rotulo" id={`ed-aj-${i}-tipo`}>Tipo</span>
          <Segmentado rotuloId={`ed-aj-${i}-tipo`} opcoes={TIPOS_AJUSTE} valor={a.tipo} onEscolher={set('tipo')} />
        </div>
        <Campo campo={`ed-aj.${i}.valor`} rotulo="Valor (R$)" valor={a.valor} onMudar={set('valor')} erro={er[`${p}.valor_centavos`]} inputMode="decimal" placeholder="10,00" />
        <div className="wiz-campo">
          <span className="wiz-rotulo" id={`ed-aj-${i}-dur`}>Duração</span>
          <Segmentado rotuloId={`ed-aj-${i}-dur`} opcoes={DURACOES_AJUSTE} valor={a.duracao} onEscolher={set('duracao')} />
        </div>
        <div className="wiz-grade">
          <Campo campo={`ed-aj.${i}.inicio`} rotulo="Começa em" opcional tipo="month" valor={a.inicio} onMudar={set('inicio')} erro={er[`${p}.inicio`]}
            dica="Vazio = este mês. Nunca antes dele." />
          {a.duracao === 'temporario' && (
            <Campo campo={`ed-aj.${i}.fim`} rotulo="Último mês" tipo="month" valor={a.fim} onMudar={set('fim')} erro={er[`${p}.fim`]} />
          )}
        </div>
        <Campo campo={`ed-aj.${i}.motivo`} rotulo="Motivo" valor={a.motivo} onMudar={set('motivo')} erro={er[`${p}.motivo`]} maxLength={200} />
        <button type="button" className="btn btn-fantasma ed-btn ed-tirar" onClick={() => tirar(i)}>
          <FiTrash2 aria-hidden="true" /> Desistir deste
        </button>
      </fieldset>
    </li>
  );
}

function Ajustes({ contrato, f, er, mudarForm }) {
  const existentes = ajustesDoContrato(contrato);
  const remover = f.ajustesRemover || [];
  const alternarRemover = (id) => mudarForm((x) => ({
    ...x, ajustesRemover: x.ajustesRemover.includes(id) ? x.ajustesRemover.filter((y) => y !== id) : [...x.ajustesRemover, id],
  }));
  const mudarAjuste = (i, k, v) => mudarForm((x) => ({ ...x, ajustesNovos: x.ajustesNovos.map((a, j) => (j === i ? { ...a, [k]: v } : a)) }));
  const tirar = (i) => mudarForm((x) => ({ ...x, ajustesNovos: x.ajustesNovos.filter((_, j) => j !== i) }));
  const adicionar = () => mudarForm((x) => ({ ...x, ajustesNovos: [...x.ajustesNovos, ajusteNovo()] }));
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Descontos e acréscimos</legend>
      {existentes.length > 0 ? (
        <ul className="ed-ajustes">
          {existentes.map((a) => {
            const sai = remover.includes(a.id);
            return (
              <li key={a.id} className={`ed-ajuste ${sai ? 'ed-ajuste--sai' : ''}`.trim()}>
                <span className="ed-ajuste-texto">
                  <span className={sai ? undefined : 'din'}>{textoAjuste(a)}</span>
                  {a.motivo && <span className="ed-ajuste-motivo">{a.motivo}</span>}
                  {sai && <span className="ed-ajuste-motivo ed-ajuste-sai">Vai sair: o que já valeu fica no histórico.</span>}
                </span>
                <button type="button" className={`btn btn-fantasma cad-btn ${sai ? '' : 'ed-tirar'}`.trim()} onClick={() => alternarRemover(a.id)}
                  aria-label={sai ? `Manter ${textoAjuste(a)}` : `Tirar ${textoAjuste(a)}`}>
                  {sai ? <><FiRotateCcw aria-hidden="true" /> Manter</> : <><FiTrash2 aria-hidden="true" /> Tirar</>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="cli-nota">Nenhum desconto nem acréscimo neste contrato.</p>}
      {er.ajustes_remover && <div className="wiz-erro">{er.ajustes_remover}</div>}
      {f.ajustesNovos.length > 0 && (
        <ul className="ed-contatos">
          {f.ajustesNovos.map((a, i) => <AjusteNovo key={i} a={a} i={i} er={er} mudarAjuste={mudarAjuste} tirar={tirar} />)}
        </ul>
      )}
      {er.ajustes_adicionar && <div className="wiz-erro">{er.ajustes_adicionar}</div>}
      {f.ajustesNovos.length < MAX_AJUSTES_POR_PEDIDO && (
        <button type="button" className="btn btn-fantasma ed-btn ed-adicionar" onClick={adicionar}>
          <FiPlus aria-hidden="true" /> Adicionar desconto ou acréscimo
        </button>
      )}
    </fieldset>
  );
}

function Isencao({ contrato, f, er, mudar, mudarForm }) {
  const tem = contrato?.isencao && typeof contrato.isencao === 'object';
  const opcoes = ACOES_ISENCAO.filter((o) => o.valor !== 'encerrar' || tem);
  const i = f.isencao;
  const set = (k) => (v) => mudarForm((x) => ({ ...x, isencao: { ...x.isencao, [k]: v } }));
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Isenção</legend>
      <p className="ed-fixo">{tem ? `Hoje: ${textoIsencao(contrato.isencao)}` : 'Hoje: nenhuma.'}</p>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="ed-fin-isencao-rotulo">O que fazer</span>
        <Segmentado rotuloId="ed-fin-isencao-rotulo" grade opcoes={opcoes.map((o) => (o.valor === 'dar' && tem ? { ...o, rotulo: 'Trocar isenção' } : o))}
          valor={f.isencaoAcao} onEscolher={mudar('isencaoAcao')} />
      </div>
      {f.isencaoAcao === 'encerrar' && (
        <p className="cli-nota">A isenção acaba no mês passado; o que já valeu fica no histórico. Meses que ela marcou como isentos na lista de cobrança voltam a ser cobrados.</p>
      )}
      {f.isencaoAcao === 'dar' && (
        <>
          <div className="wiz-grade">
            <Campo campo="ed-fin.isencao.percentual" rotulo="Percentual (%)" valor={i.percentual} onMudar={set('percentual')} erro={er['isencao.percentual']} inputMode="numeric"
              dica="100 = isenção total: o bot não cobra esses meses." />
            <Campo campo="ed-fin.isencao.fim" rotulo="Último mês isento" tipo="month" valor={i.fim} onMudar={set('fim')} erro={er['isencao.fim']} dica="Até 24 meses." />
          </div>
          <Campo campo="ed-fin.isencao.inicio" rotulo="Começa em" opcional tipo="month" valor={i.inicio} onMudar={set('inicio')} erro={er['isencao.inicio']}
            dica="Vazio = o próximo mês em aberto da cobrança." />
          <Campo campo="ed-fin.isencao.motivo" rotulo="Motivo" valor={i.motivo} onMudar={set('motivo')} erro={er['isencao.motivo']} maxLength={200} />
        </>
      )}
    </fieldset>
  );
}

function Excecoes({ f, mudar }) {
  return (
    <fieldset className="wiz-sub">
      <legend className="wiz-rotulo">Exceções</legend>
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={Boolean(f.nao_suspende_auto)} onChange={(e) => mudar('nao_suspende_auto')(e.target.checked)} />
        Não suspende automaticamente
      </label>
      <label className="marcavel wiz-marcavel">
        <input type="checkbox" checked={Boolean(f.nao_cancela_auto)} onChange={(e) => mudar('nao_cancela_auto')(e.target.checked)} />
        Não cancela automaticamente
      </label>
      <p className="cli-nota">{NOTA_EXCECOES}</p>
    </fieldset>
  );
}

/** Os campos do dinheiro. Sem `financeiro.ver`, so as excecoes (nenhum valor na tela). */
export function CamposDinheiro({ contrato, f, er, mudar, mudarForm, verDinheiro }) {
  return (
    <>
      {verDinheiro && (
        <>
          <Valores f={f} er={er} mudar={mudar} />
          <Ajustes contrato={contrato} f={f} er={er} mudarForm={mudarForm} />
          <Isencao contrato={contrato} f={f} er={er} mudar={mudar} mudarForm={mudarForm} />
        </>
      )}
      <Excecoes f={f} mudar={mudar} />
    </>
  );
}

/** Previa do valor: o mes atual antes → depois e, quando varia, mes a mes. */
export function PreviaValores({ previa }) {
  if (!previa) return null;
  const mudou = previa.antes !== previa.depois;
  return (
    <div className="ed-valores">
      <p className="ed-valores-mes">
        Valor do mês{previa.competencia ? ` (${fmtCompetencia(previa.competencia)})` : ''}:{' '}
        {mudou ? <><span className="ed-valor-antes">{fmtCentavos(previa.antes)}</span> → <span className="din">{fmtCentavos(previa.depois)}</span></>
          : <span className="din">{fmtCentavos(previa.depois)}</span>}
      </p>
      {previa.serie.length > 0 && (
        <>
          <h6 className="cli-sub">O valor muda de um mês para outro</h6>
          <table className="tabela ed-serie" aria-label="Valor do contrato nos próximos meses">
            <thead><tr><th scope="col">Mês</th><th scope="col" className="td-fim">Valor</th></tr></thead>
            <tbody>
              {previa.serie.map((s) => (
                <tr key={s.competencia}>
                  <td>{fmtCompetencia(s.competencia)}</td>
                  <td className="td-mono td-fim din">{fmtCentavos(s.valor)}{s.valor === 0 ? ' · nada a cobrar' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
