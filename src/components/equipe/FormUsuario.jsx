// src/components/equipe/FormUsuario.jsx — criar/editar pessoa do painel.
//
// A primeira pergunta e a do dono: "acesso a tudo ou coisas limitadas?". So
// depois, no limitado, vem o papel (preset) e o ajuste fino por permissao, os
// POPs e os limites. O backend guarda o preset + extras/negadas; aqui a pessoa
// so marca e desmarca, e utils/acesso.js faz a conta.
import React, { useMemo, useState } from 'react';
import { FiShield, FiSliders } from 'react-icons/fi';
import { api } from '../../api/client';
import {
  formInicial, GRUPOS_PERMISSAO, limitesVisiveis, montarCorpoUsuario, PAPEL_SOCIO, papeisLimitados,
  permissoesDoPapel, POPS_USUARIO, rotuloLimite, validarForm,
} from '../../utils/acesso';

function EscolhaAcesso({ total, onEscolher, podeTotal }) {
  return (
    <div className="eq-escolha" role="radiogroup" aria-label="Tipo de acesso">
      <button
        type="button"
        role="radio"
        aria-checked={total}
        className={`eq-escolha-opcao${total ? ' eq-escolha-opcao--ativa' : ''}`}
        onClick={() => onEscolher(true)}
        disabled={!podeTotal}
      >
        <FiShield aria-hidden="true" className="eq-escolha-icone" />
        <span className="eq-escolha-titulo">Acesso total</span>
        <span className="eq-escolha-texto">
          {podeTotal ? 'Vê e faz tudo, igual ao dono (menos mexer na conta do dono).' : 'Só o dono cria conta de acesso total.'}
        </span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={!total}
        className={`eq-escolha-opcao${!total ? ' eq-escolha-opcao--ativa' : ''}`}
        onClick={() => onEscolher(false)}
      >
        <FiSliders aria-hidden="true" className="eq-escolha-icone" />
        <span className="eq-escolha-titulo">Acesso limitado</span>
        <span className="eq-escolha-texto">Escolha um papel e ajuste o que a pessoa pode ver e fazer.</span>
      </button>
    </div>
  );
}

