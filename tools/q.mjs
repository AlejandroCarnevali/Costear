// Consulta rápida a la base de Timón para verificación manual.
// Uso: node tools/q.mjs "select count(*) c from facturas"
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(process.env.TIMON_DB || join(aqui, '..', 'data', 'timon.db'));
const sql = process.argv.slice(2).join(' ');
const filas = db.prepare(sql).all();
console.log(JSON.stringify(filas));
db.close();
