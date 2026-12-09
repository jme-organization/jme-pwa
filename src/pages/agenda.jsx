// src/pages/agenda.jsx — Agenda (/agenda): instalacoes e visitas tecnicas num
// lugar so. Eram duas telas no menu (Instalacoes e Agendamentos) com o mesmo
// gesto (confirmar, concluir, cancelar uma data marcada). A aba mora na URL
// (`?aba=visitas`), e /novos e /agendamentos redirecionam pra ca.
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Abas, idAba, idPainel } from '../components/clientes/Abas';
import { PageNovos } from './novos';
import { PageAgendamentos } from './agendamentos';

export const ABAS_AGENDA = [
  { valor: 'instalacoes', rotulo: 'Instalações' },
  { valor: 'visitas', rotulo: 'Visitas técnicas' },
];

const ID_ABAS = 'agenda';

export function lerAbaAgenda(params) {
  const aba = params.get('aba');
  return ABAS_AGENDA.some(a => a.valor === aba) ? aba : ABAS_AGENDA[0].valor;
}

export function PageAgenda() {
  const [params, setParams] = useSearchParams();
  const aba = lerAbaAgenda(params);

  return (
    <>
      <div className="page page--abas">
        <div className="page-topo">
          <div>
            <h1 className="page-title">Agenda</h1>
            <div className="page-sub">Instalações e visitas técnicas marcadas, num lugar só.</div>
          </div>
        </div>
        <Abas
          rotulo="Seções da agenda"
          opcoes={ABAS_AGENDA}
          valor={aba}
          onEscolher={(nova) => setParams(nova === ABAS_AGENDA[0].valor ? {} : { aba: nova })}
          idBase={ID_ABAS}
          className="cli-abas-status"
          classeAba="cli-aba-st"
        />
      </div>
      <div role="tabpanel" id={idPainel(ID_ABAS)} aria-labelledby={idAba(ID_ABAS, aba)}>
        {aba === 'instalacoes' ? <PageNovos embutida /> : <PageAgendamentos embutida />}
      </div>
    </>
  );
}
