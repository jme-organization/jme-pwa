// src/components/cockpit/GraficoOnline.jsx — "online nas ultimas 24h".
//
// Decisoes (DESIGN.md, "Rede ao vivo", skill dataviz): uma linha azul de 2px;
// "Por POP" e small multiples (mesma cor, um mini-grafico por POP) porque as
// cores categoricas da casa ja sao estado; rodada que falhou e buraco na linha,
// nunca 0; a linha nao anima (redesenha a cada 5 min). Sem serie, estado vazio
// dizendo o motivo: o painel nao inventa curva.
import React, { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useCorTokens } from '../../hooks/useCorTokens';
import { fmtNumero, normalizarPop, POP_TODOS } from '../../utils/painel';
import { pontosSerie, ultimoValor, popsDaSerie, tabelaSerie, horaBRT } from '../../utils/rede';

const MODOS = [
  { valor: 'total', rotulo: 'Total' },
  { valor: 'pop', rotulo: 'Por POP' },
];

const horaDoMs = (t) => horaBRT(new Date(t).toISOString()) || '';

function Dica({ active, payload }) {
  const p = payload?.[0];
  if (!active || !p || p.value === null || p.value === undefined) return null;
  return (
    <div className="grafico-dica">
      <span className="grafico-dica-valor">{fmtNumero(p.value)} online</span>
      <span className="grafico-dica-hora">às {horaDoMs(p.payload.t)}</span>
    </div>
  );
}

function Linha({ pontos, cor, eixos = true, rotulo }) {
  return (
    <div className="grafico-online-chart" role="img" aria-label={rotulo}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={pontos} margin={{ top: 6, right: 6, left: eixos ? 0 : 6, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={cor.border} strokeWidth={1} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={horaDoMs}
            tick={{ fill: cor['text-secondary'], fontSize: 12, fontWeight: 600 }}
            tickLine={false}
            axisLine={{ stroke: cor.border }}
            minTickGap={40}
            hide={!eixos}
          />
          <YAxis
            domain={['auto', 'auto']}
            allowDecimals={false}
            width={eixos ? 40 : 0}
            tick={{ fill: cor['text-secondary'], fontSize: 12, fontWeight: 600 }}
            tickLine={false}
            axisLine={false}
            hide={!eixos}
          />
          <Tooltip content={<Dica />} cursor={{ stroke: cor['text-secondary'], strokeWidth: 1 }} isAnimationActive={false} />
          <Area
            type="monotone"
            dataKey="v"
            stroke={cor.blue}
            strokeWidth={2}
            fill={cor.blue}
            fillOpacity={0.12}
            connectNulls={false}
            dot={false}
            activeDot={{ r: 4, stroke: cor['bg-secondary'], strokeWidth: 2, fill: cor.blue }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function TabelaSerie({ serie }) {
  const { pops, linhas } = tabelaSerie(serie);
  if (!linhas.length) return null;
  return (
    <details className="grafico-tabela">
      <summary>Ver em tabela (uma linha por hora)</summary>
      <div className="tabela-scroll">
        <table className="tabela">
          <thead>
            <tr><th>Hora</th><th className="td-fim">Total</th>{pops.map(p => <th key={p} className="td-fim">{p}</th>)}</tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr key={l.t}>
                <td className="td-mono">{l.hora}</td>
                <td className="td-fim">{fmtNumero(l.total)}</td>
                {l.pops.map((v, i) => <td key={pops[i]} className="td-fim">{fmtNumero(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function GraficoOnline({ serie, pop = POP_TODOS }) {
  const cor = useCorTokens();
  const [modo, setModo] = useState('total');
  const umPop = normalizarPop(pop) !== POP_TODOS;
  const pontos = pontosSerie(serie, pop);
  const temSerie = pontos.filter(p => p.v !== null).length >= 2;

  if (!temSerie) {
    return (
      <div className="grafico-online">
        <div className="grafico-online-cab"><span>Online nas últimas 24h</span></div>
        <div className="vazio vazio-curto">
          Sem histórico de conexão ainda
          <span className="vazio-dica">O painel ainda não guarda quantos assinantes estavam online ao longo do dia.</span>
        </div>
      </div>
    );
  }

  const atual = ultimoValor(pontos);
  const porPop = !umPop && modo === 'pop';

  return (
    <div className="grafico-online">
      <div className="grafico-online-cab">
        <span>Online nas últimas 24h{umPop ? ` · ${pop}` : ''}</span>
        {!umPop && (
          <div className="cli-chips" role="group" aria-label="Mostrar">
            {MODOS.map(m => (
              <button key={m.valor} type="button" className="cli-chip" aria-pressed={modo === m.valor} onClick={() => setModo(m.valor)}>
                {m.rotulo}
              </button>
            ))}
          </div>
        )}
        <span className="grafico-online-agora">{fmtNumero(atual)} <small>agora</small></span>
      </div>

      {porPop ? (
        <div className="grafico-multiplos">
          {popsDaSerie(serie).map((nome) => {
            const pts = pontosSerie(serie, nome);
            return (
              <div key={nome} className="grafico-multiplo">
                <div className="grafico-multiplo-cab"><span>{nome}</span><span>{fmtNumero(ultimoValor(pts))} agora</span></div>
                <Linha pontos={pts} cor={cor} eixos={false} rotulo={`${nome}: online nas últimas 24 horas, agora ${fmtNumero(ultimoValor(pts))}`} />
              </div>
            );
          })}
        </div>
      ) : (
        <Linha pontos={pontos} cor={cor} rotulo={`Assinantes online nas últimas 24 horas, agora ${fmtNumero(atual)}`} />
      )}
      <TabelaSerie serie={serie} />
    </div>
  );
}
