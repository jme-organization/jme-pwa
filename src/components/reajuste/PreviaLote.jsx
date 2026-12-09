// src/components/reajuste/PreviaLote.jsx — a previa do reajuste em lote, contrato a contrato (fatia A4).
//
// NENHUM contrato nasce marcado: o dono marca um a um ou "Marcar todos". So os
// marcados vao no aplicar (ate 300), com a versao e o valor que a pessoa viu. Os
// que ficaram de fora aparecem com o motivo (valor diferenciado, registro do SGP...).
// Aplicar pede confirmacao na propria tela (laranja: reversivel por outro reajuste).
import React from 'react';
import { FiTrendingUp } from 'react-icons/fi';
import { fmtCentavos } from '../../utils/efi';
import { badgeCadastro } from '../../utils/cadastro';
import { MAX_ITENS, textoMotivo, textoRegra, totaisSelecao } from '../../utils/reajuste';
import { Campo } from '../novoCliente/Campos';

function Valor({ antes, depois }) {
  if (antes === depois) return <span className="din">{fmtCentavos(depois)}</span>;
  return <><span className="rj-antes">{fmtCentavos(antes)}</span> → <span className="din">{fmtCentavos(depois)}</span></>;
}

function Linha({ i, marcado, onMarcar, nomePop }) {
  const b = badgeCadastro(i.status);
  const id = String(i.contrato_id);
  return (
    <tr className={marcado ? 'rj-marcada' : undefined}>
      <td className="rj-celula-marca">
        <label className="rj-marca">
          <input type="checkbox" checked={marcado} onChange={() => onMarcar(id)} aria-label={`Reajustar contrato ${id}`} />
        </label>
      </td>
      <td>
        <span className="td-nome">Contrato <span className="cli-mono">{id}</span></span>
        <span className="cad-descricao">{i.plano_nome || 'sem plano'}{i.carne_ativo && <span className="ed-etiqueta rj-etiqueta">carnê Efí ativo</span>}</span>
      </td>
      <td>{nomePop(i.pop_id)}</td>
      <td><span className={`badge ${b.classe}`}>{b.rotulo}</span></td>
      <td>{i.cobrado ? 'Cobrado' : '—'}</td>
      <td className="td-mono td-fim"><Valor antes={i.valor_antes} depois={i.valor_depois} /></td>
      <td className="td-mono td-fim"><Valor antes={i.efetivo_antes} depois={i.efetivo_depois} /></td>
    </tr>
  );
}

export function PreviaLote({
  previa, marcados, onMarcar, onMarcarTodos, onLimpar, nomePop,
  motivo, onMotivo, erros, confirmando, onPedirConfirmacao, onVoltar, onAplicar, aplicando, erroAplicar,
}) {
  const itens = Array.isArray(previa?.itens) ? previa.itens : [];
  const pulados = Array.isArray(previa?.pulados) ? previa.pulados : [];
  const t = totaisSelecao(itens, marcados);
  const demais = t.n > MAX_ITENS;

  return (
    <section className="card card-pad rj-previa" aria-labelledby="rj-previa-titulo">
      <div className="rj-previa-cab">
        <h2 className="ed-bloco-titulo" id="rj-previa-titulo">Prévia · {itens.length} contrato(s) podem mudar</h2>
        <p className="cli-nota">Regra: {textoRegra(previa?.regra)}. Nada mudou ainda: marque os que vão mudar.</p>
      </div>
      {previa?.limite_atingido && (
        <div className="aviso aviso-alerta"><span className="aviso-corpo">A consulta parou nos 1000 primeiros contratos: filtre por plano e POP juntos para ver o resto.</span></div>
      )}

      {itens.length === 0 ? (
        <div className="vazio vazio-curto">Nenhum contrato muda com esta regra<span className="vazio-dica">Veja abaixo os que ficaram de fora e por quê.</span></div>
      ) : (
        <>
          <div className="rj-selecao">
            <span className="rj-selecao-n" role="status">{t.n} de {itens.length} marcado(s)</span>
            <button type="button" className="btn btn-fantasma cad-btn" onClick={onMarcarTodos} disabled={t.n === itens.length}>Marcar todos ({itens.length})</button>
            <button type="button" className="btn btn-fantasma cad-btn" onClick={onLimpar} disabled={t.n === 0}>Desmarcar todos</button>
          </div>
          <div className="tabela-scroll">
            <table className="tabela rj-tabela">
              <thead>
                <tr>
                  <th scope="col"><span className="rj-th-marca">Marcar</span></th>
                  <th scope="col">Contrato</th><th scope="col">POP</th><th scope="col">Status</th><th scope="col">Cobrança</th>
                  <th scope="col" className="td-fim">Valor de tabela</th><th scope="col" className="td-fim">Valor do mês</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <Linha key={i.contrato_id} i={i} marcado={marcados.has(String(i.contrato_id))} onMarcar={onMarcar} nomePop={nomePop} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pulados.length > 0 && (
        <details className="wiz-detalhe">
          <summary>Ficaram de fora ({pulados.length})</summary>
          <ul className="cad-lista rj-pulados">
            {pulados.map((p) => (
              <li key={p.contrato_id} className="cad-item">
                Contrato <span className="cli-mono">{p.contrato_id}</span>
                <span className="cad-descricao">{textoMotivo(p.motivo)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {itens.length > 0 && (
        <div className="rj-aplicar">
          <Campo campo="rj.motivo" rotulo="Motivo do reajuste" valor={motivo} onMudar={onMotivo} erro={erros.motivo} maxLength={200}
            placeholder="Ex.: reajuste anual 2027" dica="Fica no histórico de cada contrato e na auditoria." />
          {(erros.itens || demais) && <div className="wiz-erro" role="alert">{erros.itens || `No máximo ${MAX_ITENS} contratos por vez: desmarque ${t.n - MAX_ITENS}.`}</div>}
          {erroAplicar && <div className={`aviso ${erroAplicar.tipo === 'rede' || erroAplicar.tipo === 'chave' ? 'aviso-alerta' : 'aviso-erro'}`} role="alert"><span className="aviso-corpo">{erroAplicar.texto}</span></div>}
          {confirmando ? (
            <div className="aviso aviso-alerta ed-ciclo" role="alert">
              <span className="aviso-corpo">
                Vai mudar o valor de {t.n} contrato(s): no mês, de <span className="rj-antes">{fmtCentavos(t.efetivoAntes)}</span> para <span className="din">{fmtCentavos(t.efetivoDepois)}</span> no total ({t.diferenca >= 0 ? '+' : ''}{fmtCentavos(t.diferenca)}).
                {t.comCarne > 0 && <span className="aviso-detalhe">{t.comCarne} com carnê Efí ativo: o valor na lista de cobrança espera a substituição do carnê (o relatório aponta cada um).</span>}
              </span>
              <div className="ed-conflito-acoes">
                <button type="button" className="btn btn-fantasma cad-btn" onClick={onVoltar} disabled={aplicando}>Voltar</button>
                <button type="button" className="acao-btn acao-btn--reversivel" onClick={onAplicar} disabled={aplicando}>
                  {aplicando ? 'Enviando…' : 'Aplicar agora'}
                </button>
              </div>
            </div>
          ) : (
            <div className="ed-pe">
              <button type="button" className="acao-btn acao-btn--reversivel" onClick={onPedirConfirmacao} disabled={t.n === 0 || demais}>
                <FiTrendingUp aria-hidden="true" /> Aplicar em {t.n} contrato(s)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
