import { env } from './config/env.js';
import './config/firebase.js'; // falha logo no início se a credencial estiver ausente
import { createApp } from './app.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`API do Bairro Vendas rodando em http://localhost:${env.port}`);
  if (env.allowedOrigins.length === 0) {
    console.warn('[aviso] ALLOWED_ORIGINS vazio: nenhum site poderá chamar a API pelo navegador.');
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });
}