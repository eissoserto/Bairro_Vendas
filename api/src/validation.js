import { HttpError } from './middleware/errors.js';

export const PAYMENTS = ['dinheiro', 'pix', 'cartao'];

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const KEY_RE = /^[A-Za-z0-9_-]{8,100}$/;
const MAX_ITEMS = 100;
const MAX_QTY = 9999;

function invalid(details) {
  return new HttpError(400, 'validation_error', 'Dados inválidos.', details);
}

// Valida o corpo de POST /sales e junta itens repetidos do mesmo produto.
// Campos extras (como "price") são ignorados: o preço sempre vem do banco.
export function parseSaleBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'validation_error', 'Envie o corpo da requisição em JSON.');
  }

  const details = [];

  if (!PAYMENTS.includes(body.payment)) {
    details.push({ field: 'payment', message: "Use 'dinheiro', 'pix' ou 'cartao'." });
  }

  const merged = new Map();
  if (!Array.isArray(body.items) || body.items.length < 1) {
    details.push({ field: 'items', message: 'Envie ao menos um item.' });
  } else if (body.items.length > MAX_ITEMS) {
    details.push({ field: 'items', message: `No máximo ${MAX_ITEMS} itens por venda.` });
  } else {
    body.items.forEach((item, i) => {
      const where = `items[${i}]`;
      if (!item || typeof item !== 'object') {
        details.push({ field: where, message: 'Item inválido.' });
        return;
      }
      if (typeof item.productId !== 'string' || !ID_RE.test(item.productId)) {
        details.push({ field: `${where}.productId`, message: 'productId inválido.' });
        return;
      }
      if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > MAX_QTY) {
        details.push({ field: `${where}.qty`, message: `qty deve ser um inteiro de 1 a ${MAX_QTY}.` });
        return;
      }
      const total = (merged.get(item.productId) || 0) + item.qty;
      if (total > MAX_QTY) {
        details.push({ field: `${where}.qty`, message: `Quantidade total do produto passa de ${MAX_QTY}.` });
        return;
      }
      merged.set(item.productId, total);
    });
  }

  if (details.length) throw invalid(details);

  return {
    payment: body.payment,
    items: Array.from(merged, ([productId, qty]) => ({ productId, qty })),
  };
}

// Cabeçalho opcional Idempotency-Key: de 8 a 100 caracteres (letras, números, _ e -).
export function parseIdempotencyKey(value) {
  if (value === undefined || value === '') return null;
  if (!KEY_RE.test(value)) {
    throw invalid([
      { field: 'Idempotency-Key', message: 'Use de 8 a 100 caracteres: letras, números, _ ou -.' },
    ]);
  }
  return value;
}