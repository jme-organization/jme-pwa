// src/components/reajuste/AndamentoLote.jsx — andamento e relatorio de um reajuste em lote (fatia A4).
//
// Enquanto roda: barra + "12 de 40" (a barra so cresce, 250ms, o degrau de
// preenchimento de barra do DESIGN.md). Parado (o servidor caiu no meio): aviso
// laranja + "Retomar" (o servidor nao aplica nada duas vezes). Concluido: o que
// foi aplicado, o que foi recusado e por que, os carnes Efi a substituir (oferta,
// nunca automatico) e as tarefas em "Aplicar no SGP". Nunca verde: o resultado
// usa azul/ambar/vermelho como o resto da casa; verde so no valor em dinheiro.
import React from 'react';
import { Link } from 'react-router-dom';
import { FiPlay, FiRefreshCw } from 'react-icons/fi';
import { Spinner } from '../Spinner';
import { fmtCentavos } from '../../utils/efi';
import { LINK_APLICAR } from '../../utils/edicaoCadastro';
import { pctLote, textoMotivo, textoRegra } from '../../utils/reajuste';

const linkFicha = (id) => `/painel/clientes?ficha=${encodeURIComponent(id)}&aba=contrato`;

function Relatorio({ r }) {
  const aplicados = Array.isArray(r.aplicados) ? r.aplicados : [];
  const recusados = Array.isArray(r.recusados) ? r.recusados : [];
  const carnes = Array.isArray(r.carnes_a_substituir) ? r.carnes_a_substituir : [];
  const sgp = Number(r.aplicar_no_sgp) || 0;
  return (
    <div className="rj-relatorio">
      <div className="cad-resultado" role="status">
        <div className="aviso aviso-info">
          <span className="aviso-corpo">
            Reajuste concluído: {aplicados.length} de {aplicados.length + recusados.length} contrato(s) mudaram.
            <span className="aviso-detalhe">Regra: {textoRegra(r.regra)}. Motivo: {r.motivo || '—'}.</span>
          </span>
        </div>
        {recusados.length > 0 && (
          <div className="aviso aviso-alerta"><span className="aviso-corpo">{recusados.length} contrato(s) não mudaram: veja o motivo de cada um abaixo.</span></div>
        )}
        {carnes.length > 0 && (
          <div className="aviso aviso-alerta">
            <span className="aviso-corpo">
              {carnes.length} contrato(s) com carnê Efí ativo: o valor na lista de cobrança espera a substituição do carnê. Nada foi substituído.
              <span className="aviso-detalhe">Abra a ficha de cada um e use “Substituir carnê”.</span>
            </span>
          </div>
        )}
        {sgp > 0 && (
          <div className="aviso aviso-alerta">
            <span className="aviso-corpo">
              {sgp} tarefa(s) em “Aplicar no SGP”: o SGP ainda cobra o valor antigo de quem ele cobra até alguém aplicar lá.
              <Link className="cad-link" to={LINK_APLICAR}>Abrir Aplicar no SGP</Link>
            </span>
          </div>
        )}
      </div>

      {carnes.length > 0 && (
        <>
          <h3 className="cli-sub">Carnê a substituir</h3>
          <ul className="cad-lista">
            {carnes.map((c) => (
              <li key={c.contrato_id} className="cad-item rj-linha">
                <span className="rj-linha-texto">Contrato <span className="cli-mono">{c.contrato_id}</span></span>
                <Link className="cad-link" to={linkFicha(c.contrato_id)}>Abrir ficha</Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {recusados.length > 0 && (
        <>
          <h3 className="cli-sub">Não mudaram ({recusados.length})</h3>
          <ul className="cad-lista">
            {recusados.map((x) => (
              <li key={x.contrato_id} className="cad-item rj-linha rj-linha--recusado">
                <span className="rj-linha-texto">
                  Contrato <span className="cli-mono">{x.contrato_id}</span>
                  <span className="cad-descricao">{textoMotivo(x.codigo, x.mensagem)}</span>
                </span>
                <Link className="cad-link" to={linkFicha(x.contrato_id)}>Abrir ficha</Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {aplicados.length > 0 && (
        <details className="wiz-detalhe">
          <summary>Ver os {aplicados.length} contrato(s) que mudaram</summary>
          <div className="tabela-scroll">
            <table className="tabela">
              <thead><tr><th scope="col">Contrato</th><th scope="col" className="td-fim">Antes</th><th scope="col" className="td-fim">Agora</th></tr></thead>
              <tbody>
                {aplicados.map((a) => (
                  <tr key={a.contrato_id}>
                    <td className="td-mono">{a.contrato_id}</td>
                    <td className="td-mono td-fim rj-antes">{fmtCentavos(a.de)}</td>
                    <td className="td-mono td-fim din">{fmtCentavos(a.para)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

export function AndamentoLote({ lote, erro, retomando, onRetomar, onTentar, onNovo }) {
  if (erro) {
    const texto = erro === 'nao_encontrado' ? 'O servidor não achou este reajuste.'
      : erro === 'sem_acesso' ? 'Este reajuste não está no seu acesso.'
        : 'Perdi o contato com o servidor enquanto acompanhava o reajuste. Ele continua rodando lá.';
    return (
      <section className="card card-pad rj-andamento" aria-label="Andamento do reajuste">
        <div className="aviso aviso-erro" role="alert"><span className="aviso-corpo">{texto}</span></div>
        <div className="rj-acoes">
          {erro === 'rede' && <button type="button" className="btn btn-fantasma ed-btn" onClick={onTentar}><FiRefreshCw aria-hidden="true" /> Conferir de novo</button>}
          <button type="button" className="btn btn-fantasma ed-btn" onClick={onNovo}>Novo reajuste</button>
        </div>
      </section>
    );
  }
  if (!lote) return <section className="card card-pad rj-andamento" aria-label="Andamento do reajuste"><Spinner /></section>;

  const p = lote.progresso;
  const pct = pctLote(p);
  return (
    <section className="card card-pad rj-andamento" aria-label="Andamento do reajuste">
      {lote.estado === 'em_andamento' && (
        <>
          <p className="rj-andamento-frase" role="status">
            {lote.parado ? 'Parado no meio' : 'Aplicando'}: {p ? `${p.feitos} de ${p.total}` : '…'} contrato(s)
            {p && p.recusados > 0 ? ` · ${p.recusados} não mudaram` : ''}
          </p>
          <div className="rj-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Andamento do reajuste">
            {/* largura calculada em tempo de execucao: unico style inline permitido (CONVENTIONS.md) */}
            <div className="rj-barra-preenche" style={{ width: `${pct}%` }} />
          </div>
          {lote.parado ? (
            <div className="aviso aviso-alerta rj-parado" role="alert">
              <span className="aviso-corpo">
                O servidor parou no meio deste reajuste (reiniciou). Retomar termina só o que faltou: nada é aplicado duas vezes.
              </span>
              <button type="button" className="acao-btn acao-btn--reversivel" onClick={onRetomar} disabled={retomando}>
                <FiPlay aria-hidden="true" /> {retomando ? 'Retomando…' : 'Retomar'}
              </button>
            </div>
          ) : <p className="cli-nota">Pode sair desta tela: o servidor continua. Volte por este mesmo endereço para ver o relatório.</p>}
        </>
      )}
      {lote.estado === 'erro' && (
        <>
          <div className="aviso aviso-erro" role="alert">
            <span className="aviso-corpo">O reajuste parou com erro{p ? ` depois de ${p.feitos} de ${p.total}` : ''}.<span className="aviso-detalhe">{lote.erro || ''}</span></span>
          </div>
          <div className="rj-acoes">
            {onTentar && <button type="button" className="acao-btn acao-btn--reversivel" onClick={onTentar}><FiRefreshCw aria-hidden="true" /> Tentar de novo (o que já foi feito não repete)</button>}
            <button type="button" className="btn btn-fantasma ed-btn" onClick={onNovo}>Novo reajuste</button>
          </div>
        </>
      )}
      {lote.estado === 'concluido' && lote.relatorio && (
        <>
          <Relatorio r={lote.relatorio} />
          <div className="rj-acoes"><button type="button" className="btn btn-fantasma ed-btn" onClick={onNovo}>Novo reajuste</button></div>
        </>
      )}
    </section>
  );
}
