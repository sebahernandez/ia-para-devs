// Uso: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { globSync } from 'node:fs';
import matter from 'gray-matter';
import { checkTutorialStructure } from '~/features/posts/tutorial-structure';
import { renderMarkdown } from '~/features/posts/markdown';

const VALID = `## Resumen

Un párrafo corto.

## Qué necesitas

- Node 20

## Paso 1: instalar

Instala con \`npm i\`.

<figure>
<svg role="img" viewBox="0 0 10 10"><title>Diagrama</title><desc>Describe el flujo</desc></svg>
<figcaption>Flujo</figcaption>
</figure>

## Paso 2: configurar

<aside class="callout" data-type="tip">

**Consejo:** usa [la guía](https://example.com).

</aside>

## Un apartado extra

Texto.

## Paso 3: probar

Ejecuta las pruebas.

## Qué sigue

Más cosas.
`;

const mutate = (from: string | RegExp, to: string) => VALID.replace(from, to);
const words = (n: number) => Array.from({ length: n }, () => 'palabra').join(' ');

test('tutorial válido: sin problemas', () => {
  assert.deepEqual(checkTutorialStructure(VALID), []);
});

test('tutorial: el primer ## debe ser Resumen', () => {
  const body = mutate('## Resumen', '## Introducción');
  assert.equal(checkTutorialStructure(body).length, 1);
  assert.match(checkTutorialStructure(body)[0], /Resumen/);
});

test('tutorial: falta Qué necesitas', () => {
  const problems = checkTutorialStructure(mutate('## Qué necesitas', '## Requisitos'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Qué necesitas/);
});

test('tutorial: menos de 3 pasos', () => {
  const problems = checkTutorialStructure(mutate('## Paso 3: probar', '## Probar'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /3 secciones/);
});

test('tutorial: pasos no consecutivos', () => {
  const problems = checkTutorialStructure(mutate('## Paso 3: probar', '## Paso 4: probar'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /numerarse/);
});

test('tutorial: falta el cierre', () => {
  const problems = checkTutorialStructure(mutate('## Qué sigue', '## Final'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /cierre/);
  assert.deepEqual(checkTutorialStructure(mutate('## Qué sigue', '## Veredicto')), []);
});

test('tutorial: el diagrama necesita title y desc', () => {
  const problems = checkTutorialStructure(mutate('<desc>Describe el flujo</desc>', ''));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /<figure>/);
});

test('tutorial: falta un callout', () => {
  const body = mutate(/<aside[\s\S]*?<\/aside>/, '');
  const problems = checkTutorialStructure(body);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /callout/);
});

test('tutorial: callout con data-type inválido', () => {
  const problems = checkTutorialStructure(mutate('data-type="tip"', 'data-type="nota"'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /inválido/);
});

test('tutorial: párrafo de más de 80 palabras', () => {
  const problems = checkTutorialStructure(mutate('Texto.', words(81)));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /81 palabras/);
  assert.match(problems[0], /palabra palabra/);
});

test('tutorial: párrafo de 80 palabras, código, listas y URLs no cuentan', () => {
  const url = `[${words(70)}](https://example.com/${'x'.repeat(500)})`;
  const body = mutate('Texto.', `${words(80)}\n\n- ${words(100)}\n\n\`\`\`md\n## Paso 9: falso\n${words(100)}\n\`\`\`\n\nCorto ${url}`);
  assert.deepEqual(checkTutorialStructure(body), []);
});

test('tutorial: el texto dentro de un callout sí cuenta', () => {
  const body = mutate('usa [la guía](https://example.com).', words(81));
  assert.equal(checkTutorialStructure(body).length, 1);
});

test('renderMarkdown: un callout conserva el formato markdown interno', async () => {
  const html = await renderMarkdown(
    '<aside class="callout" data-type="tip">\n\n**Consejo:** usa `npm` y [un enlace](https://example.com).\n\n</aside>\n',
  );
  assert.match(html, /<aside class="callout" data-type="tip">/);
  const inner = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'));
  for (const tag of ['<p>', '<strong>', '<code>', '<a href=']) assert.ok(inner.includes(tag), tag);
});

test('tutoriales publicados: cumplen el estándar de estructura', () => {
  const failures: string[] = [];
  for (const file of globSync('src/content/posts/*.md')) {
    const { data, content } = matter(readFileSync(file, 'utf8'));
    if (data.category !== 'tutorial') continue;
    for (const problem of checkTutorialStructure(content)) failures.push(`${file}: ${problem}`);
  }
  assert.deepEqual(failures, [], `\n${failures.join('\n')}\n`);
});
