import { Pool } from '@neondatabase/serverless';

// One-off: renames the category slug 'opinión' to 'opinion'.
// posts.category_slug references categories.slug without ON UPDATE CASCADE, so
// the row is copied under the new slug, posts are repointed, and the old row
// is removed, all in one transaction. Safe to re-run: it does nothing once
// 'opinión' is gone.
const OLD = 'opinión';
const NEW = 'opinion';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO categories (slug, label, description, accent_class, sort_order)
       SELECT $2, label, description, accent_class, sort_order
       FROM categories WHERE slug = $1
       ON CONFLICT (slug) DO NOTHING`,
      [OLD, NEW]
    );
    const moved = await client.query(
      'UPDATE posts SET category_slug = $2 WHERE category_slug = $1',
      [OLD, NEW]
    );
    const removed = await client.query('DELETE FROM categories WHERE slug = $1', [OLD]);
    await client.query('COMMIT');
    console.log(`Posts moved: ${moved.rowCount}. Old category rows removed: ${removed.rowCount}.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
