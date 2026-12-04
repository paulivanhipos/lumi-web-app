// Run with:  node src/test-access.js   (needs: npm install, tau-prolog)
const pl = require('tau-prolog');
const fs = require('fs');
const path = require('path');

const program = fs.readFileSync(path.join(__dirname, 'access.pl'), 'utf8');

// Access test table: [person, entry, expected level, why]
const TABLE = [
  ['alice', 'e2', 'full',      'family protocol has full on tag family'],
  ['bob',   'e2', 'summary',   'friends protocol has summary on tag family'],
  ['bob',   'e1', 'existence', 'friends protocol has existence on tag diary'],
  ['dave',  'e2', 'none',      'no protocol, denied everything'],
  ['carol', 'e3', 'full',      'legal protocol has full on tag finance'],
  ['alice', 'e3', 'none',      'no grant for tag finance, denied by default'],
  ['carol', 'e2', 'none',      'legal has no grant on tag family'],
  ['zed',   'e2', 'none',      'not a registered person'],
  ['alice', 'e4', 'full',      'highest level wins (family full)'],
  ['bob',   'e4', 'summary',   'highest level wins (summary > existence)'],
];

function ask(session, goal) {
  return new Promise((resolve, reject) => {
    session.query(goal, {
      success: () => session.answer({
        success: a => resolve(a),
        fail: () => resolve(null),
        error: e => reject(new Error(String(e))),
        limit: () => resolve(null),
      }),
      error: e => reject(new Error(String(e))),
    });
  });
}

(async () => {
  const session = pl.create(1000);

  // 1. The Prolog file loads without errors
  await new Promise((resolve, reject) =>
    session.consult(program, { success: resolve, error: e => reject(new Error('Load error: ' + e)) }));
  console.log('  ok - access.pl loads without errors');

  // 2. Access test table
  let failed = 0;
  for (const [person, entry, expected, why] of TABLE) {
    const ans = await ask(session, `access_level(${person}, ${entry}, L).`);
    const got = ans ? ans.lookup('L').id : '(no answer)';
    const pass = got === expected;
    if (!pass) failed++;
    console.log(`  ${pass ? 'ok' : 'FAIL'} - ${person} on ${entry}: ${got}` +
      (pass ? '' : ` (expected ${expected})`) + `  [${why}]`);
  }

  console.log(`\n${TABLE.length - failed}/${TABLE.length} access rows passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
