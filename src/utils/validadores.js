// src/utils/validadores.js

// Valida se é um email válido
export const isValidEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

// Valida CPF
export const isValidCPF = (cpf) => {
  cpf = cpf.replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  
  // Verifica se todos os dígitos são iguais
  if (/^(\d)\1+$/.test(cpf)) return false;
  
  // Validação dos dígitos verificadores
  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += parseInt(cpf.charAt(i)) * (10 - i);
  }
  let resto = 11 - (soma % 11);
  let dv1 = resto > 9 ? 0 : resto;
  
  if (dv1 !== parseInt(cpf.charAt(9))) return false;
  
  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += parseInt(cpf.charAt(i)) * (11 - i);
  }
  resto = 11 - (soma % 11);
  let dv2 = resto > 9 ? 0 : resto;
  
  return dv2 === parseInt(cpf.charAt(10));
};

// CNPJ como a Receita aceita desde 07/2026: os 12 primeiros podem ser letras
// maiusculas A-Z ou numeros; os 2 verificadores sao numeros. Tira mascara
// (. / - espaco) e passa para maiusculo.
export const normalizarCNPJ = (cnpj) => String(cnpj || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Valida CNPJ numerico ou alfanumerico. Cada caractere vale (codigo ASCII - 48):
// '0'..'9' = 0..9, 'A' = 17 ... 'Z' = 42. Pesos e modulo 11 de sempre.
export const isValidCNPJ = (cnpj) => {
  const d = normalizarCNPJ(cnpj);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(d) || /^(.)\1{13}$/.test(d)) return false;
  const dv = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < n; i++) soma += (d.charCodeAt(i) - 48) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
};

// Valida telefone (mínimo 10 dígitos)
export const isValidTelefone = (tel) => {
  const numeros = tel.replace(/\D/g, '');
  return numeros.length >= 10 && numeros.length <= 11;
};

// Valida se é um número de WhatsApp válido
export const isValidWhatsApp = (tel) => {
  const numeros = tel.replace(/\D/g, '');
  return numeros.length >= 10 && numeros.length <= 13;
};