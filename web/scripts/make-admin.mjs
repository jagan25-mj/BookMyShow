// Makes an existing account an admin and a member of every organizer.
// Usage: node --env-file=.env.local scripts/make-admin.mjs someone@example.com
import pg from 'pg';

const email = process.argv[2];
if (!email) throw new Error('Usage: make-admin.mjs <email of a signed-up user>');
const c = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await c.connect();
const { rows } = await c.query(`update profiles set role = 'admin' where lower(email) = lower($1) returning user_id`, [email]);
if (!rows.length) console.log('No profile with that email. Sign in once on the site first, then run this again.');
else {
  await c.query('insert into organizer_members (organizer_id, user_id) select id, $1 from organizers on conflict do nothing', [rows[0].user_id]);
  console.log(`${email} is now an admin.`);
}
await c.end();
