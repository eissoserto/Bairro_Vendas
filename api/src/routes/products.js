import express from 'express';
import { db } from '../config/firebase.js';
import { HttpError, asyncHandler } from '../middleware/errors.js';

const router = express.Router();

// GET /products?category=Bebidas&inStock=true
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { category, inStock } = req.query;

    const details = [];
    if (category !== undefined && (typeof category !== 'string' || category.length > 30)) {
      details.push({ field: 'category', message: 'Categoria inválida.' });
    }
    if (inStock !== undefined && inStock !== 'true' && inStock !== 'false') {
      details.push({ field: 'inStock', message: "Use 'true' ou 'false'." });
    }
    if (details.length) throw new HttpError(400, 'validation_error', 'Parâmetros inválidos.', details);

    const snap = await db.collection('users').doc(req.user.uid).collection('products').get();

    let products = snap.docs
      .filter((d) => d.get('active') !== false)
      .map((d) => ({
        id: d.id,
        name: d.get('name') || '',
        price: Number(d.get('price')) || 0,
        stock: Math.max(0, Math.trunc(Number(d.get('stock')) || 0)),
        category: d.get('category') || '',
      }));

    if (category !== undefined) {
      const wanted = category.trim().toLowerCase();
      products = products.filter((p) => p.category.trim().toLowerCase() === wanted);
    }
    if (inStock === 'true') products = products.filter((p) => p.stock > 0);
    if (inStock === 'false') products = products.filter((p) => p.stock === 0);

    products.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));

    res.json({ products });
  })
);

export default router;