// Exports the posts of a category that live only in the database to
// src/content/posts/<slug>.md, so they can be edited and sent back with update-post.ts.
// Read-only on the database. Never overwrites an existing source file.
// Usage: npx tsx scripts/export-posts.ts <category>
process.loadEnvFile('.env');

import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const CATEGORY = process.argv[2];
if (!CATEGORY) {
  console.error('Uso: npx tsx scripts/export-posts.ts <categoria>');
  process.exit(1);
}

async function main() {
  const { listAllPostsForAdmin, getPostForEdit } = await import('../src/features/posts/admin');
  const dir = path.join(import.meta.dirname, '..', 'src', 'content', 'posts');

  for (const row of await listAllPostsForAdmin()) {
    if (row.categorySlug !== CATEGORY) continue;
    const file = path.join(dir, `${row.slug}.md`);
    if (existsSync(file)) {
      console.log(`omitido (ya existe): ${row.slug}`);
      continue;
    }
    const post = await getPostForEdit(row.id);
    if (!post) continue;
    const frontmatter = {
      title: post.title,
      description: post.description,
      pubDate: new Date(post.pubDate).toISOString().slice(0, 10),
      category: post.categorySlug,
      tags: post.tags,
      author: post.author,
    };
    writeFileSync(file, matter.stringify(`\n${post.contentMd.trim()}\n`, frontmatter));
    console.log(`exportado: ${row.slug} (post ${post.id}${post.draft ? ', borrador' : ''})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
