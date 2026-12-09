// src/components/edicao/BlocosCliente.jsx — blocos do CLIENTE na aba Dados (fatia A3):
// Dados pessoais, Contatos e Endereco. Os tres gravam no mesmo registro
// (PATCH /api/cadastro/clientes/:id, `cliente.editar`) e dividem a `versao` dele.
import React, { useCallback } from 'react';
import { FiPlus, FiTrash2 } from 'react-icons/fi';
import { api } from '../../api/client';
import { useEdicaoBloco } from '../../hooks/useEdicaoBloco';
import {
  formDados, corpoDados, validarDados, linhasDados, AVANCADO_PF, AVANCADO_PJ, ROTULOS_DADOS,
  formContatos, corpoContatos, validarContatos, linhasContatos, contatoNovo, TIPOS_CONTATO, AVISOS_CONTATO, MAX_CONTATOS, ehEmail,
  formEndereco, enderecoDoForm, enderecoMudou, validarEndereco, linhasEndereco, regraBloco, mesclarEndereco,
} from '../../utils/edicaoCadastro';
import { escrever, ler, rotuloAvancado } from '../../utils/novoCliente';
import { avisar } from '../../utils/toast';
import { Campo, Segmentado, Avancado } from '../novoCliente/Campos';
import { BlocoEditavel, LinhasLeitura } from './BlocoEditavel';
import { CamposEndereco } from './CamposEndereco';

const enviarCliente = (id) => (corpo) => api.patch(`/api/cadastro/clientes/${encodeURIComponent(id)}`, corpo);

/** Liga a sessao do bloco ao cliente da ficha (`cad` = useCadastroFicha). */
function useSessaoCliente(cad, titulo, pecas) {
  const { cliente } = cad;
  const onSalvo = useCallback(() => { avisar(`${titulo}: salvo.`, 'ok'); cad.recarregar(); }, [cad, titulo]);
  const enviar = useCallback((corpo) => enviarCliente(cliente.id)(corpo), [cliente.id]);
  return useEdicaoBloco({
    registro: cliente, ...pecas, enviar, onSalvo, onAtual: cad.atualizarCliente, onRecarregar: cad.recarregar,
  });
}

// ── Dados pessoais ──

const TIPOS = [{ valor: 'PF', rotulo: 'Pessoa física' }, { valor: 'PJ', rotulo: 'Pessoa jurídica' }];

function FormDados({ sessao, acessoTotal }) {
  const f = sessao.form;
  const er = sessao.errosCampo;
  const mudar = (caminho) => (v) => sessao.mudarForm((x) => escrever(x, caminho, v));
  const avancado = f.tipo === 'PJ' ? AVANCADO_PJ : AVANCADO_PF;
  const preenchidos = avancado.filter((k) => String(ler(f, k) ?? '').trim()).length;
  const rotuloDe = (k) => ROTULOS_DADOS[k.replace('pj.', '')];
  return (
    <>
      <Campo campo="ed-dados.nome" rotulo="Nome" valor={f.nome} onMudar={mudar('nome')} erro={er.nome} autoComplete="name" />
      <div className="wiz-campo">
        <span className="wiz-rotulo" id="ed-dados-tipo-rotulo">Tipo</span>
        <Segmentado rotuloId="ed-dados-tipo-rotulo" opcoes={TIPOS} valor={f.tipo} onEscolher={mudar('tipo')} />
      </div>
      {acessoTotal ? (
        <Campo campo="ed-dados.cpfcnpj" rotulo={f.tipo === 'PJ' ? 'CNPJ' : 'CPF'} valor={f.cpfcnpj} onMudar={mudar('cpfcnpj')} erro={er.cpfcnpj}
          autoCapitalize="characters" dica="Trocar o documento confere se ele já existe em outro cadastro." />
      ) : (
        <div className="wiz-campo">
          <span className="wiz-rotulo">{f.tipo === 'PJ' ? 'CNPJ' : 'CPF'}</span>
          <p className="ed-fixo cli-mono">{f.cpfcnpj || '—'}</p>
          {er.cpfcnpj && <div className="wiz-erro">{er.cpfcnpj}</div>}
          <div className="wiz-dica">Trocar CPF/CNPJ é só para dono ou administrador.</div>
        </div>
      )}
      <Avancado id="ed-dados-avancado" contagem={{ total: avancado.length, preenchidos }} rotulo={rotuloAvancado} forcarAberto={avancado.some((k) => er[k])}>
        {avancado.map((k) => {
          if (k === 'observacao') {
            return (
              <Campo key={k} campo={`ed-dados.${k}`} rotulo={rotuloDe(k)} opcional erro={er[k]}>
                <textarea className="entrada" value={f.observacao} onChange={(e) => mudar('observacao')(e.target.value)} maxLength={500} rows={3} />
              </Campo>
            );
          }
          return (
            <Campo key={k} campo={`ed-dados.${k}`} rotulo={rotuloDe(k)} opcional valor={ler(f, k)} onMudar={mudar(k)} erro={er[k]}
              tipo={k === 'nascimento' ? 'date' : 'text'} inputMode={k === 'pj.responsavel_cpf' ? 'numeric' : undefined} />
          );
        })}
      </Avancado>
    </>
  );
}

