// src/components/rede/ForaAgora.jsx — quem esta sem internet agora, por PON.
//
// So quedas ABERTAS (o historico do dia mora na gaveta "quedas de outros
// dias"). Uma linha por PON: "PON 7/2 · OURO · 25 clientes · fora há 12 min",
// e "maioria na Rua X" quando o backend manda `rua_provavel`. Clique abre os
// clientes; o nome abre a ficha. Sem ninguem fora: uma linha calma.
import React, { useState } from 'react';
import { FiChevronDown, FiChevronRight, FiCheckCircle } from 'react-icons/fi';
import { fmtNumero } from '../../utils/painel';
import { horaBRT, textoForaHa, LIMITE_LISTA } from '../../utils/rede';
import { LinkCliente } from './LinkCliente';

const plural = (n, um, varios) => (n === 1 ? um : varios);

function GrupoFora({ g, aberto, onAlternar }) {
  const [limite, setLimite] = useState(LIMITE_LISTA);
  return (
    <li className={`rede-grupo ${g.emMassa ? 'rede-grupo--massa' : ''}`}>
      <button type="button" className="rede-grupo-cab" aria-expanded={aberto} onClick={onAlternar}>
        {aberto ? <FiChevronDown aria-hidden="true" /> : <FiChevronRight aria-hidden="true" />}
        <span className="rede-fora-linha">
          <b>{g.rotulo}</b>
          {g.pop && <span> · {g.pop}</span>}
          <span className="rede-grupo-abertos"> · {fmtNumero(g.total)} {plural(g.total, 'cliente', 'clientes')}</span>
          <span> · {textoForaHa(g.foraMin)}</span>
          {g.ruaProvavel && <span className="rede-fora-rua"> · maioria na {g.ruaProvavel}</span>}
        </span>
        {g.emMassa && <span className="badge badge-queda">em massa</span>}
      </button>
      {aberto && (
        <ul className="rede-eventos">
          {g.eventos.slice(0, limite).map(e => (
            <li key={e.id || e.login} className="rede-evento">
              <span className="rede-evento-login">
                <LinkCliente login={e.login} contratoId={e.contrato_id} nome={e.nome} />
              </span>
              <span className="rede-evento-quando">
                {e.nome && e.login ? `${e.login} · ` : ''}caiu {horaBRT(e.caiu_em) || '—'}
                {e.oscilacoes > 0 ? ` · oscilou ${fmtNumero(e.oscilacoes)}x` : ''}
              </span>
            </li>
          ))}
          {g.eventos.length > limite && (
            <li>
              <button type="button" className="btn btn-fantasma btn-pequeno rede-mais" onClick={() => setLimite(l => l + LIMITE_LISTA)}>
                Mostrar mais {fmtNumero(Math.min(LIMITE_LISTA, g.eventos.length - limite))}
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

// `obsoleto` ({ hora }): o backend devolveu a ultima foto porque a coleta parou.
// Mostra os grupos, mas com o aviso na frente: nao e "agora".
export function ForaAgora({ grupos, semColeta, carregando, erro, onRefazer, obsoleto = null }) {
  const [abertos, setAbertos] = useState(() => new Set());
  const alternar = (chave) => setAbertos((a) => {
    const novo = new Set(a);
    if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
    return novo;
  });

  if (erro && !grupos) {
    return (
      <div className="aviso aviso-erro">
        <span className="aviso-corpo">Não consegui ler quem está fora agora.</span>
        <button type="button" className="btn btn-fantasma btn-pequeno" onClick={onRefazer}>Tentar de novo</button>
      </div>
    );
  }
  if (semColeta) {
    return <p className="rede-calmo rede-calmo--sem">Sem leitura ao vivo: não dá para dizer quem está fora agora.</p>;
  }
  if (carregando && !grupos) return <p className="rede-calmo rede-calmo--sem">Lendo a rede…</p>;
  const aviso = obsoleto && (
    <p className="rede-obsoleto">
      <span className="rede-selo rede-selo--alerta">
        <span className="rede-selo-ponto" aria-hidden="true" />
        {`dados velhos${obsoleto.hora ? ` (de ${obsoleto.hora})` : ''} — a coleta parou`}
      </span>
    </p>
  );
  if (!grupos?.length) {
    // Foto velha sem ninguem fora nao prova que esta tudo normal agora.
    if (obsoleto) return aviso;
    return (
      <p className="rede-calmo">
        <FiCheckCircle aria-hidden="true" /> Tudo normal agora
      </p>
    );
  }
  return (
    <>
    {aviso}
    <ul className="rede-grupos">
      {grupos.map(g => (
        <GrupoFora key={g.chave} g={g} aberto={abertos.has(g.chave)} onAlternar={() => alternar(g.chave)} />
      ))}
    </ul>
    </>
  );
}
