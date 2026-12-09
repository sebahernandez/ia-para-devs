import { Pool } from '@neondatabase/serverless';

// One-off: renames the tag 'opinión' to 'opinion'.
// Posts are repointed to the new tag before the old one is deleted, so this
// also merges correctly if an 'opinion' tag already exists. Deleting the old
// tag clears its post_tags rows through ON DELETE CASCADE. Safe to re-run: it
// does nothing once 'opinión' is gone.
const OLD = 'opinión';
const NEW = 'opinion';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO tags (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [NEW]);
    const moved = await client.query(
      `INSERT INTO post_tags (post_id, tag_id)
       SELECT pt.post_id, n.id
       FROM post_tags pt
       JOIN tags o ON o.id = pt.tag_id AND o.name = $1
       CROSS JOIN tags n
       WHERE n.name = $2
       ON CONFLICT DO NOTHING`,
      [OLD, NEW]
    );
    const removed = await client.query('DELETE FROM tags WHERE name = $1', [OLD]);
    await client.query('COMMIT');
    console.log(`Posts retagged: ${moved.rowCount}. Old tag rows removed: ${removed.rowCount}.`);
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
