// src/components/edicao/CamposEndereco.jsx — campos de um endereco no formulario do bloco.
// Essencial a vista (CEP, rua, numero, complemento, bairro, cidade/UF); referencia,
// condominio e coordenadas atras do "Avancado" (emenda E5).
import React from 'react';
import { Campo, Avancado } from '../novoCliente/Campos';
import { AVANCADO_END, ROTULOS_END } from '../../utils/edicaoCadastro';
import { formatarCep, rotuloAvancado } from '../../utils/novoCliente';

/**
 * form: { cep, logradouro, ... }; onMudar(chave, valor); prefixo = campo do
 * backend ("endereco", "endereco_instalacao") para casar o erro; idBase deixa
 * o id unico quando ha dois enderecos na mesma tela.
 */
export function CamposEndereco({ form, onMudar, erros = {}, prefixo, idBase = prefixo }) {
  const c = (k) => `${idBase}.${k}`;
  const e = (k) => erros[`${prefixo}.${k}`];
  const avancadoComErro = AVANCADO_END.some((k) => e(k));
  const preenchidos = AVANCADO_END.filter((k) => String(form[k] ?? '').trim()).length;
  return (
    <>
      <Campo campo={c('cep')} rotulo="CEP" valor={form.cep} onMudar={(v) => onMudar('cep', formatarCep(v))} erro={e('cep')} inputMode="numeric" autoComplete="postal-code" />
      <Campo campo={c('logradouro')} rotulo={ROTULOS_END.logradouro} valor={form.logradouro} onMudar={(v) => onMudar('logradouro', v)} erro={e('logradouro')} autoComplete="address-line1" />
      <div className="wiz-grade">
        <Campo campo={c('numero')} rotulo={ROTULOS_END.numero} valor={form.numero} onMudar={(v) => onMudar('numero', v)} erro={e('numero')} dica="Vazio vira S/N." />
        <Campo campo={c('complemento')} rotulo={ROTULOS_END.complemento} opcional valor={form.complemento} onMudar={(v) => onMudar('complemento', v)} erro={e('complemento')} />
      </div>
      <Campo campo={c('bairro')} rotulo={ROTULOS_END.bairro} valor={form.bairro} onMudar={(v) => onMudar('bairro', v)} erro={e('bairro')} />
      <div className="wiz-grade wiz-grade--cidade">
        <Campo campo={c('cidade')} rotulo={ROTULOS_END.cidade} valor={form.cidade} onMudar={(v) => onMudar('cidade', v)} erro={e('cidade')} />
        <Campo campo={c('uf')} rotulo={ROTULOS_END.uf} valor={form.uf} onMudar={(v) => onMudar('uf', v.toUpperCase().slice(0, 2))} erro={e('uf')} autoCapitalize="characters" maxLength={2} />
      </div>
      <Avancado id={`${idBase}-avancado`} contagem={{ total: AVANCADO_END.length, preenchidos }} rotulo={rotuloAvancado} forcarAberto={avancadoComErro}>
        <Campo campo={c('referencia')} rotulo={ROTULOS_END.referencia} opcional valor={form.referencia} onMudar={(v) => onMudar('referencia', v)} erro={e('referencia')} />
        <Campo campo={c('condominio')} rotulo={ROTULOS_END.condominio} opcional valor={form.condominio} onMudar={(v) => onMudar('condominio', v)} erro={e('condominio')} />
        <div className="wiz-grade">
          <Campo campo={c('latitude')} rotulo={ROTULOS_END.latitude} opcional valor={form.latitude} onMudar={(v) => onMudar('latitude', v)} erro={e('latitude')} inputMode="decimal" />
          <Campo campo={c('longitude')} rotulo={ROTULOS_END.longitude} opcional valor={form.longitude} onMudar={(v) => onMudar('longitude', v)} erro={e('longitude')} inputMode="decimal" />
        </div>
      </Avancado>
    </>
  );
}
