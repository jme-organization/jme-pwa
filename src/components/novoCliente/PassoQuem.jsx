// src/components/novoCliente/PassoQuem.jsx — passo ① Quem.
// CPF/CNPJ e conferido ao sair do campo (GET /api/cadastro/clientes/verificar):
// ja existe = painel com "Novo contrato para este cliente" (troca o wizard para
// POST /api/cadastro/clientes/:id/contratos e pula este passo).
import React from 'react';
import { FiUserCheck } from 'react-icons/fi';
import { Campo, Segmentado, Avancado } from './Campos';
import { contarAvancado, rotuloAvancado, formatarDocumento, camposAvancados, FRASE_BLOQUEADO } from '../../utils/novoCliente';

const TIPOS = [{ valor: 'PF', rotulo: 'Pessoa física' }, { valor: 'PJ', rotulo: 'Empresa (PJ)' }];

function statusDoc(v) {
  if (!v) return undefined;
  if (v.estado === 'conferindo') return { tom: 'neutro', texto: 'Conferindo se já existe cadastro…' };
  // Lista negra sem cadastro nenhum: "livre" mentiria (o erro do campo diz o porque).
  if (v.estado === 'livre' && v.bloqueado) return { tom: 'alerta', texto: 'Bloqueado para cadastro novo.' };
  if (v.estado === 'livre') return { tom: 'ok', texto: '✓ Nenhum cadastro com este documento.' };
  if (v.estado === 'erro') return { tom: 'neutro', texto: 'Não consegui conferir agora. A conferência roda de novo no último passo.' };
  return undefined;
}

function Existentes({ verificacao, onUsar }) {
  const lista = verificacao.existentes || [];
  return (
    <div className="wiz-dup" role="region" aria-label="Cadastro já existente">
      <p className="wiz-dup-frase">
        {verificacao.bloqueado
          ? FRASE_BLOQUEADO
          : 'Já existe cadastro com este documento. Faça um contrato novo para a pessoa em vez de cadastrá-la de novo.'}
      </p>
      <ul className="wiz-dup-lista">
        {lista.map((e, i) => (
          <li key={e.cliente_id || e.sgp_cliente_id || i} className="wiz-dup-item">
            <div className="wiz-dup-nome">{e.nome || 'Sem nome no cadastro'}</div>
            <div className="wiz-dica">
              {e.onde === 'copia_sgp' ? 'Só na cópia do SGP (ainda não importado)' : 'No nosso cadastro'}
              {e.bloqueado_cadastro ? ' · bloqueado' : ''}
            </div>
            {e.cliente_id && !e.bloqueado_cadastro && (
              <button type="button" className="btn btn-primario wiz-btn" onClick={() => onUsar(e)}>
                <FiUserCheck aria-hidden="true" /> Novo contrato para este cliente
              </button>
            )}
            {!e.cliente_id && (
              <div className="wiz-dica">Para fazer contrato novo, ele precisa estar no nosso cadastro (a importação traz na próxima rodada).</div>
            )}
          </li>
        ))}
      </ul>
      {verificacao.ocultos > 0 && (
        <p className="wiz-dica">Mais {verificacao.ocultos} cadastro(s) com este documento em POP fora do seu acesso.</p>
      )}
    </div>
  );
}

