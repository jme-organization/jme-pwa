// src/components/novoCliente/PassoConferir.jsx — passo ④ Conferir.
// Le tudo e mostra a previa do servidor (POST .../simular): o que vai ser
// criado, o que falta fazer no SGP, avisos e erros. Erro do servidor aponta
// para o campo e o passo ("Corrigir" leva la). O botao "Criar cliente" fica no
// rodape fixo, um so.
import React from 'react';
import { FiEdit2, FiArrowRight } from 'react-icons/fi';
import { Segmentado } from './Campos';
import { EscolherEquipe } from '../os/EscolherEquipe';
import {
  PASSOS, FORMAS_COBRANCA, formatarDocumento, formatarCep, formatarCelular, rotuloPlano, avisosDoSimular, contarAvancado, soDigitos,
} from '../../utils/novoCliente';
import { JANELAS, hojeBrt, somarDias } from '../../utils/os';

const SEM = '—';

function Bloco({ titulo, passo, onEditar, children }) {
  return (
    <section className="wiz-bloco" aria-label={titulo}>
      <div className="wiz-bloco-cab">
        <h3 className="wiz-bloco-titulo">{titulo}</h3>
        {onEditar && (
          <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={() => onEditar(passo)} aria-label={`Editar ${titulo}`}>
            <FiEdit2 aria-hidden="true" /> Editar
          </button>
        )}
      </div>
      <dl className="wiz-dl">{children}</dl>
    </section>
  );
}

const Linha = ({ rotulo, children }) => (
  <div className="wiz-dl-linha"><dt>{rotulo}</dt><dd>{children || SEM}</dd></div>
);

function enderecoEmLinha(e) {
  if (!e?.logradouro) return SEM;
  return `${e.logradouro}, ${e.numero || 'S/N'}${e.complemento ? ` ${e.complemento}` : ''} — ${e.bairro || ''}, ${e.cidade || ''}${e.uf ? `/${e.uf}` : ''} · CEP ${formatarCep(e.cep)}`;
}

const preenchidos = (passo, form) => {
  const n = contarAvancado(passo, form).preenchidos;
  return n ? <Linha rotulo="Avançado">{`${n} campo${n > 1 ? 's' : ''} preenchido${n > 1 ? 's' : ''}`}</Linha> : null;
};

function Previa({ simulacao }) {
  const previa = simulacao?.previa;
  if (!previa) return null;
  const contrato = previa.contrato || {};
  const aplicar = previa.rede?.aplicar_no_sgp;
  const cobranca = previa.cobranca;
  return (
    <section className="wiz-bloco" aria-label="O que vai acontecer">
      <div className="wiz-bloco-cab"><h3 className="wiz-bloco-titulo">O que vai acontecer</h3></div>
      <ul className="wiz-efeitos">
        <li>
          <strong>Contrato</strong> nasce <strong>{contrato.status === 'ativo' ? 'ativo' : 'novo, aguardando instalação'}</strong>
          {contrato.plano_nome ? `, plano ${contrato.plano_nome}` : ''}.
        </li>
        <li>
          <strong>Login</strong> <span className="wiz-mono">{previa.servico?.login || SEM}</span>
          {aplicar
            ? ' ainda não conecta: depois de criar, alguém faz o login no SGP pela tarefa "Aplicar no SGP" (à mão, sem boleto).'
            : ' será publicado pelo RADIUS próprio, quando ele existir.'}
        </li>
        <li>
          <strong>Cobrança</strong>{' '}
          {cobranca?.reaproveitada
            ? 'aponta para o registro que a pessoa já tem na lista de cobrança.'
            : cobranca
              ? (contrato.status === 'novo' ? 'entra na lista do painel bloqueada até a instalação: o bot só cobra depois.' : 'entra na lista do painel.')
              : 'fica fora do painel (só gerenciado).'}
        </li>
      </ul>
      {aplicar?.descricao && (
        <details className="wiz-detalhe">
          <summary>Ver a tarefa que vai para o SGP</summary>
          <p className="wiz-detalhe-texto">{aplicar.descricao}</p>
        </details>
      )}
    </section>
  );
}