const PECAS_DADOS = { formDe: formDados, linhas: linhasDados, validar: validarDados };

export function BlocoDados({ cad, pode, acessoTotal }) {
  const montar = useCallback((form, base) => corpoDados(form, base, { acessoTotal }), [acessoTotal]);
  const sessao = useSessaoCliente(cad, 'Dados pessoais', { ...PECAS_DADOS, montar });
  return (
    <BlocoEditavel
      id="ed-dados" titulo="Dados pessoais" sessao={sessao}
      regra={regraBloco('dados', { cliente: cad.cliente, pode })}
      leitura={<LinhasLeitura linhas={linhasDados(cad.cliente)} />}
      formulario={sessao.aberto && <FormDados sessao={sessao} acessoTotal={acessoTotal} />}
    />
  );
}

// ── Contatos ──

function FormContatos({ sessao }) {
  const lista = sessao.form;
  const er = sessao.errosCampo;
  const mudar = (i, k, v) => sessao.mudarForm((l) => l.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const marcar = (i, aviso, sim) => sessao.mudarForm((l) => l.map((c, j) => {
    if (j !== i) return c;
    const avisos = sim ? [...new Set([...c.avisos, aviso])] : c.avisos.filter((a) => a !== aviso);
    return { ...c, avisos };
  }));
  const tirar = (i) => sessao.mudarForm((l) => l.filter((_, j) => j !== i));
  return (
    <>
      <p className="cli-nota">Marque <strong>Cobrança</strong> nos telefones em que o bot pode cobrar: são eles que vão para a lista de cobrança.</p>
      {er.contatos && <div className="wiz-erro">{er.contatos}</div>}
      <ol className="ed-contatos">
        {lista.map((c, i) => {
          const avisos = ehEmail(c) ? AVISOS_CONTATO.filter((a) => a.valor !== 'cobranca') : AVISOS_CONTATO;
          const base = `ed-contato-${i}`;
          return (
            <li key={base} className="ed-contato">
              <fieldset className="ed-contato-campos">
                <legend className="ed-contato-legenda">Contato {i + 1}</legend>
                <div className="wiz-grade">
                  <Campo campo={`${base}.tipo`} rotulo="Tipo">
                    <select className="entrada" value={c.tipo} onChange={(e) => mudar(i, 'tipo', e.target.value)}>
                      {TIPOS_CONTATO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
                    </select>
                  </Campo>
                  <Campo campo={`${base}.valor`} rotulo={ehEmail(c) ? 'E-mail' : 'Número com DDD'} valor={c.valor}
                    onMudar={(v) => mudar(i, 'valor', v)} erro={er[`contatos.${i}.valor`]}
                    tipo={ehEmail(c) ? 'email' : 'tel'} inputMode={ehEmail(c) ? 'email' : 'tel'} />
                </div>
                <Campo campo={`${base}.nome`} rotulo="De quem é" opcional valor={c.nome} onMudar={(v) => mudar(i, 'nome', v)} erro={er[`contatos.${i}.nome`]} placeholder="ex.: filha, trabalho" />
                <div className="ed-avisos" role="group" aria-label={`Avisos do contato ${i + 1}`}>
                  {avisos.map((a) => (
                    <label key={a.valor} className="marcavel wiz-marcavel ed-aviso">
                      <input type="checkbox" checked={c.avisos.includes(a.valor)} onChange={(e) => marcar(i, a.valor, e.target.checked)} />
                      <span>{a.rotulo} <span className="ed-aviso-dica">· {a.dica}</span></span>
                    </label>
                  ))}
                </div>
                <button type="button" className="btn btn-fantasma ed-btn ed-tirar" onClick={() => tirar(i)}>
                  <FiTrash2 aria-hidden="true" /> Tirar contato {i + 1}
                </button>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {lista.length < MAX_CONTATOS && (
        <button type="button" className="btn btn-fantasma ed-btn ed-adicionar" onClick={() => sessao.mudarForm((l) => [...l, contatoNovo()])}>
          <FiPlus aria-hidden="true" /> Adicionar contato
        </button>
      )}
    </>
  );
}

// Contatos: no 409 versao recomeca da lista nova (juntar duas listas inventaria contato).
const PECAS_CONTATOS = { formDe: formContatos, linhas: linhasContatos, montar: corpoContatos, validar: (f) => validarContatos(f), descartarNoConflito: true };

export function BlocoContatos({ cad, pode }) {
  const sessao = useSessaoCliente(cad, 'Contatos', PECAS_CONTATOS);
  const linhas = linhasContatos(cad.cliente);
  return (
    <BlocoEditavel
      id="ed-contatos" titulo="Contatos" sessao={sessao}
      regra={regraBloco('contatos', { cliente: cad.cliente, pode })}
      leitura={(
        <>
          {linhas.length ? <LinhasLeitura linhas={linhas} /> : <p className="cli-indisponivel">Nenhum contato no cadastro.</p>}
          {cad.cliente?.contatos_lista_derivada && linhas.length > 0 && (
            <p className="cli-nota">Lista montada do cadastro antigo: ao salvar, cada contato passa a ter tipo e avisos próprios.</p>
          )}
        </>
      )}
      formulario={sessao.aberto && <FormContatos sessao={sessao} />}
    />
  );
}

// ── Endereco do cliente ──

const PECAS_ENDERECO = {
  formDe: (c) => formEndereco(c?.endereco),
  linhas: (c) => linhasEndereco(c?.endereco),
  montar: (form, base) => (enderecoMudou(form, base?.endereco) ? { endereco: enderecoDoForm(form) } : {}),
  validar: (form) => validarEndereco(form, 'endereco'),
  mesclar: mesclarEndereco, // o endereco inteiro e uma folha so no 409 (nunca misturado)
};

export function BlocoEndereco({ cad, pode }) {
  const sessao = useSessaoCliente(cad, 'Endereço', PECAS_ENDERECO);
  return (
    <BlocoEditavel
      id="ed-endereco" titulo="Endereço do cliente" sessao={sessao}
      regra={regraBloco('endereco', { cliente: cad.cliente, pode })}
      leitura={<LinhasLeitura linhas={linhasEndereco(cad.cliente?.endereco)} />}
      formulario={sessao.aberto && (
        <>
          <p className="cli-nota">Endereço de contato do cliente. O endereço onde a internet está instalada fica no bloco Contrato.</p>
          <CamposEndereco form={sessao.form} prefixo="endereco" idBase="ed-endereco" erros={sessao.errosCampo}
            onMudar={(k, v) => sessao.mudarForm((x) => ({ ...x, [k]: v }))} />
        </>
      )}
    />
  );
}
