import express from 'express';
import { FieldValue, db } from '../config/firebase.js';
import { HttpError, asyncHandler } from '../middleware/errors.js';
import { parseIdempotencyKey, parseSaleBody } from '../validation.js';

const router = express.Router();
const round2 = (n) => Math.round(n * 100) / 100;

function serializeSale(snap) {
  const data = snap.data();
  const createdAt =
    data.createdAt && typeof data.createdAt.toDate === 'function' ? data.createdAt.toDate().toISOString() : null;
  return { id: snap.id, items: data.items || [], total: data.total, payment: data.payment, createdAt };
}

// POST /sales
// Corpo: { "payment": "pix", "items": [{ "productId": "abc", "qty": 2 }] }
// Cabeçalho opcional: Idempotency-Key (repetir a mesma chave NÃO registra a venda de novo).
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { items, payment } = parseSaleBody(req.body);
    const key = parseIdempotencyKey(req.get('idempotency-key'));

    const userRef = db.collection('users').doc(req.user.uid);
    const salesCol = userRef.collection('sales');
    const productsCol = userRef.collection('products');

    const saleRef = key ? salesCol.doc(key) : salesCol.doc();
    const productRefs = items.map((i) => productsCol.doc(i.productId));

    const outcome = await db.runTransaction(async (tx) => {
      // Todas as leituras antes das escritas (regra das transações).
      const [existing, ...productSnaps] = await tx.getAll(saleRef, ...productRefs);

      // Mesma Idempotency-Key já usada: devolve a venda que já existe.
      if (existing.exists) return { replayed: true, sale: serializeSale(existing) };

      const problems = [];
      const lines = [];
      productSnaps.forEach((snap, idx) => {
        const { productId, qty } = items[idx];
        if (!snap.exists || snap.get('active') === false) {
          problems.push({ productId, code: 'product_not_found', message: 'Produto não encontrado.' });
          return;
        }
        const stock = Math.trunc(Number(snap.get('stock')) || 0);
        const name = snap.get('name') || '';
        if (stock < qty) {
          problems.push({
            productId,
            code: 'insufficient_stock',
            name,
            requested: qty,
            available: Math.max(0, stock),
          });
        }
        // Snapshot do produto no momento da venda (preço vem do banco, nunca do cliente).
        lines.push({
          productId,
          name,
          price: Number(snap.get('price')) || 0,
          qty,
          category: snap.get('category') || '',
        });
      });

      if (problems.length) {
        const status = problems.some((p) => p.code === 'insufficient_stock') ? 409 : 422;
        throw new HttpError(status, 'sale_rejected', 'Não foi possível registrar a venda.', problems);
      }

      const total = round2(lines.reduce((sum, l) => sum + l.price * l.qty, 0));

      tx.set(saleRef, {
        items: lines,
        total,
        payment,
        createdAt: FieldValue.serverTimestamp(),
      });
      lines.forEach((l, idx) => {
        tx.update(productRefs[idx], { stock: FieldValue.increment(-l.qty) });
      });

      return { replayed: false };
    });

    const sale = outcome.replayed ? outcome.sale : serializeSale(await saleRef.get());
    res.status(outcome.replayed ? 200 : 201).json({ sale, replayed: outcome.replayed });
  })
);

export default router;