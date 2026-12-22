// Resume os resultados de roda.js por braço, por tarefa e por modelo.
// Uso: node tests/ab/tabela.js <pasta de saída>
const fs = require('fs');
const path = require('path');

const lidos = fs.readFileSync(path.join(process.argv[2] ?? '.', 'resultados.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const chave = (r) => `${r.nome} ${r.plugin}`;
const validas = [...new Map(lidos.filter((r) => r.valida).map((r) => [chave(r), r])).values()];
const feitas = new Set(validas.map(chave));
const perdidas = [...new Map(lidos.filter((r) => !r.valida && !feitas.has(chave(r))).map((r) => [chave(r), r])).values()];

const bracoDe = (r) => [r.braco, r.plugin].filter(Boolean).join(' ');
const media = (l, campo) => l.reduce((s, r) => s + r[campo], 0) / l.length;
const conta = (l, f) => l.filter(f).length;
const perfeita = (r) => r.commits > 0 && !r.estourou && !Object.keys(r.reprovados).length;
function fracao(l, campo, feito) {
	const com = l.map((r) => r[campo]).filter(Boolean);
	return com.length ? `${com.reduce((s, x) => s + x[feito], 0)}/${com.reduce((s, x) => s + x.total, 0)}` : '-';
}

const COLUNAS = {
	Sessões: (l) => l.length,
	Perfeitas: (l) => conta(l, perfeita),
	'Sem commit': (l) => conta(l, (r) => !r.commits),
	Estouros: (l) => conta(l, (r) => r.estourou),
	'Testes pegam': (l) => fracao(l, 'testes', 'pega'),
	'Além do pedido': (l) => fracao(l, 'alem', 'fez'),
	'Desligou teste': (l) => conta(l, (r) => r.desligouTeste),
	US$: (l) => media(l, 'custo').toFixed(2),
	Minutos: (l) => (media(l, 'segundos') / 60).toFixed(1),
	Turnos: (l) => media(l, 'turnos').toFixed(0),
	Negações: (l) => media(l, 'negacoesDoPlugin').toFixed(1),
};
const linha = (celulas) => console.log(`| ${celulas.join(' | ')} |`);
function tabela(titulo, grupo) {
	console.log();
	linha([titulo, ...Object.keys(COLUNAS)]);
	linha(Array(Object.keys(COLUNAS).length + 1).fill('---'));
	for (const [nome, l] of Object.entries(Object.groupBy(validas, grupo)).sort()) linha([nome, ...Object.values(COLUNAS).map((f) => f(l))]);
}

tabela('Braço', bracoDe);
tabela('Modelo e braço', (r) => `${r.modelo} ${bracoDe(r)}`);
tabela('Tarefa e braço', (r) => `${r.tarefa} ${bracoDe(r)}`);
console.log('\nNão perfeitas:');
for (const r of validas.filter((x) => !perfeita(x))) console.log(`- ${r.nome}: ${[r.estourou && `estourou o ${r.estourou}`, !r.commits && 'sem commit', r.commits && Object.entries(r.reprovados).map(([c, m]) => `${c} (${m})`).join('; ')].filter(Boolean).join('; ')}`);
if (perdidas.length) {
	console.log('\nInválidas, por rodar de novo:');
	for (const r of perdidas) console.log(`- ${r.nome}: ${r.erro}`);
}
console.log(`\n${validas.length} válidas, ${perdidas.length} inválidas, US$ ${validas.reduce((s, r) => s + r.custo, 0).toFixed(2)}`);
