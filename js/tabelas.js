// Uma funcao por tabela do banco. Todo acesso a uma tabela passa por aqui, entao "quem usa a tabela X" = "quem chama tabelaX()".
import { _sb } from './config.js';

export const tabelaClientes = () => _sb.from('clientes');
export const tabelaDadosFinanceiros = () => _sb.from('dados_financeiros');
export const tabelaImoveis = () => _sb.from('imoveis');
export const tabelaInteracoes = () => _sb.from('interacoes');
export const tabelaLogAtividades = () => _sb.from('log_atividades');
export const tabelaNotas = () => _sb.from('notas');
export const tabelaProfiles = () => _sb.from('profiles');
export const tabelaVisitas = () => _sb.from('visitas');
export const tabelaConversas = () => _sb.from('conversas');
export const tabelaMensagens = () => _sb.from('mensagens');
export const tabelaResumos = () => _sb.from('conversa_resumos');
export const tabelaFollowUps = () => _sb.from('follow_ups');
export const tabelaModelos = () => _sb.from('email_modelos');
export const tabelaEnviados = () => _sb.from('emails_enviados');
export const tabelaLinks = () => _sb.from('email_links');
export const tabelaSegundo = () => _sb.from('email_segundo');
export const tabelaRespostas = () => _sb.from('email_respostas');
export const tabelaCampanhas = () => _sb.from('email_campanhas');
export const tabelaParados = () => _sb.from('email_parados');
export const tabelaLembretes = () => _sb.from('lembretes');
export const tabelaPropostas = () => _sb.from('propostas');
export const tabelaLixeira = () => _sb.from('lixeira');
export const tabelaProprietarios = () => _sb.from('imovel_proprietarios');
export const tabelaPareceres = () => _sb.from('conversa_pareceres');
export const tabelaNaoAprovados = () => _sb.from('emails_nao_aprovados');
export const tabelaDocumentos = () => _sb.from('imovel_documentos');
export const tabelaFotos = () => _sb.from('imovel_fotos');   // a primeira na ordem e a capa
export const pastaDocumentos = () => _sb.storage.from('imoveis-documentos');   // so o dono do imovel abre
export const pastaFotos = () => _sb.storage.from('imoveis-fotos');   // pasta privada: so abre com endereco assinado

Object.assign(window, { tabelaClientes, tabelaDadosFinanceiros, tabelaImoveis, tabelaInteracoes, tabelaLogAtividades, tabelaNotas, tabelaProfiles, tabelaVisitas, tabelaConversas, tabelaMensagens, tabelaResumos });