function Permissoes({ catalogo, marcadas, base, onAlternar }) {
  const m = new Set(marcadas);
  const b = new Set(base);
  return GRUPOS_PERMISSAO.map((g) => {
    // so_acesso_total (ex.: ia.usar) nao vale avulsa: o backend recusa, entao nem aparece.
    const doGrupo = (catalogo.permissoes || []).filter((p) => p.grupo === g.id && !p.so_acesso_total);
    if (!doGrupo.length) return null;
    return (
      <fieldset key={g.id} className="eq-grupo">
        <legend className="eq-grupo-titulo">{g.rotulo}</legend>
        {doGrupo.map((p) => {
          const ajustada = m.has(p.id) !== b.has(p.id);
          return (
            <label key={p.id} className={`eq-perm${ajustada ? ' eq-perm--ajustada' : ''}`}>
              <input type="checkbox" checked={m.has(p.id)} onChange={() => onAlternar(p.id)} />
              <span className="eq-perm-texto">
                <span className="eq-perm-desc">{p.descricao}</span>
                <span className="eq-perm-tags">
                  {p.pedivel
                    ? <span className="eq-tag eq-tag--pedivel" title="Sem ela, a pessoa pode pedir na hora e o dono aprova">pode pedir</span>
                    : <span className="eq-tag" title="Não existe pedido para esta: só concedendo aqui">não se pede</span>}
                  {p.filtra_pop && <span className="eq-tag" title="Vale só nos POPs marcados abaixo">por POP</span>}
                  {p.reservada && <span className="eq-tag" title={`A tela chega na ${p.reservada}`}>ainda sem tela</span>}
                  {ajustada && <span className="eq-tag eq-tag--ajustada">{m.has(p.id) ? 'a mais' : 'a menos'} que o papel</span>}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  });
}

/**
 * usuario: null = criar. eu: quem esta logado (so o dono cria acesso total).
 * onSalvo({ usuario, senha_temporaria }).
 */
export function FormUsuario({ usuario, catalogo, eu, onFechar, onSalvo }) {
  const criando = !usuario;
  const [form, setForm] = useState(() => formInicial(usuario, catalogo));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const ehDonoAlvo = Boolean(usuario?.papeis?.includes('dono'));
  const podeTotal = Boolean(eu?.dono);

  const base = useMemo(() => permissoesDoPapel(catalogo, form.papel), [catalogo, form.papel]);
  const limites = limitesVisiveis(catalogo, form.marcadas);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const escolherPapel = (papel) => setForm((f) => ({ ...f, papel, papelForaCatalogo: false, marcadas: permissoesDoPapel(catalogo, papel) }));
  const alternarPerm = (id) => setForm((f) => ({
    ...f,
    marcadas: f.marcadas.includes(id) ? f.marcadas.filter((p) => p !== id) : [...f.marcadas, id].sort(),
  }));
  const alternarPop = (pop) => setForm((f) => ({
    ...f,
    pops: f.pops.includes(pop) ? f.pops.filter((p) => p !== pop) : [...f.pops, pop],
  }));

  const salvar = async (e) => {
    e.preventDefault();
    const problema = validarForm(form, { criando });
    if (problema) { setErro(problema); return; }
    setSalvando(true);
    setErro('');
    try {
      const corpo = montarCorpoUsuario(form, catalogo, { criando });
      // O dono nao muda de papel pela API: na edicao dele so vao nome e telefone.
      const enviar = ehDonoAlvo ? { nome: corpo.nome, telefone: corpo.telefone } : corpo;
      const r = criando
        ? await api.post('/api/usuarios', enviar)
        : await api.put(`/api/usuarios/${encodeURIComponent(usuario.id || usuario.login)}`, enviar);
      onSalvo(r || {});
    } catch (err) {
      setErro(err.message || 'Não consegui salvar');
      setSalvando(false);
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !salvando) onFechar(); }}>
      <form className="modal-box modal-grande eq-form" role="dialog" aria-modal="true" aria-labelledby="eq-form-titulo" onSubmit={salvar}>
        <div className="modal-title" id="eq-form-titulo">{criando ? 'Nova pessoa' : `Editar ${usuario.nome || usuario.login}`}</div>

        <div className="grade-form">
          <div className="campo">
            <label className="rotulo" htmlFor="eq-nome">Nome</label>
            <input id="eq-nome" className="entrada" value={form.nome} onChange={(e) => set('nome', e.target.value)} autoFocus />
          </div>
          <div className="campo">
            <label className="rotulo" htmlFor="eq-login">Login</label>
            <input
              id="eq-login" className="entrada" value={form.login} disabled={!criando}
              onChange={(e) => set('login', e.target.value.toLowerCase().replace(/\s/g, ''))}
              autoCapitalize="none" autoCorrect="off" spellCheck={false}
            />
            <div className="dica">{criando ? 'É com ele que a pessoa entra. Não muda depois.' : 'O login não muda.'}</div>
          </div>
        </div>
        <div className="campo">
          <label className="rotulo" htmlFor="eq-tel">Telefone (opcional)</label>
          <input id="eq-tel" className="entrada" inputMode="tel" value={form.telefone} onChange={(e) => set('telefone', e.target.value)} placeholder="82999999999" />
        </div>

        {ehDonoAlvo ? (
          <div className="aviso aviso-info">O dono tem acesso total e o papel dele não muda pelo painel.</div>
        ) : (
          <>
            <EscolhaAcesso total={form.acessoTotal} podeTotal={podeTotal || form.acessoTotal} onEscolher={(v) => set('acessoTotal', v)} />

            {!form.acessoTotal && (
              <>
                {form.papelForaCatalogo && (
                  <div className="aviso aviso-info" role="alert">Papel atual não está no catálogo — só nome e telefone serão salvos.</div>
                )}
                <div className="secao-rotulo mt-3">Papel</div>
                <div className="eq-papeis" role="radiogroup" aria-label="Papel">
                  {papeisLimitados(catalogo).map((p) => (
                    <button
                      key={p.id} type="button" role="radio" aria-checked={form.papel === p.id}
                      className={`eq-papel${form.papel === p.id ? ' eq-papel--ativo' : ''}`}
                      onClick={() => escolherPapel(p.id)}
                    >
                      <span className="eq-papel-nome">{p.nome}</span>
                      <span className="eq-papel-desc">{p.descricao}</span>
                    </button>
                  ))}
                </div>

                <div className="secao-rotulo mt-3">O que pode</div>
                <p className="dica mt-0 mb-2">Marcado veio do papel. Mude o que quiser só para esta pessoa.</p>
                <Permissoes catalogo={catalogo} marcadas={form.marcadas} base={base} onAlternar={alternarPerm} />

                <div className="secao-rotulo mt-3">POPs</div>
                <div className="eq-pops">
                  <label className="marcavel">
                    <input type="checkbox" checked={form.todosPops} onChange={() => set('todosPops', !form.todosPops)} />
                    Todos os POPs
                  </label>
                  {!form.todosPops && POPS_USUARIO.map((pop) => (
                    <label key={pop} className="marcavel">
                      <input type="checkbox" checked={form.pops.includes(pop)} onChange={() => alternarPop(pop)} />
                      {pop}
                    </label>
                  ))}
                </div>

                {form.papel === PAPEL_SOCIO && (
                  <div className="campo mt-3">
                    <label className="rotulo" htmlFor="eq-pop-relatorio">
                      POP do relatório semanal{form.todosPops ? ' (obrigatório)' : ''}
                    </label>
                    <select
                      id="eq-pop-relatorio" className="entrada" value={form.popRelatorio || ''}
                      onChange={(e) => set('popRelatorio', e.target.value)}
                    >
                      <option value="">{form.todosPops ? 'Escolha o POP…' : 'Usar os POPs marcados acima'}</option>
                      {POPS_USUARIO.map((pop) => <option key={pop} value={pop}>{pop}</option>)}
                    </select>
                    <div className="dica">
                      Toda segunda, o resumo das ações de rede deste POP chega no WhatsApp do telefone acima. Sem telefone, não recebe.
                    </div>
                  </div>
                )}

                {limites.length > 0 && (
                  <>
                    <div className="secao-rotulo mt-3">Limites</div>
                    <p className="dica mt-0 mb-2">Em branco = zero. Passou do limite, a pessoa pede permissão na hora.</p>
                    <div className="grade-form">
                      {limites.map((chave) => (
                        <div className="campo" key={chave}>
                          <label className="rotulo" htmlFor={`eq-lim-${chave}`}>{rotuloLimite(chave)}</label>
                          <input
                            id={`eq-lim-${chave}`} className="entrada" type="number" min={0} max={3650} inputMode="numeric"
                            value={form.limites[chave] ?? ''}
                            onChange={(e) => set('limites', { ...form.limites, [chave]: e.target.value })}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}

        {erro && <div className="aviso aviso-erro mt-2" role="alert">{erro}</div>}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button type="submit" className="btn btn-primario" disabled={salvando}>
            {salvando ? 'Salvando…' : criando ? 'Criar e gerar senha' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  );
}
