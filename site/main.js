// site/main.js
import { createSale, getSummary, listProducts, login } from './api-client.js';

const $ = (id) => document.getElementById(id);

function mostrar(titulo, dados) {
  $('saida').textContent = `${titulo}\n\n${JSON.stringify(dados, null, 2)}`;
}

// Roda uma ação e mostra o erro (se houver) na tela.
async function executar(acao) {
  try {
    await acao();
  } catch (e) {
    mostrar(`Erro ${e.status || ''} ${e.code || ''}: ${e.message}`, e.details || {});
  }
}

$('login-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  executar(async () => {
    await login($('email').value.trim(), $('senha').value);
    $('login-form').hidden = true;
    $('painel').hidden = false;
    mostrar('Login feito.', {});
  });
});

$('btn-listar').addEventListener('click', () =>
  executar(async () => {
    const { products } = await listProducts('?inStock=true');
    mostrar('Produtos em estoque', products);
  })
);

$('btn-vender').addEventListener('click', () =>
  executar(async () => {
    const { products } = await listProducts('?inStock=true');
    if (products.length === 0) throw new Error('Nenhum produto com estoque.');
    const { sale, replayed } = await createSale([{ productId: products[0].id, qty: 1 }], 'pix');
    mostrar(replayed ? 'Venda repetida (já existia)' : 'Venda registrada', sale);
  })
);

$('btn-resumo').addEventListener('click', () =>
  executar(async () => {
    mostrar('Resumo dos últimos 7 dias', await getSummary(7));
  })
);