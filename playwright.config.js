// Testes de caracterizacao: registram o comportamento ATUAL do CRM. Nenhuma chamada sai para o Supabase real.
const { defineConfig } = require('@playwright/test');
const PORTA = Number(process.env.CRM_PORTA || 4173);
module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORTA}`, headless: true },
  webServer: {
    command: `node tools/servidor.js ${PORTA}`,
    url: `http://127.0.0.1:${PORTA}/index.html`,
    reuseExistingServer: false,
  },
});
