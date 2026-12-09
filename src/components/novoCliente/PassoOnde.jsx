// src/components/novoCliente/PassoOnde.jsx — passo ② Onde.
// CEP preenche rua, bairro, cidade e UF pelo ViaCEP. Falhou (rede, CEP que nao
// existe, servico fora)? A pessoa digita: o endereco nunca depende do ViaCEP.
import React, { useEffect, useRef, useState } from 'react';
import { Campo, Avancado, idCampo } from './Campos';
import {
  contarAvancado, rotuloAvancado, camposAvancados, formatarCep, soDigitos, enderecoDoViaCep,
} from '../../utils/novoCliente';

const TIMEOUT_CEP_MS = 6000;

/** GET no ViaCEP. Devolve { estado: 'ok', endereco } | { estado: 'nao_achou' | 'falhou' }. */
export async function buscarCep(cep, fazerFetch = fetch) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_CEP_MS);
  try {
    const r = await fazerFetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controle.signal });
    if (!r.ok) return { estado: r.status === 400 ? 'nao_achou' : 'falhou' };
    const endereco = enderecoDoViaCep(await r.json());
    return endereco ? { estado: 'ok', endereco } : { estado: 'nao_achou' };
  } catch (_) {
    return { estado: 'falhou' };
  } finally {
    clearTimeout(timer);
  }
}

const TEXTO_CEP = {
  buscando: { tom: 'neutro', texto: 'Buscando o endereço…' },
  ok: { tom: 'ok', texto: '✓ Endereço preenchido pelo CEP. Confira e diga o número.' },
  mantido: { tom: 'ok', texto: '✓ CEP encontrado. O que já estava digitado foi mantido.' },
  nao_achou: { tom: 'alerta', texto: 'CEP não encontrado: preencha o endereço à mão.' },
  falhou: { tom: 'alerta', texto: 'Não consegui buscar o CEP agora: preencha o endereço à mão.' },
};

function Endereco({ base, valores, set, erros, aoCep, cepStatus }) {
  const c = (k) => `${base}.${k}`;
  return (
    <>
      <Campo
        campo={c('cep')} rotulo="CEP" valor={formatarCep(valores.cep)} onMudar={(v) => set(c('cep'), soDigitos(v).slice(0, 8))}
        onBlur={aoCep} erro={erros[c('cep')]} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
        status={cepStatus ? TEXTO_CEP[cepStatus] : undefined}
      />
      <Campo campo={c('logradouro')} rotulo="Rua" valor={valores.logradouro} onMudar={(v) => set(c('logradouro'), v)} erro={erros[c('logradouro')]} autoComplete="address-line1" maxLength={120} />
      <div className="wiz-grade">
        <Campo campo={c('numero')} rotulo="Número" valor={valores.numero} onMudar={(v) => set(c('numero'), v)} erro={erros[c('numero')]} dica="Sem número? Deixe vazio (vira S/N)." maxLength={10} />
        <Campo campo={c('complemento')} rotulo="Complemento" opcional valor={valores.complemento} onMudar={(v) => set(c('complemento'), v)} erro={erros[c('complemento')]} maxLength={60} />
      </div>
      <Campo campo={c('bairro')} rotulo="Bairro" valor={valores.bairro} onMudar={(v) => set(c('bairro'), v)} erro={erros[c('bairro')]} maxLength={60} />
      <div className="wiz-grade wiz-grade--cidade">
        <Campo campo={c('cidade')} rotulo="Cidade" valor={valores.cidade} onMudar={(v) => set(c('cidade'), v)} erro={erros[c('cidade')]} maxLength={60} />
        <Campo campo={c('uf')} rotulo="UF" valor={valores.uf} onMudar={(v) => set(c('uf'), v.toUpperCase().slice(0, 2))} erro={erros[c('uf')]} maxLength={2} />
      </div>
    </>
  );
}

/**
 * CEP com 8 digitos ao sair do campo: busca e preenche SO o que esta vazio
 * (o que a pessoa digitou nunca e sobrescrito). Uma busca por CEP; se nao deu
 * certo, o mesmo CEP pode ser buscado de novo. Resposta de um CEP que ja nao
 * esta no campo (ou com o passo fechado) e descartada.
 */
