const { spawn } = require('child_process');

const child = spawn('npx', ['ts-node', 'src/app.ts'], {
  stdio: 'inherit',
  shell: true
});

child.on('error', (error) => {
  console.error('Failed to start:', error);
});