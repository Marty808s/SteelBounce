const { exec } = require('child_process');

exec('npm run build -w frontend');
console.log('Frontend built');
exec('HOST=127.0.0.1 PORT=5174 npm run start -w backend');
console.log('Backend started');