function BlocoInstalacao({ instalacao, onMudar, erros, pessoas }) {
  const hoje = hojeBrt();
  return (
    <section className="wiz-bloco" aria-label="Instalação">
      <div className="wiz-bloco-cab"><h3 className="wiz-bloco-titulo">Ordem de serviço de instalação</h3></div>
      {erros?.geral && (
        <div className="aviso aviso-erro mb-2" role="alert">
          <span className="aviso-corpo">{erros.geral}</span>
        </div>
      )}
      <label className="marcavel wiz-marcavel">
        <input
          type="checkbox" id="nc-instalacao-ativo" checked={Boolean(instalacao?.ativo)}
          onChange={(e) => onMudar({ ativo: e.target.checked })}
        />
        Agendar instalação (gera a ocorrência e a OS de instalação ao criar)
      </label>
      {instalacao?.ativo && (
        <div className="mt-2">
          <EscolherEquipe
            pessoas={pessoas} valor={instalacao} onMudar={(eq) => onMudar(eq)}
            idBase="nc-inst" rotuloVazio="Sem técnico por enquanto" erro={erros?.tecnico || null}
          />
          <label className="marcavel wiz-marcavel">
            <input type="checkbox" checked={Boolean(instalacao.agendar)} onChange={(e) => onMudar({ agendar: e.target.checked })} />
            Marcar dia e janela agora
          </label>
          {instalacao.agendar && (
            <>
              <div className="wiz-grade">
                <div className="wiz-campo">
                  <label className="wiz-rotulo" htmlFor="nc-inst-data">Dia</label>
                  <input id="nc-inst-data" type="date" className="entrada" min={hoje} max={somarDias(hoje, 180)} value={instalacao.data}
                    onChange={(e) => onMudar({ data: e.target.value })} aria-invalid={erros?.data ? true : undefined} />
                  {erros?.data && <div className="wiz-erro">{erros.data}</div>}
                </div>
                {instalacao.janela === 'horario' && (
                  <div className="wiz-campo">
                    <label className="wiz-rotulo" htmlFor="nc-inst-hora">Hora</label>
                    <input id="nc-inst-hora" type="time" className="entrada" value={instalacao.hora}
                      onChange={(e) => onMudar({ hora: e.target.value })} aria-invalid={erros?.hora ? true : undefined} />
                    {erros?.hora && <div className="wiz-erro">{erros.hora}</div>}
                  </div>
                )}
              </div>
              <div className="wiz-campo">
                <span className="wiz-rotulo" id="nc-inst-janela-rotulo">Janela</span>
                <Segmentado rotuloId="nc-inst-janela-rotulo" opcoes={JANELAS} valor={instalacao.janela}
                  onEscolher={(v) => onMudar({ janela: v })} id="nc-inst-janela" />
              </div>
            </>
          )}
          <div className="wiz-campo">
            <label className="wiz-rotulo" htmlFor="nc-inst-desc">Observação para a visita (opcional)</label>
            <textarea id="nc-inst-desc" className="entrada" rows={2} maxLength={2000} value={instalacao.descricao}
              onChange={(e) => onMudar({ descricao: e.target.value })} placeholder="Ex.: combinar com o cliente antes de ir" />
          </div>
        </div>
      )}
    </section>
  );
}

