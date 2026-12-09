// Comprueba que el cuerpo markdown de un tutorial cumpla el estándar editorial.
// Devuelve un mensaje por cada regla incumplida; lista vacía = cumple.

const MAX_PARAGRAPH_WORDS = 80;
const CALLOUT_TYPES = ['tip', 'warning', 'example'];
const RAW_BLOCK_TAGS = ['figure', 'svg', 'iframe', 'div', 'pre', 'table', 'details', 'style', 'script'];

/** Reemplaza los bloques de código con fence por líneas vacías (conserva el número de líneas). */
function stripFences(body: string): string[] {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
      out.push('');
    } else if (m) {
      fence = m[1];
      out.push('');
    } else {
      out.push(line);
    }
  }
  return out;
}

function h2Titles(lines: string[]): string[] {
  return lines.flatMap((l) => {
    const m = l.match(/^ {0,3}## +(.*?)\s*#*\s*$/);
    return m ? [m[1]] : [];
  });
}

/** Párrafos de prosa: sin código, títulos, tablas, listas, citas ni HTML en bruto. */
function proseParagraphs(lines: string[]): string[] {
  const paragraphs: string[] = [];
  let current: string[] = [];
  let skipBlock = false;
  let rawTag: string | null = null;

  const flush = () => {
    if (current.length) paragraphs.push(current.join(' '));
    current = [];
    skipBlock = false;
  };

  for (const line of lines) {
    if (rawTag) {
      if (new RegExp(`</${rawTag}\\s*>`, 'i').test(line)) rawTag = null;
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    if (skipBlock) continue;
    if (current.length === 0) {
      const t = line.trimStart();
      const raw = t.match(/^<([a-z][a-z0-9-]*)/i);
      if (raw) {
        const tag = raw[1].toLowerCase();
        if (RAW_BLOCK_TAGS.includes(tag) && !new RegExp(`</${tag}\\s*>`, 'i').test(t)) rawTag = tag;
        skipBlock = true;
        continue;
      }
      if (
        /^<\//.test(t) ||
        /^(#{1,6}\s|\||>|[-*+]\s|\d+[.)]\s)/.test(t) ||
        /^(-{3,}|\*{3,}|_{3,})\s*$/.test(t) ||
        /^( {4}|\t)/.test(line)
      ) {
        skipBlock = true;
        continue;
      }
    }
    current.push(line.trim());
  }
  flush();
  return paragraphs;
}

export function checkTutorialStructure(body: string): string[] {
  const problems: string[] = [];
  const lines = stripFences(body);
  const text = lines.join('\n');
  const titles = h2Titles(lines);

  if (!titles[0]?.startsWith('Resumen')) {
    problems.push('El primer título "##" debe empezar con "Resumen".');
  }
  if (!titles.some((t) => t.startsWith('Qué necesitas'))) {
    problems.push('Falta una sección "## Qué necesitas".');
  }

  const steps = titles.flatMap((t) => {
    const m = t.match(/^Paso\s+(\d+)\s*:/);
    return m ? [Number(m[1])] : [];
  });
  if (steps.length < 3) {
    problems.push(`Hacen falta al menos 3 secciones "## Paso N:" (hay ${steps.length}).`);
  } else if (steps.some((n, i) => n !== i + 1)) {
    problems.push(`Los pasos deben numerarse 1, 2, 3… en orden (hay: ${steps.join(', ')}).`);
  }

  if (!titles.some((t) => t.startsWith('Qué sigue') || t.startsWith('Veredicto'))) {
    problems.push('Falta una sección de cierre "## Qué sigue" o "## Veredicto".');
  }

  const figures = text.match(/<figure[\s>][\s\S]*?<\/figure>/gi) ?? [];
  const hasDiagram = figures.some((f) => /<svg[\s>]/i.test(f) && /<title[\s>]/i.test(f) && /<desc[\s>]/i.test(f));
  if (!hasDiagram) {
    problems.push('Falta un <figure> con un <svg> que tenga <title> y <desc>.');
  }

  const asides = text.match(/<aside\b[^>]*>/gi) ?? [];
  const callouts = asides.filter((a) => /class="callout"/.test(a));
  if (callouts.length === 0) {
    problems.push('Falta un bloque <aside class="callout"> (tip, warning o example).');
  }
  for (const tag of callouts) {
    const type = tag.match(/data-type="([^"]*)"/)?.[1];
    if (!type || !CALLOUT_TYPES.includes(type)) {
      problems.push(`Bloque callout con data-type inválido o ausente (${type ?? 'sin data-type'}): ${tag}`);
    }
  }

  for (const p of proseParagraphs(lines)) {
    const words = p.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').split(/\s+/).filter(Boolean);
    if (words.length > MAX_PARAGRAPH_WORDS) {
      problems.push(
        `Párrafo de ${words.length} palabras (máximo ${MAX_PARAGRAPH_WORDS}): "${words.slice(0, 8).join(' ')}…"`,
      );
    }
  }

  return problems;
}