export function PassoQuem({ form, set, erros, existente, onSairExistente, verificacao, onVerificar, onUsarExistente }) {
  if (existente) {
    return (
      <div className="wiz-existente">
        <div className="wiz-existente-rotulo">Contrato novo para</div>
        <div className="wiz-existente-nome">{existente.nome || 'Cliente sem nome'}</div>
        {existente.cpfcnpj && <div className="wiz-dica">{formatarDocumento(existente.cpfcnpj)}</div>}
        <p className="wiz-dica">Os dados da pessoa ficam como estão. Os próximos passos são só do contrato novo.</p>
        <button type="button" className="btn btn-fantasma wiz-btn wiz-btn-borda" onClick={onSairExistente}>Cadastrar outra pessoa</button>
      </div>
    );
  }

  const q = form.quem;
  const av = q.avancado;
  const pj = q.tipo === 'PJ';
  const contagem = contarAvancado('quem', form);
  const erroAvancado = camposAvancados('quem', form).some((c) => erros[c]);
  const campoAv = (k, rotulo, extra = {}) => (
    <Campo key={k} campo={`quem.avancado.${k}`} rotulo={rotulo} opcional valor={av[k]} onMudar={(v) => set(`quem.avancado.${k}`, v)} erro={erros[`quem.avancado.${k}`]} {...extra} />
  );

  return (
    <>
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="nc-quem-tipo-rotulo">Tipo</span>
        <Segmentado rotuloId="nc-quem-tipo-rotulo" opcoes={TIPOS} valor={q.tipo} onEscolher={(v) => set('quem.tipo', v)} id="nc-quem-tipo" obrigatorio />
      </div>
      <Campo campo="quem.nome" rotulo={pj ? 'Razão social' : 'Nome completo'} valor={q.nome} onMudar={(v) => set('quem.nome', v)} erro={erros['quem.nome']} autoComplete="name" maxLength={120} />
      <Campo
        campo="quem.cpfcnpj"
        rotulo={pj ? 'CNPJ' : 'CPF'}
        valor={q.cpfcnpj}
        onMudar={(v) => set('quem.cpfcnpj', pj ? v.toUpperCase() : v)}
        onBlur={onVerificar}
        erro={erros['quem.cpfcnpj']}
        inputMode={pj ? 'text' : 'numeric'}
        autoCapitalize={pj ? 'characters' : undefined}
        dica={pj ? 'O CNPJ novo da Receita pode ter letras nos 12 primeiros caracteres.' : undefined}
        placeholder={pj ? '00.000.000/0000-00' : '000.000.000-00'}
        maxLength={18}
        status={statusDoc(verificacao)}
      />
      {verificacao?.estado === 'existe' && <Existentes verificacao={verificacao} onUsar={onUsarExistente} />}
      <div className="wiz-grade">
        <Campo campo="quem.celular" rotulo="Celular (WhatsApp)" tipo="tel" valor={q.celular} onMudar={(v) => set('quem.celular', v)} erro={erros['quem.celular']} inputMode="tel" autoComplete="tel" placeholder="(81) 99999-0000" />
        <Campo campo="quem.celular2" rotulo="Outro celular" opcional tipo="tel" valor={q.celular2} onMudar={(v) => set('quem.celular2', v)} erro={erros['quem.celular2']} inputMode="tel" />
      </div>
      <Campo campo="quem.email" rotulo="E-mail" opcional tipo="email" valor={q.email} onMudar={(v) => set('quem.email', v)} erro={erros['quem.email']} autoComplete="email" />

      <Avancado contagem={contagem} rotulo={rotuloAvancado} forcarAberto={erroAvancado} id="nc-av-quem">
        {pj ? (
          <>
            {campoAv('nome_fantasia', 'Nome fantasia')}
            <div className="wiz-grade">
              {campoAv('responsavel_nome', 'Responsável')}
              {campoAv('responsavel_cpf', 'CPF do responsável', { inputMode: 'numeric' })}
            </div>
            <div className="wiz-grade">
              {campoAv('inscricao_estadual', 'Inscrição estadual')}
              {campoAv('inscricao_municipal', 'Inscrição municipal')}
            </div>
          </>
        ) : (
          <>
            <div className="wiz-grade">
              {campoAv('nascimento', 'Nascimento', { tipo: 'date' })}
              {campoAv('nome_social', 'Nome social')}
            </div>
            <div className="wiz-grade">
              {campoAv('rg', 'RG')}
              {campoAv('rg_emissor', 'Órgão emissor')}
            </div>
            <div className="wiz-grade">
              {campoAv('sexo', 'Sexo')}
              {campoAv('estado_civil', 'Estado civil')}
            </div>
            {campoAv('mae', 'Nome da mãe')}
            {campoAv('pai', 'Nome do pai')}
            <div className="wiz-grade">
              {campoAv('profissao', 'Profissão')}
              {campoAv('nacionalidade', 'Nacionalidade')}
            </div>
            {campoAv('naturalidade', 'Naturalidade')}
          </>
        )}
        <Campo campo="quem.avancado.observacao" rotulo="Observação" opcional erro={erros['quem.avancado.observacao']}>
          <textarea className="entrada" value={av.observacao} maxLength={500} onChange={(e) => set('quem.avancado.observacao', e.target.value)} />
        </Campo>
      </Avancado>
    </>
  );
}
