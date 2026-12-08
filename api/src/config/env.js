function list(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Variável PORT inválida.');
}

const reportTimezone = process.env.REPORT_TIMEZONE || 'America/Sao_Paulo';
try {
  new Intl.DateTimeFormat('en-CA', { timeZone: reportTimezone });
} catch (e) {
  throw new Error(`REPORT_TIMEZONE inválido: ${reportTimezone}`);
}

export const env = {
  port,
  allowedOrigins: list(process.env.ALLOWED_ORIGINS),
  reportTimezone,
};