// site/api-client.js
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

// Use o mesmo firebaseConfig do app (console do Firebase → app Web)
const app = initializeApp({
  apiKey: "AIzaSyDayV2WmnwfFINVn1NeAH0NC_d1G_ridL0",
  authDomain: "bairro-vendas-4102b.firebaseapp.com",
  projectId: "bairro-vendas-4102b",
  appId: "1:52592675205:web:9790b9629c1722bc5f9cec"
});
const auth = getAuth(app);

const API_URL = 'http://localhost:3000'; // em produção: https://api.seudominio.com.br

async function apiFetch(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login primeiro.');

  const token = await user.getIdToken(); // renova sozinho quando expira
  const headers = { ...options.headers, Authorization: `Bearer ${token}` };
  if (options.body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error((data.error && data.error.message) || 'Erro na API.');
    error.status = res.status;
    error.code = data.error && data.error.code;
    error.details = data.error && data.error.details;
    throw error;
  }
  return data;
}

export const login = (email, password) => signInWithEmailAndPassword(auth, email, password);

export const listProducts = (query = '') => apiFetch(`/products${query}`); // ex.: '?inStock=true'

// Gere a idempotencyKey UMA vez por tentativa de compra e reutilize se precisar repetir
// a requisição (queda de rede, duplo clique). Assim a venda não é registrada em dobro.
export const createSale = (items, payment, idempotencyKey = crypto.randomUUID()) =>
  apiFetch('/sales', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ items, payment }),
  });

export const getSummary = (days = 7) => apiFetch(`/reports/summary?days=${days}`);