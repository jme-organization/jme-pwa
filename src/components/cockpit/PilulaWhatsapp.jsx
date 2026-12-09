// src/components/cockpit/PilulaWhatsapp.jsx — estado do WhatsApp do bot na topbar.
import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';

// Estado do WhatsApp do bot: ponto + texto (nunca so a cor), leva a /qr.
// Sem pulsar — estado parado nao anima (DESIGN.md, "WhatsApp do bot").
export function PilulaWhatsapp({ zap }) {
  return (
    <Link to="/qr" className={`pilula-zap tom-${zap.tom}`} title={zap.dica}>
      <span className="pilula-zap-ponto" aria-hidden="true" />
      {zap.texto}
      {zap.tom === 'erro' && <FiArrowRight aria-hidden="true" />}
    </Link>
  );
}
