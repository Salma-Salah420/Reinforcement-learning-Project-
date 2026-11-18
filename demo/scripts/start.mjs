import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const vite = 'node_modules/vite/bin/vite.js';
const development = process.argv.includes('--dev') || !existsSync('dist/index.html');
const port = development ? 5173 : 4173;
const url = `http://127.0.0.1:${port}/`;

async function projectIsReady() {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(1000)});
    return response.ok && (await response.text()).includes('Galaa Square');
  } catch {
    return false;
  }
}

function openProject() {
  console.log(`Galaa Square is running at ${url}`);
  if (process.argv.includes('--no-open')) return;
  spawn('cmd.exe', ['/d', '/c', 'start', '""', url], {
    windowsHide: true, stdio: 'ignore',
  }).unref();
}

if (await projectIsReady()) {
  openProject();
} else {
  if (development && !existsSync(vite)) {
    console.error('Development dependencies are missing. Run npm ci inside demo first, or use start.bat to open the included production build.');
    process.exit(1);
  }
  const args = development
    ? [vite, '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    : ['scripts/serve-dist.mjs'];
  const server = spawn(process.execPath, args, {cwd: root, stdio: 'inherit', windowsHide: true});
  server.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.on('exit', code => {process.exitCode = code ?? 1;});
  let opened = false;
  for (let attempt = 0; attempt < 40 && server.exitCode === null; attempt++) {
    if (await projectIsReady()) {
      openProject();
      opened = true;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!opened && server.exitCode === null) {
    console.error(`The project did not become ready at ${url}. Check the server output above.`);
    server.kill();
    process.exitCode = 1;
  }
}