export function useCep(base, valores, setVarios) {
  const [status, setStatus] = useState(null);
  const ultimo = useRef(null);
  const atuais = useRef(valores);
  atuais.current = valores;
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  const aoCep = async () => {
    const cep = soDigitos(valores.cep);
    if (cep.length !== 8 || cep === ultimo.current) return;
    ultimo.current = cep;
    setStatus('buscando');
    const r = await buscarCep(cep);
    if (!montado.current) return;
    if (soDigitos(atuais.current.cep) !== cep) {
      // A pessoa trocou o CEP enquanto buscava: esta resposta nao vale.
      // So mexe no status se nenhuma busca mais nova comecou (ela e dona dele agora).
      if (ultimo.current === cep) {
        ultimo.current = null;
        setStatus(null);
      }
      return;
    }
    if (r.estado !== 'ok') {
      ultimo.current = null; // deixa tentar de novo
      setStatus(r.estado);
      return;
    }
    const vazio = (k) => !String(atuais.current[k] ?? '').trim();
    const mudancas = {};
    for (const [k, v] of Object.entries(r.endereco)) if (v && vazio(k)) mudancas[`${base}.${k}`] = v;
    setStatus(Object.keys(mudancas).length ? 'ok' : 'mantido');
    if (Object.keys(mudancas).length) setVarios(mudancas);
    // O CEP nao traz numero: o foco vai para ele, se estiver vazio.
    if (vazio('numero')) document.getElementById(idCampo(`${base}.numero`))?.focus();
  };
  return { status, aoCep };
}

export function PassoOnde({ form, set, setVarios, erros, pops }) {
  const o = form.onde;
  const av = o.avancado;
  const cep = useCep('onde', o, setVarios);
  const cepCobranca = useCep('onde.avancado.cobranca', av.cobranca, setVarios);
  const contagem = contarAvancado('onde', form);
  const erroAvancado = camposAvancados('onde', form).some((c) => erros[c]) || Object.keys(erros).some((c) => c.startsWith('onde.avancado.'));

  return (
    <>
      <Endereco base="onde" valores={o} set={set} erros={erros} aoCep={cep.aoCep} cepStatus={cep.status} />

      <Campo campo="onde.pop_id" rotulo="POP" erro={erros['onde.pop_id']} dica="Vem do POP escolhido no topo; troque se o cliente for de outro.">
        <select className={`entrada ${erros['onde.pop_id'] ? 'entrada--erro' : ''}`.trim()} value={o.pop_id} onChange={(e) => set('onde.pop_id', e.target.value)} disabled={pops.estado !== 'ok'}>
          <option value="">{pops.estado === 'carregando' ? 'Carregando POPs…' : 'Escolha o POP'}</option>
          {pops.itens.map((p) => <option key={p.id} value={String(p.id)}>{p.nome || p.id}</option>)}
        </select>
      </Campo>
      {(pops.estado === 'erro' || pops.estado === 'sem_acesso') && (
        <div className="aviso aviso-erro mb-3">
          <span className="aviso-corpo">
            {pops.estado === 'sem_acesso' ? 'A lista de POPs não está no seu acesso.' : 'Não consegui carregar os POPs.'}
          </span>
          {pops.estado === 'erro' && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={pops.tentar}>Tentar de novo</button>}
        </div>
      )}

      <Avancado contagem={contagem} rotulo={rotuloAvancado} forcarAberto={erroAvancado} id="nc-av-onde">
        <Campo campo="onde.avancado.referencia" rotulo="Ponto de referência" opcional valor={av.referencia} onMudar={(v) => set('onde.avancado.referencia', v)} erro={erros['onde.avancado.referencia']} maxLength={120} />
        <Campo campo="onde.avancado.condominio" rotulo="Condomínio" opcional valor={av.condominio} onMudar={(v) => set('onde.avancado.condominio', v)} erro={erros['onde.avancado.condominio']} maxLength={80} />
        <div className="wiz-grade">
          <Campo campo="onde.avancado.latitude" rotulo="Latitude" opcional valor={av.latitude} onMudar={(v) => set('onde.avancado.latitude', v)} erro={erros['onde.avancado.latitude']} inputMode="decimal" placeholder="-8.0476" />
          <Campo campo="onde.avancado.longitude" rotulo="Longitude" opcional valor={av.longitude} onMudar={(v) => set('onde.avancado.longitude', v)} erro={erros['onde.avancado.longitude']} inputMode="decimal" placeholder="-34.8770" />
        </div>
        <label className="marcavel wiz-marcavel">
          <input type="checkbox" checked={av.cobranca_diferente} onChange={(e) => set('onde.avancado.cobranca_diferente', e.target.checked)} />
          Endereço de cobrança diferente do de instalação
        </label>
        {av.cobranca_diferente && (
          <fieldset className="wiz-sub">
            <legend className="wiz-rotulo">Endereço de cobrança</legend>
            <Endereco base="onde.avancado.cobranca" valores={av.cobranca} set={set} erros={erros} aoCep={cepCobranca.aoCep} cepStatus={cepCobranca.status} />
          </fieldset>
        )}
      </Avancado>
    </>
  );
}
