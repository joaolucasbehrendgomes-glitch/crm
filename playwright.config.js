// Testes de caracterizacao: registram o comportamento ATUAL do CRM. Nenhuma chamada sai para o Supabase real.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4173', headless: true },
  webServer: {
    command: 'node tools/servidor.js 4173',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: false,
  },
});
