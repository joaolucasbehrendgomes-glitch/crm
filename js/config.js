// Sala: config. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.


// ======= SUPABASE CONFIG =======
export const SB_URL = 'https://acxkubuwfwdxmkrykbds.supabase.co';
export const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFjeGt1YnV3ZndkeG1rcnlrYmRzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMwODAyMjUsImV4cCI6MjA4ODY1NjIyNX0.4ouBTgDZ-PE7ugHtMOVIqaPpeAbLEjVdz8v3Q3cMlFo';

// Link do e-mail de "esqueci minha senha": lido aqui e tirado do endereco ANTES de criar o cliente.
// null = abertura normal; { access_token, refresh_token } = link a abrir (js/senha.js); { erro } = vencido ou ja usado.
export const chegada = (() => {
  const h = new URLSearchParams(location.hash.slice(1));
  if(h.get('type') === 'recovery' && h.get('access_token')) return { access_token: h.get('access_token'), refresh_token: h.get('refresh_token') || '' };
  if(h.get('error_code') || h.get('error')) return { erro: h.get('error_code') || h.get('error') };
  return null;
})();
if(chegada) history.replaceState(null, '', location.pathname + location.search);

// ======= SUPABASE SDK CLIENT =======
export const _sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { detectSessionInUrl: !chegada } });

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { SB_URL, SB_KEY, _sb });
