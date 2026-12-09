// src/components/edicao/BlocoEditavel.jsx — a casca de um bloco editavel da ficha (fatia A3).
//
// arquitetura-visual 4.2: campo em leitura; "Editar" POR BLOCO, com Salvar/Cancelar
// do bloco. Aqui so a casca, igual para todos os blocos: titulo + "Editar",
// leitura, formulario, o 409 de versao ("alguem mudou"), o erro, a confirmacao
// dos telefones que saem da cobranca e o que a escrita fez (uma linha por efeito,
// nunca verde). Vocabulario: DESIGN.md, "Edicao por bloco na ficha (fatia A3)".
import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FiEdit2 } from 'react-icons/fi';
import { avisosDaEdicao } from '../../utils/edicaoCadastro';
import { formatarCelular } from '../../utils/novoCliente';
import { Folha } from '../cadastro/Folha';

const CLASSE_TOM = { info: 'aviso-info', alerta: 'aviso-alerta', erro: 'aviso-erro' };

/** Linhas de leitura (dl). `soPreenchidas` esconde o avancado vazio. */
export function LinhasLeitura({ linhas, soPreenchidas = true }) {
  const visiveis = linhas.filter((l) => !l.oculta && !(soPreenchidas && l.avancado && l.valor === '—'));
  return (
    <dl className="ed-dl">
      {visiveis.map((l) => (
        <div key={l.chave} className="ed-dl-linha">
          <dt>{l.rotulo}</dt>
          <dd className={[l.mono ? 'cli-mono' : '', l.din ? 'din' : ''].filter(Boolean).join(' ') || undefined}>
            {l.valor}
            {Array.isArray(l.avisos) && l.avisos.length > 0 && (
              <span className="ed-etiquetas">{l.avisos.map((a) => <span key={a} className="ed-etiqueta">{a}</span>)}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Avisos (o que a escrita fez, ou faria): uma linha .aviso por efeito. */
export function ListaAvisos({ avisos }) {
  if (!avisos.length) return null;
  return avisos.map((a, i) => (
    <div key={`${i}-${a.texto}`} className={`aviso ${CLASSE_TOM[a.tom] || 'aviso-info'}`}>
      <span className="aviso-corpo">
        {a.texto}
        {a.link && <Link className="cad-link" to={a.link}>{a.rotuloLink || 'Abrir'}</Link>}
      </span>
    </div>
  ));
}

function Resultado({ resposta, erroFora, onFechar, extra }) {
  const avisos = resposta ? avisosDaEdicao(resposta) : [];
  if (!avisos.length && !erroFora && !extra) return null;
  return (
    <div className="cad-resultado ed-resultado" role="status">
      {erroFora && <div className="aviso aviso-alerta"><span className="aviso-corpo">{erroFora.texto}</span></div>}
      <ListaAvisos avisos={avisos} />
      {extra}
      <button type="button" className="btn btn-fantasma cad-resultado-ok" onClick={onFechar}>Entendi</button>
    </div>
  );
}

// 409 versao. Juntado: cada mudanca do outro diz se ficou ("mantido"), se o seu
// vale (voce mexeu no mesmo campo) ou se sera removida (cobranca desligada).
// Descartado (contatos): recomecou da lista nova.
const MARCA = {
  mantido: ' · mantido',
  seu: ' · você também mudou: vale o seu',
  removido: ' · será removido (endereço de cobrança desligado)',
};

function Conflito({ conflito, onDescartar, onFechar }) {
  const dif = conflito.diferencas || [];
  return (
    <div className="aviso aviso-alerta ed-conflito" role="alert">
      <span className="aviso-corpo">
        {conflito.descartado
          ? 'Alguém mudou esta lista enquanto você editava. Para não apagar o que a outra pessoa fez, recomecei com a lista nova: refaça a sua mudança.'
          : 'Alguém mudou este registro enquanto você editava. Juntei as duas coisas:'}
        {dif.length > 0 ? (
          <ul className="ed-conflito-lista">
            {dif.map((d) => (
              <li key={d.campo || d.rotulo}>
                <strong>{d.rotulo}:</strong> {d.antes} → {d.agora}
                {!conflito.descartado && <span className="ed-conflito-marca">{MARCA[d.estado] || MARCA.seu}</span>}
              </li>
            ))}
          </ul>
        ) : <span className="aviso-detalhe">A mudança foi em outra parte do registro; nenhum campo deste bloco mudou.</span>}
        {conflito.aviso && <span className="aviso-detalhe ed-conflito-aviso">{conflito.aviso}</span>}
        {!conflito.descartado && (
          <span className="aviso-detalhe">O que só a outra pessoa mudou ficou como ela deixou; o que você mudou continua aqui. Confira e salve de novo.</span>
        )}
      </span>
      <div className="ed-conflito-acoes">
        {!conflito.descartado && <button type="button" className="btn btn-fantasma cad-btn" onClick={onDescartar}>Desistir da edição</button>}
        <button type="button" className="btn btn-fantasma cad-btn" onClick={onFechar}>Entendi</button>
      </div>
    </div>
  );
}

/** Confirmacao do 409 `confirmar_remocao_telefones`: reenvia com `remover_telefones`. */
function ConfirmarTelefones({ pedir, enviando, onConfirmar, onFechar }) {
  return (
    <Folha
      id="ed-telefones" titulo="Tirar telefones da cobrança?" ocupado={enviando} onFechar={onFechar}
      frase="Estes números estão na lista de cobrança e não vão mais receber cobrança do bot:"
    >
      <ul className="ed-telefones">
        {pedir.telefones.map((t) => <li key={t} className="cli-mono">{formatarCelular(t)}</li>)}
      </ul>
      <p className="cli-nota">Número que nunca veio deste cadastro fica na lista. Para manter algum destes, cancele e marque o aviso “Cobrança” nele.</p>
      <div className="acao-folha-pe">
        <button type="button" className="btn btn-fantasma acao-folha-cancelar" onClick={onFechar} disabled={enviando}>Voltar</button>
        <button type="button" className="acao-btn acao-btn--reversivel" onClick={onConfirmar} disabled={enviando}>
          {enviando ? 'Salvando…' : 'Tirar da cobrança e salvar'}
        </button>
      </div>
    </Folha>
  );
}

/**
 * props:
 *   titulo, regra { editavel, nota }, sessao (useEdicaoBloco)
 *   leitura       o bloco em leitura
 *   formulario    os campos (so com a sessao aberta)
 *   extraResultado conteudo a mais no resultado (ex.: botao do carne)
 *   rotuloSalvar  texto do botao (padrao "Salvar")
 *   onSalvar      o que o Salvar faz (padrao: sessao.salvar())
 *   semRodape     o formulario desenha os proprios botoes (financeiro: simular primeiro)
 */
export function BlocoEditavel({
  titulo, regra, sessao, leitura, formulario, extraResultado = null, rotuloSalvar = 'Salvar', onSalvar, semRodape = false, id,
}) {
  const editar = useRef(null);
  const corpo = useRef(null);
  const estavaAberto = useRef(false);

  // Abriu: o foco vai para o formulario (sem abrir o teclado do celular). Fechou: volta ao "Editar".
  useEffect(() => {
    if (sessao.aberto && !estavaAberto.current) corpo.current?.focus();
    if (!sessao.aberto && estavaAberto.current) editar.current?.focus();
    estavaAberto.current = sessao.aberto;
  }, [sessao.aberto]);

  const salvar = onSalvar || (() => sessao.salvar());
  const idTitulo = `${id}-titulo`;

  return (
    <section className="ed-bloco" aria-labelledby={idTitulo}>
      <div className="ed-bloco-cab">
        <h4 className="ed-bloco-titulo" id={idTitulo}>{titulo}</h4>
        {regra.editavel && !sessao.aberto && (
          <button ref={editar} type="button" className="btn btn-fantasma ed-editar" onClick={sessao.abrir} aria-label={`Editar ${titulo}`}>
            <FiEdit2 aria-hidden="true" /> Editar
          </button>
        )}
      </div>
      {regra.nota && <p className="cli-nota">{regra.nota}</p>}

      {!sessao.aberto && (
        <>
          {leitura}
          <Resultado
            key={sessao.resultado?.n || 0}
            resposta={sessao.resultado?.resposta}
            erroFora={sessao.erroFora}
            extra={sessao.resultado ? extraResultado : null}
            onFechar={sessao.fecharResultado}
          />
        </>
      )}

      {sessao.aberto && (
        <form
          ref={corpo} className="ed-form" tabIndex={-1} noValidate aria-label={`Editando ${titulo}`}
          data-edicao-aberta="true" aria-busy={sessao.enviando || undefined}
          onSubmit={(e) => { e.preventDefault(); if (!semRodape) salvar(); }}
        >
          {sessao.conflito && <Conflito conflito={sessao.conflito} onDescartar={sessao.cancelar} onFechar={sessao.fecharConflito} />}
          {/* Enviando: campos travados (o 409 junta com o formulario de agora, sem corrida). */}
          <fieldset className="ed-campos" disabled={sessao.enviando}>{formulario}</fieldset>
          {sessao.erro && (
            <div className={`aviso ${sessao.erro.tipo === 'rede' || sessao.erro.tipo === 'duplicado' ? 'aviso-alerta' : 'aviso-erro'}`} role="alert">
              <span className="aviso-corpo">{sessao.erro.texto}</span>
            </div>
          )}
          {!semRodape && (
            <div className="ed-pe">
              <button type="button" className="btn btn-fantasma ed-btn" onClick={sessao.cancelar} disabled={sessao.enviando}>Cancelar</button>
              <button type="submit" className="btn btn-primario ed-btn" disabled={sessao.enviando}>
                {sessao.enviando ? 'Salvando…' : rotuloSalvar}
              </button>
            </div>
          )}
        </form>
      )}

      {sessao.pedir?.tipo === 'telefones' && (
        <ConfirmarTelefones
          pedir={sessao.pedir} enviando={sessao.enviando} onFechar={sessao.fecharPedido}
          onConfirmar={() => sessao.salvar({ remover_telefones: sessao.pedir.telefones })}
        />
      )}
    </section>
  );
}
