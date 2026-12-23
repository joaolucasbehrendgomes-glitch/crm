// Sala: config. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.


// ======= SUPABASE CONFIG =======
export const SB_URL = 'https://acxkubuwfwdxmkrykbds.supabase.co';
export const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFjeGt1YnV3ZndkeG1rcnlrYmRzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwODAyMjUsImV4cCI6MjA4ODY1NjIyNX0.4ouBTgDZ-PE7ugHtMOVIqaPpeAbLEjVdz8v3Q3cMlFo';

// ======= SUPABASE SDK CLIENT =======
export const _sb = window.supabase.createClient(SB_URL, SB_KEY);

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { SB_URL, SB_KEY, _sb });
