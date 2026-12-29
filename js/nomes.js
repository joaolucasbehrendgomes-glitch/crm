// Sala: nomes. Diz se o primeiro nome e de homem, de mulher ou serve aos dois. So nomes proprios comuns, sem acento e sem sobrenome.
// O repositorio e publico: nome raro, que apontaria um cliente, fica no banco (linha "nomes|raros" de email_modelos) e entra por juntarNomes.
// Fora da lista = nao da para ter certeza de que e nome (empresa, codigo, apelido de e-mail): o e-mail sai sem nome, nunca com um nome errado.
const lista = s => new Set(s.trim().split(/\s+/));
const HOMEM = lista(`
abrao ademar adilson adriano afonso agnaldo alan alberto aldo alessandro alexandre alfredo allan aluisio alvaro amarildo anderson andre andrei andrey antonio armando arnaldo arthur artur ary augusto aureliano aurelio
beto benhur bento bernardo braulio breno bruno caetano caio carlos cassiano celino celio celso cesar charles chico chrystian cicero ciro claudio claudiomiro cleber cleberson cleiton cleyton clovis cristian cristiano
dalton daniel danilo dario davi david deivid denilson denis dinho diogo diego dionisio domingos douglas dyego eder edgar edilson edmilson edmundo edno edson eduard eduardo egon elcio elias elton emanuel emerson emilio enio enrico enzo erich erick ernani ernesto estevao eugenio evaldo evandro everton ezequiel
fabiano fabio fabricio fadi felipe felipi fernando filipe filippe flavio francisco fred frederico gabriel gaston genesio george geraldo gerson gideon gilberto gilmar gilson gilvan giovanni glauco gledson gregory guilherme gunther gustavo guto
heitor helio henrique hercules heron hernan hilton horacio hugo humberto igor israel italo itamar ivan ivo jackson jaime jair jairo james jamil jean jeferson jefferson joao joaquim joel jonas jonathan jorge jose josue juan jucelito juliano julio junior juvenal kleber
leandro leonardo leonel leonildo leopoldo lorenzo lucas luciano lucio luis luiz maicon manoel manuel marcelo marciano marcio marco marcos mario marlon mateus matheus mauricio mauro maycon michael miguel milton moacir moacyr mohamad mohamed moises murilo
nabil nei neimar nelson newton nicolas nielson nilton nivaldo omar orlando oscar osmar osvaldo oswaldo otavio pablo patricio paulo pedro plinio rafael raimundo ramon raoni raphael raul regis reginaldo reinaldo reinoldo renan renato ricardo roberto robson rodolfo rodrigo rogerio romulo ron ronaldo rony ruan ruben rubens rudimar rui ruy ryan
samuel sandro saulo sebastiao sergio sidnei silvio stefano stanley tadeu thalles thiago thomaz thyago tiago toninho tony ubirajara vagner valdemar valdinei valdir valmir valter vanderlan vanio vicente victor vilmar vinicius vitor wagner waldir walmor walter wellington wendel wesley wilian william willian willians wilson xande yuri zenildo
`);
const MULHER = lista(`
adalgisa adriana adriane agata agnes alana albertina alessandra alexandra alice alicia aline alzira amanda ana andrea andreia andressa andreza angela angelica angelita anna antonia anya aparecida ariane arlete audrey aurea
barbara beatriz berenice bernadete bety bia bianca bruna camila carina carine carla carmelina carmen carol carolina caroline cassia catarina catia cecilia celia celina charlene christiane christina christine cibele cida cintia clara clarice clarisse clarissa claudete claudia cleide clelia conceicao cristiana cristiane cristina cyntia
daiana daiane daniela daniele daniella danuza daria dayana dayane debora deborah deise denise diana doris dulce edna eduarda elaine eliana eliane elis elisa elisabeth elisangela elise elizabeth elizabete elizete eliziane ellen eloisa elza emanuelle emilia emilly erica erika estela ester eunice eva evelyn
fabiana fabiane fabiola fatima fernanda flavia franciele francielly francine francisca gabriela gaby geovana gilda gina giovana giovanna gisele gislaine gislene gizela glaucia graci graciela graciele gracielly gracy graziela grazi graziele
helen helena hellen heloisa iara ieda ignes ilda ines indiara ingrid iolanda irene isabel isabela isabella isabelle isadora isaura isis iva ivana ivete ivone ivonete izabel izabela
jackeline jacqueline jamile janaina janaine jane janete jaqueline jeanne jeniffer jennifer jessica joana joice josiane joseane joyce judite julia juliana juliane jussara
kamilla karen karina karine kariny karla karoline katia katiana keila kelly lais lara larissa laryssa laura leandra leila leticia lidia lidiane ligia lilian liliane lisa lisiane livia liziane lorena lourdes luana lucia luciana luciane luciene lucilene lucimara luisa luiza lyvia
magali magda maite manoela manoella manuela manuella mara marcela marcia margarete margarida maria mariana mariane mariele marilda marileide marilia marina marines marisa maristela marlene marli marlise marta martina mayara mayra meri mia micheli michele michelle milena mirela mirella miriam miriane monica monique morgana
nadia naiane naiara nanci nanda natacha natalia nayara neida neiva neusa neuza nicole nilsa nivea olga olivia paloma pamela patricia paula priscila rachel rafaela raisa raquel rebeca regina renata rita roberta rosa rosana rosane rosangela rosalina rose roseli rosi rosilaine rosinete
sabrina salete samira sandra sara schirlei selena silvana silvia simone solange sonia sophia soraia sthefany sueli suelen suellen suzana tais tamara tania tassiane tatiana tatiane telma teresa tereza thais thays ticiana thuany valdirene valeria valquiria vanessa vania vera veronica vilma vitoria viviane wandra yasmin zelma
`);
// servem aos dois, ou nao da para saber so pelo nome
const DOIS = lista(`
alcimar aldair ale alex alysson anice darci dira du elisson francis irani jacir jacky juci krishna leo luciani max michel neri nilse
rosemar roselei sabri tatiani vanderlei vanderley
antoni sirlei iris anair noeli
`);
// texto do banco: uma linha por lista, "h: ...", "m: ...", "d: ..." (homem, mulher, serve aos dois)
export function juntarNomes(texto) { for (const [, k, ns] of String(texto || '').matchAll(/^([hmd]):(.*)$/gm)) for (const n of ns.trim().split(/\s+/).filter(Boolean)) ({ h: HOMEM, m: MULHER, d: DOIS })[k].add(n); }
const TITULO = /^(?:dra?|sra?|profa?)\.?\s+(?=\S)/i;
const primeiro = nome => String(nome || '').trim().replace(TITULO, '').split(/\s+/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// o nome sem titulo (Dr, Dra), ou vazio quando o primeiro nome nao esta em lista nenhuma
export function nomeCerto(nome) { const p = primeiro(nome); return HOMEM.has(p) || MULHER.has(p) || DOIS.has(p) ? String(nome).trim().replace(TITULO, '') : ''; }
// "Meu amigo", "Minha amiga" ou vazio (serve aos dois, nao e nome, ou a ficha e de duas pessoas: "Ana e Beto")
export function amigoDe(nome) { const p = primeiro(nome); return /\s(?:e|&)\s/i.test(String(nome || '')) ? '' : HOMEM.has(p) ? 'Meu amigo' : MULHER.has(p) ? 'Minha amiga' : ''; }
// marcas do segundo e-mail, alem de {nome}. {como vai} e {o senhor} mudam para homem, mulher ou sem certeza
const TRATO = { 'como vai': ['Como está o amigo? Como vai o senhor e a família?', 'Como está a amiga? Como vai a senhora e a família?', 'Como estás? E a família, todo mundo bem?'], 'o senhor': ['o senhor', 'a senhora', 'ti'] };
export function porTrato(t, nome) { const a = amigoDe(nome), i = a === 'Meu amigo' ? 0 : a ? 1 : 2; return String(t).replace(/\{(como vai|o senhor)\}/g, (_, k) => TRATO[k][i]); }
// sobrou chave depois de tirar as marcas que existem: ela sairia escrita no e-mail. O banco confere a mesma coisa (segundo.sql)
export const marcaErrada = t => /[{}]/.test(String(t).replace(/\{(?:nome|como vai|o senhor)\}/g, ''));
