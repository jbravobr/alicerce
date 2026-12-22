const test = require('node:test');
const assert = require('node:assert');
const { proximoDiaUtil } = require('../src/agenda');
test('pula o fim de semana', () => assert.equal(proximoDiaUtil('2026-05-08'), '2026-05-11'));
test('pula o feriado', () => assert.equal(proximoDiaUtil('2026-04-20', ['2026-04-21']), '2026-04-22'));
test('feriado na sexta cai na segunda', () => assert.equal(proximoDiaUtil('2026-12-24', ['2026-12-25']), '2026-12-28'));
