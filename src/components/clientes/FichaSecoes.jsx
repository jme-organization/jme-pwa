// src/components/clientes/FichaSecoes.jsx — o conteudo de cada aba da ficha (so leitura).
// Cada secao mostra o que o /api/gestao/cliente/:id entregou e, quando a fonte
// esta fora (SGP, OLT, copia), diz o motivo em vez de ficar em branco.
import React from 'react';
import { FiExternalLink } from 'react-icons/fi';
import { Sinal } from '../fttx/sinal';
import { fmtMoeda } from '../../utils/formatadores';
import { SEM_DADO, horaDaFoto, fmtNumero } from '../../utils/painel';
import {
  fmtEndereco, statusTitulo, valorTitulo, linkTitulo, fmtDiaIso, textoMotivo,
  camposExtras, rotuloCampo, telefonesDe, proximoBoleto, lerUltimaQueda,
} from '../../utils/clientes';
import { quedaDaColeta, semQuedaRegistrada, horaBRT, fmtDuracao } from '../../utils/rede';
import { BadgeStatus, Cobranca, EstadoConexao } from './ListaClientes';
import { HistoricoSinal } from './HistoricoSinal';

const ou = (v) => (v === null || v === undefined || String(v).trim() === '' ? SEM_DADO : v);

export function Secao({ titulo, children, nota }) {
  return (
    <section className="cli-secao" aria-label={titulo}>
      <h3 className="cli-secao-titulo">{titulo}</h3>
      {nota && <p className="cli-nota">{nota}</p>}
      {children}
    </section>
  );
}

