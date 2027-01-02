import React from 'react';

import simbolo from '../assets/brand/simbolo-fundo-escuro.svg';
import nome from '../assets/brand/nome-duas-linhas-fundo-escuro.svg';

// Símbolo e nome são arquivos separados: com o menu recolhido, só o símbolo aparece.
export default function BrandLogo() {
  return (
    <>
      <img
        className="brand-symbol"
        src={simbolo}
        alt="Alla Arena"
        width="50"
        height="40"
      />

      <img
        className="brand-copy"
        src={nome}
        alt=""
        width="87"
        height="40"
      />
    </>
  );
}
