// Admin commands for the server's database.
//   node server/cli.js list-users
//   node server/cli.js reset-password <username> [new-password]   (prints a generated one if omitted)
//   node server/cli.js backup                                       (writes a consistent copy to the data folder)
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDb} from './db.js';
import {Auth, randomPassword} from './auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
const db = openDb(path.join(DATA_DIR, 'hms.db'));
const auth = new Auth(db);
const [cmd, user, pw] = process.argv.slice(2);

try {
  if (cmd === 'list-users') {
    for (const u of auth.list()) console.log(`${u.username.padEnd(12)} ${u.role.padEnd(20)} ${u.active ? 'active' : 'disabled'}  ${u.name}`);
  } else if (cmd === 'reset-password' && user) {
    const next = pw || randomPassword();
    auth.setPassword(user, next);
    console.log(`Password for ${user} reset${pw ? '' : ` to: ${next}`}. Their other sessions were signed out.`);
  } else if (cmd === 'backup') {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const out = path.join(DATA_DIR, `backup-${stamp}.db`);
    db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
    console.log(`Backup written to ${out}`);
  } else {
    console.log('Usage:\n  node server/cli.js list-users\n  node server/cli.js reset-password <username> [new-password]\n  node server/cli.js backup');
    process.exitCode = 1;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.close();
}