function Campos({ pares }) {
  return (
    <dl className="cli-campos">
      {pares.map(([rotulo, valor]) => (
        <div key={rotulo} className="cli-campo">
          <dt>{rotulo}</dt>
          <dd>{valor === null || valor === undefined || valor === '' ? SEM_DADO : valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function Extras({ titulo, obj, mostrados }) {
  const pares = camposExtras(obj, mostrados);
  if (!pares.length) return null;
  return (
    <details className="cli-extras">
      <summary>{titulo} ({pares.length})</summary>
      <Campos pares={pares.map(([k, v]) => [rotuloCampo(k), v])} />
    </details>
  );
}

const Indisponivel = ({ motivo }) => <p className="cli-indisponivel">{textoMotivo(motivo)}</p>;

// Um cartao de situacao do Resumo: rotulo, o valor grande e uma linha de apoio.
function CartaoSituacao({ rotulo, children, apoio }) {
  return (
    <div className="cli-cartao-sit">
      <span className="cli-cartao-sit-rotulo">{rotulo}</span>
      <span className="cli-cartao-sit-valor">{children}</span>
      {apoio && <span className="cli-cartao-sit-apoio">{apoio}</span>}
    </div>
  );
}

function ProximoBoleto({ financeiro }) {
  if (!financeiro?.disponivel) {
    return <CartaoSituacao rotulo="Próximo boleto" apoio={textoMotivo(financeiro?.motivo)}>{SEM_DADO}</CartaoSituacao>;
  }
  const t = proximoBoleto(financeiro);
  const resumo = financeiro.resumo_abertos;
  if (!t) return <CartaoSituacao rotulo="Próximo boleto" apoio="Ao vivo do SGP.">Nada em aberto</CartaoSituacao>;
  const st = statusTitulo(t);
  const valor = valorTitulo(t);
  return (
    <CartaoSituacao
      rotulo="Próximo boleto"
      apoio={resumo ? `${resumo.vencidos ? `${resumo.vencidos} vencido(s)` : 'nenhum vencido'} · ${fmtMoeda(resumo.total)} em aberto` : 'Ao vivo do SGP.'}
    >
      {fmtDiaIso(t.dataVencimento)}
      {valor !== null && <span className="cli-cartao-sit-extra">{fmtMoeda(valor)}</span>}
      <span className={`badge ${st.classe}`}>{st.rotulo}</span>
    </CartaoSituacao>
  );
}

function SinalResumo({ ficha }) {
  const { tipo, onu, onu_sgp: sgp } = ficha;
  if (tipo !== 'fibra') {
    return <CartaoSituacao rotulo="Sinal da ONU" apoio={tipo === 'cabo' ? 'Cliente de cabo: não tem ONU.' : 'Tipo de acesso sem dado.'}>{SEM_DADO}</CartaoSituacao>;
  }
  const aoVivo = onu?.disponivel && onu.sinal?.rxDbm !== null && onu.sinal?.rxDbm !== undefined;
  const rx = aoVivo ? onu.sinal.rxDbm : sgp?.info_rx;
  let apoio = 'Lido agora na OLT.';
  if (!aoVivo) apoio = sgp ? `Da cópia do SGP. ${textoMotivo(onu?.motivo)}` : textoMotivo(onu?.motivo);
  return <CartaoSituacao rotulo="Sinal da ONU" apoio={apoio}><Sinal rx={rx} /></CartaoSituacao>;
}

// Frase de origem da conexao: ao vivo (5 em 5 min) ou copia de ate 24h.
function notaConexao(conexao) {
  if (!conexao?.disponivel) return textoMotivo(conexao?.motivo);
  const hora = horaDaFoto(conexao.atualizado_em);
  if (conexao.origem === 'ao_vivo') return `Ao vivo, leitura de 5 em 5 min${hora ? ` (última ${hora})` : ''}.`;
  return `Dado de até 24h${hora ? `, atualizado ${hora}` : ''}. Não é tempo real.`;
}

/** Aba Resumo: 4 cartoes de situacao. Nenhum formulario. */
export function AbaResumo({ ficha, acao }) {
  const contrato = ficha.contrato || {};
  const { conexao } = ficha;
  return (
    <Secao titulo="Situação">
      <div className="cli-resumo">
        <CartaoSituacao rotulo="Status do contrato" apoio={contrato.vencimento ? `Vence todo dia ${contrato.vencimento}` : null}>
          <BadgeStatus status={contrato.status} />
          <Cobranca cobrado={ficha.cobrado_pelo_painel} />
        </CartaoSituacao>
        <CartaoSituacao rotulo="Conexão" apoio={notaConexao(conexao)}>
          <EstadoConexao conexao={conexao} comVisto />
        </CartaoSituacao>
        <SinalResumo ficha={ficha} />
        <ProximoBoleto financeiro={ficha.financeiro} />
      </div>
      {acao}
    </Secao>
  );
}

export function SecaoContato({ ficha }) {
  const cliente = ficha.cliente || {};
  const endereco = ficha.contrato?.endereco || cliente.endereco;
  const telefones = telefonesDe(cliente);
  return (
    <Secao titulo="Contato e endereço">
      <Campos pares={[
        ['CPF/CNPJ', ou(cliente.cpfcnpj)],
        ['Telefone', telefones.length ? telefones.join(' · ') : SEM_DADO],
        ['E-mail', ou(cliente.email)],
        ['Endereço', fmtEndereco(endereco)],
      ]} />
      <Extras titulo="Mais do endereço" obj={endereco} mostrados={['logradouro', 'numero', 'bairro']} />
      <Extras
        titulo="Todos os campos do cadastro"
        obj={cliente}
        mostrados={['cpfcnpj', 'email', 'endereco', 'nome', 'telefones', 'contatos', 'celular', 'telefone']}
      />
    </Secao>
  );
}

export function SecaoContrato({ ficha }) {
  const c = ficha.contrato || {};
  const { tipo } = ficha;
  const outros = ficha.outros_contratos || [];
  const logins = Array.isArray(c.logins) ? c.logins : [];
  return (
    <Secao titulo="Contrato e plano">
      <Campos pares={[
        ['Contrato', ou(c.id)],
        ['Status', <BadgeStatus key="s" status={c.status} />],
        ['Plano', ou(c.plano)],
        ['Tipo', tipo === 'fibra' ? 'Fibra' : tipo === 'cabo' ? 'Cabo' : SEM_DADO],
        ['Login PPPoE', logins.length ? logins.join(', ') : SEM_DADO],
        ['Vencimento', c.vencimento ? `dia ${c.vencimento}` : SEM_DADO],
        ['POP', ou(c.pop)],
        ['Cobrança', <Cobranca key="c" cobrado={ficha.cobrado_pelo_painel} />],
      ]} />
      <h4 className="cli-sub">Outros contratos deste cliente</h4>
      {outros.length > 0
        ? <p className="cli-indisponivel">{fmtNumero(outros.length)} além deste: {outros.join(', ')}.</p>
        : <p className="cli-indisponivel">Nenhum outro contrato no SGP.</p>}
      <Extras
        titulo="Todos os campos do contrato"
        obj={c}
        mostrados={['id', 'plano', 'login', 'logins', 'status', 'pop', 'vencimento', 'endereco', 'cobrado_pelo_painel']}
      />
    </Secao>
  );
}

// Ultima queda. Com a coleta ligada vem `{ caiu_em, voltou_em, duracao_min,
// em_massa }`; `null` = nenhuma queda registrada. Sem o campo (coleta
// desligada), a tela diz que o dado nao existe ainda.
function UltimaQueda({ conexao }) {
  const viva = quedaDaColeta(conexao);
  if (viva) {
    return (
      <Campos pares={[
        ['Última queda', horaDaFoto(viva.caiu) || SEM_DADO],
        ['Voltou', viva.voltou ? `${horaBRT(viva.voltou)} · ${fmtDuracao(viva.duracaoMin)} fora` : <span key="f" className="cli-con cli-con--off"><span className="cli-con-ponto" aria-hidden="true" />Ainda fora</span>],
        ['Tipo', viva.emMassa
          ? <span key="m" className="badge badge-queda">em massa</span>
          : 'Só este cliente'],
      ]} />
    );
  }
  if (semQuedaRegistrada(conexao)) return <p className="cli-indisponivel">Nenhuma queda registrada deste cliente.</p>;
  const q = lerUltimaQueda(conexao);
  if (!q) return <p className="cli-indisponivel">Última queda: sem dado ainda (chega com o histórico de conexão).</p>;
  return (
    <Campos pares={[
      ['Última queda', q.quando ? horaDaFoto(q.quando) : SEM_DADO],
      ['Motivo', q.motivo || SEM_DADO],
    ]} />
  );
}

export function SecaoConexao({ conexao }) {
  if (!conexao?.disponivel) {
    return (
      <Secao titulo="Conexão">
        <Indisponivel motivo={conexao?.motivo} />
        <UltimaQueda conexao={conexao} />
      </Secao>
    );
  }
  return (
    <Secao titulo="Conexão" nota={notaConexao(conexao)}>
      <p className="cli-conexao">
        <EstadoConexao conexao={conexao} comVisto />
        <span>{conexao.conectado ? 'Com sessão PPPoE aberta' : 'Sem sessão PPPoE aberta'}</span>
      </p>
      <h4 className="cli-sub">Histórico</h4>
      <UltimaQueda conexao={conexao} />
    </Secao>
  );
}

export function SecaoOnu({ ficha, id }) {
  const { tipo, onu, onu_sgp: sgp } = ficha;
  if (tipo !== 'fibra') {
    return <Secao titulo="ONU"><p className="cli-indisponivel">Cliente de cabo: não tem ONU.</p></Secao>;
  }
  return (
    <Secao titulo="ONU">
      {onu?.disponivel ? (
        <>
          <Campos pares={[
            ['Estado na OLT', ou(onu.estado)],
            ['Sinal Rx', <Sinal key="rx" rx={onu.sinal?.rxDbm} />],
            ['Sinal Tx', <Sinal key="tx" rx={onu.sinal?.txDbm} />],
          ]} />
          {onu.diagnostico?.explicacao && (
            <p className="cli-diagnostico">
              {onu.diagnostico.explicacao}
              {onu.diagnostico.acao && <span className="cli-nota">{onu.diagnostico.acao}</span>}
            </p>
          )}
        </>
      ) : (
        <Indisponivel motivo={onu?.motivo} />
      )}
      <h4 className="cli-sub">Histórico de sinal (7 dias)</h4>
      <HistoricoSinal id={id} />
      {sgp && (
        <>
          <h4 className="cli-sub">Cadastro no SGP</h4>
          <Campos pares={[
            ['OLT', ou(sgp.olt_name)],
            ['Slot / PON', [sgp.slot, sgp.pon].filter(v => v !== null && v !== undefined).join(' / ') || SEM_DADO],
            ['Serial', ou(sgp.phy_addr)],
            ['Sinal na cópia', <Sinal key="info" rx={sgp.info_rx} />],
          ]} />
          <Extras titulo="Todos os campos da ONU" obj={sgp} mostrados={['olt_name', 'slot', 'pon', 'phy_addr', 'info_rx']} />
        </>
      )}
    </Secao>
  );
}

export function SecaoBoletos({ financeiro }) {
  if (!financeiro?.disponivel) {
    return <Secao titulo="Boletos"><Indisponivel motivo={financeiro?.motivo} /></Secao>;
  }
  const titulos = Array.isArray(financeiro.titulos) ? financeiro.titulos : [];
  const total = financeiro.total_titulos ?? titulos.length;
  return (
    <Secao
      titulo="Boletos"
      nota={`Ao vivo do SGP. ${titulos.length < total ? `Mostrando ${titulos.length} de ${total}, do mais novo ao mais antigo.` : `${fmtNumero(total)} no total.`}`}
    >
      {titulos.length === 0 ? (
        <p className="cli-indisponivel">Nenhum boleto deste contrato no SGP.</p>
      ) : (
        <div className="tabela-scroll">
          <table className="tabela cli-boletos">
            <thead>
              <tr><th>Vencimento</th><th className="td-fim">Valor</th><th>Status</th><th>Boleto</th></tr>
            </thead>
            <tbody>
              {titulos.map((t, i) => {
                const st = statusTitulo(t);
                const link = linkTitulo(t);
                return (
                  <tr key={t.id || `${t.dataVencimento}-${i}`}>
                    <td>{fmtDiaIso(t.dataVencimento)}</td>
                    <td className="td-fim">{fmtMoeda(valorTitulo(t))}</td>
                    <td><span className={`badge ${st.classe}`}>{st.rotulo}</span></td>
                    <td>
                      {link ? (
                        <a className="cli-link" href={link} target="_blank" rel="noopener noreferrer">
                          Abrir <FiExternalLink aria-hidden="true" />
                        </a>
                      ) : <span className="td-muted">{SEM_DADO}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Secao>
  );
}
