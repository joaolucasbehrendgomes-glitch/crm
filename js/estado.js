// Estado compartilhado (antes eram variaveis `let` globais do script unico).
export const S = {};
S._sbSession = null; // original: linha 1299
S.currentUser = null; // original: linha 1300
S.currentProfile = null; // original: linha 1301
S.DB = []; // original: linha 1408
S.VIS = []; // original: linha 1409
S.editId = null; // original: linha 1410
S.activeClient = null; // original: linha 1410
S.filterStatus = ''; // original: linha 1410
S.searchQ = ''; // original: linha 1410
S.curLayout = localStorage.getItem('crm_layout')||'c'; // original: linha 1411
S.curPalette = localStorage.getItem('crm_palette')||'dark'; // original: linha 1412
S.sbOnline = false; // original: linha 1413
S.em2Contacts = { crm: [], csv: [], manual: [] }; // original: linha 2025
S.em2ActiveTab = 'crm'; // original: linha 2026
S.deferredPrompt = null; // original: linha 2410
S._pwaDismissTimer = null; // original: linha 2419
S.histSelType = 'ligacao'; // original: linha 2722
S._confirmCallback = null; // original: linha 2904
S.IMOVEIS = []; // original: linha 2974
S.DOCUMENTOS = new Map(); // imovel -> quantos documentos
S.fotosEstado = 'lendo'; // leitura de imovel_fotos: 'lendo' | 'ok' | 'falhou'
S.PROPRIETARIOS = new Map(); // imovel -> a parte privada (nome, telefone, email, endereco, custos, anotacoes): so os do proprio corretor (ou todos, para o admin)
S.LEMBRETES = []; S.lembretesFalhou = false;
S.clientesLidos = false; // a lista de clientes ja veio do banco ao menos uma vez
S.conversaPendente = null; // conversa que vira cliente quando a ficha for salva
S.salvandoCliente = false; S.salvandoImovel = false; S.filtroSituacao = ''; S.fichaImovel = 0; S.fotosPresas = false; S.propFalhou = false; S.propIncerto = null; S.antesPriv = {};
S.editImovelId = null; // original: linha 2975
S._usuarios = []; // original: linha 3293
S._finDataId = null; // original: linha 3294

// Como antes: as variaveis continuam visiveis como window.NOME (o codigo antigo e os testes leem DB, VIS, currentUser...).
for (const k of Object.keys(S)) Object.defineProperty(window, k, { get() { return S[k]; }, set(v) { S[k] = v; }, configurable: true });