export function PassoConferir({
  form, existente, listas, simulacao, erros, onEditar, onCorrigir, onTentar, podeInstalado = false,
  osLigada = false, instalacao = null, onMudarInstalacao = null, errosInstalacao = {}, pessoas = [],
}) {
  const q = form.quem;
  const o = form.onde;
  const p = form.plano;
  const plano = listas.planos.itens.find((x) => String(x.id) === String(p.plano_id));
  const pop = listas.pops.itens.find((x) => String(x.id) === String(o.pop_id));
  const base = listas.bases.itens.find((x) => String(x.id) === String(p.base_id));
  const forma = FORMAS_COBRANCA.find((f) => f.valor === p.forma_cobranca);
  const fones = [q.celular, q.celular2].map(soDigitos).filter(Boolean).map(formatarCelular).join(' · ');
  const avisos = avisosDoSimular(simulacao.dados?.avisos);

  return (
    <>
      {simulacao.estado === 'carregando' && (
        <div className="wiz-conferindo" role="status"><span className="spinner-botao" aria-hidden="true" /> <span>Conferindo com o servidor…</span></div>
      )}
      {simulacao.estado === 'erro' && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">Não consegui conferir com o servidor.<span className="aviso-detalhe">{simulacao.erro}</span></span>
          <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onTentar}>Tentar de novo</button>
        </div>
      )}

      {erros.length > 0 && (
        <div className="wiz-erros" role="alert">
          <div className="wiz-erros-titulo">Falta corrigir {erros.length === 1 ? '1 coisa' : `${erros.length} coisas`} antes de criar:</div>
          <ul>
            {erros.map((e, i) => (
              <li key={`${e.campo}-${i}`} className="wiz-erros-item">
                <span><strong>{PASSOS[e.passo]?.rotulo}:</strong> {e.mensagem}</span>
                {e.passo < 3 && (
                  <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={() => onCorrigir(e)}>
                    Corrigir <FiArrowRight aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {avisos.length > 0 && (
        <ul className="wiz-avisos">
          {avisos.map((a) => <li key={a} className="aviso aviso-alerta"><span className="aviso-corpo">{a}</span></li>)}
        </ul>
      )}

      <Bloco titulo="Quem" passo={0} onEditar={existente ? null : onEditar}>
        {existente ? (
          <Linha rotulo="Cliente">{`${existente.nome || 'Sem nome'} (já cadastrado)`}</Linha>
        ) : (
          <>
            <Linha rotulo={q.tipo === 'PJ' ? 'Razão social' : 'Nome'}>{q.nome.trim()}</Linha>
            <Linha rotulo={q.tipo === 'PJ' ? 'CNPJ' : 'CPF'}>{formatarDocumento(q.cpfcnpj)}</Linha>
            <Linha rotulo="Celular">{fones}</Linha>
            <Linha rotulo="E-mail">{q.email.trim()}</Linha>
            {preenchidos('quem', form)}
          </>
        )}
      </Bloco>

      <Bloco titulo="Onde" passo={1} onEditar={onEditar}>
        <Linha rotulo="Instalação">{enderecoEmLinha(o)}</Linha>
        <Linha rotulo="POP">{pop?.nome || o.pop_id}</Linha>
        {o.avancado.cobranca_diferente && <Linha rotulo="Cobrança">{enderecoEmLinha(o.avancado.cobranca)}</Linha>}
        {preenchidos('onde', form)}
      </Bloco>

      <Bloco titulo="Plano e rede" passo={2} onEditar={onEditar}>
        <Linha rotulo="Plano">{plano ? rotuloPlano(plano) : p.plano_id}</Linha>
        <Linha rotulo="Vencimento">{p.vencimento_dia ? `Dia ${p.vencimento_dia}` : ''}</Linha>
        <Linha rotulo="Forma">{forma?.rotulo}</Linha>
        <Linha rotulo="Cobrança">{p.cobrar_pelo_painel ? `Cobrado pelo painel${base ? ` · ${base.nome || `lista ${base.id}`}` : ''}` : 'Não cobrado (só gerenciado)'}</Linha>
        <Linha rotulo="Login PPPoE"><span className="wiz-mono">{p.login.trim() || simulacao.dados?.login?.sugestao}</span></Linha>
        {/* so quem pode mandar "instalado" ve; o corpo dos outros nao leva o campo */}
        {podeInstalado && p.instalado && <Linha rotulo="Instalação">Já instalado</Linha>}
        {preenchidos('plano', form)}
      </Bloco>

      <Previa simulacao={simulacao.dados} />

      {osLigada && !(podeInstalado && p.instalado) && instalacao && onMudarInstalacao && (
        <BlocoInstalacao instalacao={instalacao} onMudar={onMudarInstalacao} erros={errosInstalacao} pessoas={pessoas} />
      )}
    </>
  );
}
