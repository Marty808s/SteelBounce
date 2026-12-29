// Sestaví hru a spustí server. Když se sestavení nepovede, server se nespustí.
// Použití: node deploy.js   (port a adresu jde změnit proměnnými PORT a HOST)
// Sestavená hra je ve frontend/dist; nginx ji čte ze složky nastavené v položce root.
const { spawn, spawnSync } = require('node:child_process');

const env = { ...process.env, HOST: process.env.HOST || '127.0.0.1', PORT: process.env.PORT || '5174' };
const options = { cwd: __dirname, env, stdio: 'inherit', shell: true };

const build = spawnSync('npm run build -w frontend', options);
if (build.status !== 0) {
  console.error('Sestavení hry se nepovedlo, server se nespustil.');
  process.exit(build.status || 1);
}
console.log('Hra je sestavená, spouštím server.');

const server = spawn('npm run start -w backend', options);
server.on('error', (error) => { console.error('Server nejde spustit:', error.message); process.exit(1); });
server.on('exit', (code) => process.exit(code ?? 1));
