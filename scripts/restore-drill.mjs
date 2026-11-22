// Backup restore drill (PRD section 9: "daily automated backups with tested restore").
//
// Copies this laptop's whole database out (as a backup file would be), restores it into a
// brand-new empty database, and checks that every school table has the same number of rows.
// The copy is thrown away at the end. Run by hand:  npm run test:restore
// Needs Docker Desktop and the local database running (npm run db:start).
import { execFileSync } from "node:child_process";

const CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_wardwise";
const DRILL = "restore_drill";
const sh = (args, input) =>
  execFileSync("docker", ["exec", "-i", CONTAINER, ...args], { input, maxBuffer: 1 << 30 }).toString();
const psql = (db, sql) => sh(["psql", "-U", "postgres", "-d", db, "-At", "-c", sql]).trim();

const tables = psql(
  "postgres",
  "select string_agg(format('%I.%I', schemaname, tablename), ' ' order by schemaname, tablename) from pg_tables where schemaname in ('public', 'platform')",
).split(" ");
const counts = (db) =>
  Object.fromEntries(tables.map((t) => [t, Number(psql(db, `select count(*) from ${t}`))]));

console.log(`1. Counting rows in ${tables.length} tables…`);
const before = counts("postgres");

console.log("2. Making a backup of the whole database…");
const started = Date.now();
sh(["sh", "-c", "pg_dump -U postgres -Fc -f /tmp/wardwise-drill.dump postgres"]);
const size = sh(["sh", "-c", "stat -c %s /tmp/wardwise-drill.dump"]).trim();
console.log(`   Backup is ${(Number(size) / 1024 / 1024).toFixed(1)} MB (${((Date.now() - started) / 1000).toFixed(1)} s).`);
// The database stays in use while the backup is made (as a school's will), so a table may
// grow during it. The restored count must be between the counts before and after the backup.
const afterBackup = counts("postgres");

console.log("3. Restoring it into a brand-new empty database…");
psql("postgres", `drop database if exists ${DRILL}`);
psql("postgres", `create database ${DRILL}`);
const t0 = Date.now();
try {
  sh(["sh", "-c", `pg_restore -U postgres -d ${DRILL} --no-owner /tmp/wardwise-drill.dump 2>/tmp/restore.log; true`]);
  console.log(`   Restored in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);

  console.log("4. Comparing every table…");
  const after = counts(DRILL);
  const wrong = tables.filter((t) => after[t] < before[t] || after[t] > afterBackup[t]);
  const busy = tables.filter((t) => before[t] !== afterBackup[t]);
  if (busy.length) console.log(`   In use during the backup (rows added meanwhile): ${busy.join(", ")}`);
  const rows = Object.values(before).reduce((a, b) => a + b, 0);
  for (const t of wrong) console.log(`   ${t}: ${before[t]} before, ${after[t]} after the restore`);
  const rls = psql(DRILL, "select count(*) from pg_tables where schemaname = 'public' and not rowsecurity");
  if (rls !== "0") console.log(`   ${rls} tables lost row-level security in the restore`);
  if (wrong.length || rls !== "0") {
    console.log("FAILED: the restore does not match.");
    process.exitCode = 1;
  } else {
    console.log(`PASSED: all ${tables.length} tables (${rows} rows) match, with row-level security still on.`);
  }
} finally {
  psql("postgres", `drop database if exists ${DRILL}`);
  sh(["sh", "-c", "rm -f /tmp/wardwise-drill.dump /tmp/restore.log"]);
}
