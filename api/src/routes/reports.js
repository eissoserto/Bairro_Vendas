import express from 'express';
import { env } from '../config/env.js';
import { Timestamp, db } from '../config/firebase.js';
import { HttpError, asyncHandler } from '../middleware/errors.js';

const router = express.Router();

const MAX_SALES = 5000;
const PAYMENT_KEYS = ['dinheiro', 'pix', 'cartao'];
const round2 = (n) => Math.round(n * 100) / 100;

// "Dia" no fuso do negócio (padrão America/Sao_Paulo), no formato 2026-11-05.
const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.reportTimezone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const dayKey = (date) => dayFormatter.format(date);

// Últimos N dias, do mais antigo até hoje.
function lastDayKeys(days) {
  const [y, m, d] = dayKey(new Date()).split('-').map(Number);
  const keys = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10));
  }
  return keys;
}

// GET /reports/summary?days=7   (days de 1 a 90; padrão 7)
// Mesmos números do Painel do app.
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const days = req.query.days === undefined ? 7 : Number(req.query.days);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      throw new HttpError(400, 'validation_error', 'Parâmetros inválidos.', [
        { field: 'days', message: 'Use um inteiro de 1 a 90.' },
      ]);
    }

    const keys = lastDayKeys(days);
    const byDay = new Map(keys.map((k) => [k, { date: k, revenue: 0, salesCount: 0 }]));

    // Busca com 1 dia de folga; quem decide se a venda entra é o dia no fuso do negócio.
    const bound = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);
    const snap = await db
      .collection('users')
      .doc(req.user.uid)
      .collection('sales')
      .where('createdAt', '>=', Timestamp.fromDate(bound))
      .orderBy('createdAt', 'desc')
      .limit(MAX_SALES + 1)
      .get();

    const truncated = snap.size > MAX_SALES;
    const docs = truncated ? snap.docs.slice(0, MAX_SALES) : snap.docs;

    const pay = Object.fromEntries(PAYMENT_KEYS.map((k) => [k, { revenue: 0, salesCount: 0 }]));
    const products = new Map();
    let revenue = 0;
    let salesCount = 0;

    docs.forEach((doc) => {
      const created = doc.get('createdAt');
      if (!created || typeof created.toDate !== 'function') return;
      const bucket = byDay.get(dayKey(created.toDate()));
      if (!bucket) return; // fora do período

      const total = Number(doc.get('total')) || 0;
      revenue += total;
      salesCount += 1;
      bucket.revenue += total;
      bucket.salesCount += 1;

      const method = doc.get('payment');
      if (pay[method]) {
        pay[method].revenue += total;
        pay[method].salesCount += 1;
      }

      (doc.get('items') || []).forEach((item) => {
        const id = item.productId || item.name;
        if (!products.has(id)) {
          products.set(id, { productId: item.productId || null, name: item.name || 'Produto', quantity: 0, revenue: 0 });
        }
        const p = products.get(id);
        const qty = Number(item.qty) || 0;
        p.quantity += qty;
        p.revenue += (Number(item.price) || 0) * qty;
      });
    });

    const today = byDay.get(keys[keys.length - 1]);

    res.json({
      period: { days, from: keys[0], to: keys[keys.length - 1], timezone: env.reportTimezone },
      totals: {
        revenue: round2(revenue),
        salesCount,
        averageTicket: salesCount ? round2(revenue / salesCount) : 0,
      },
      today: { date: today.date, revenue: round2(today.revenue), salesCount: today.salesCount },
      byDay: keys.map((k) => {
        const b = byDay.get(k);
        return { date: b.date, revenue: round2(b.revenue), salesCount: b.salesCount };
      }),
      byPayment: Object.fromEntries(
        PAYMENT_KEYS.map((k) => [k, { revenue: round2(pay[k].revenue), salesCount: pay[k].salesCount }])
      ),
      topProducts: Array.from(products.values())
        .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
        .slice(0, 5)
        .map((p) => ({ ...p, revenue: round2(p.revenue) })),
      truncated,
    });
  })
);

export default router;