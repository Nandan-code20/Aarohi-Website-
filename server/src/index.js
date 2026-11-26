const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');
const app = createApp({ limitScale: config.rateLimitScale });
require('./lib/instagram').start();   // background Instagram feed (does nothing unless INSTAGRAM_ACCESS_TOKEN is set)
let server;
// AUTO_SEED / INITIAL_ADMIN_*: first start on hosting without a command line (lib/first-run.js), then listen
require('./lib/first-run').firstRun()
  .catch((e) => console.error('[first-run] failed:', e.message))
  .finally(() => { server = app.listen(config.port, config.host, () => console.log(`Aarohi server on ${config.appUrl} (${config.host || 'all addresses'}:${config.port}, ${config.nodeEnv})`)); });

// Stop cleanly when systemd / pm2 / Ctrl+C asks: finish open requests, then close the database (no half-written WAL).
let stopping = false;
function stop(signal) {
  if (stopping) return; stopping = true;
  console.log(`[${signal}] stopping…`);
  const force = setTimeout(() => { console.error('Requests still open after 10 s; stopping anyway.'); db.close(); process.exit(1); }, 10000);
  force.unref();
  if (!server) { db.close(); process.exit(0); }
  server.close(() => { db.close(); console.log('Stopped.'); process.exit(0); });
  server.closeIdleConnections && server.closeIdleConnections();
}
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
