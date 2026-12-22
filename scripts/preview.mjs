// A copy of the app for showing it to somebody, apart from the public address.
//   node scripts/preview.mjs                      builds, checks and opens it on this computer (http://localhost:4180)
//   node scripts/preview.mjs --channel <name>     builds, checks and prints what a Firebase preview channel would do
//   node scripts/preview.mjs --channel <name> --publish --project <id>
//                                                 the same, and publishes that channel. It never touches the live address.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const args = process.argv.slice(2);
const value = (flag) => { const i = args.indexOf(flag); return i < 0 ? null : args[i + 1]; };
const fail = (message) => { console.error(`✗ ${message}`); process.exit(1); };
const channel = value('--channel');
// "live" is the name Firebase gives to the public address.
if (args.includes('--channel') && (!/^[a-z0-9][a-z0-9-]{1,30}$/u.test(channel ?? '') || channel === 'live')) fail('Give the channel a short name in lower case, such as "prueba-docentes". "live" is the public address and is not allowed here.');

if (!args.includes('--no-build')) execFileSync('npm', ['run', 'build'], { stdio: 'inherit', shell: process.platform === 'win32' });

const files = readdirSync('dist', { recursive: true }).map((f) => join('dist', String(f))).filter((f) => statSync(f).isFile());
const needed = ['index.html', 'classic.html', 'ocr/pp-det.onnx', 'ocr/pp-rec.onnx', 'ocr/formula-encoder.onnx', 'demo/lecture-es.mp4', 'demo/lecture-es.json', 'demo/code-es.mp4', 'demo/formula-es.mp4', 'study/a.json', 'study/b.json', 'voice/NOTICE-svox-pico.txt'];
for (const f of needed) if (!existsSync(join('dist', f))) fail(`dist/${f} is missing.`);
const text = files.filter((f) => /\.(?:html|js|json|css|txt|vtt)$/u.test(f));
for (const f of text) {
  const body = readFileSync(f, 'utf8');
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key"|\bsk-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}/u.test(body)) fail(`${f} looks as if it held a secret.`);
}
if (files.some((f) => f.includes('privado'))) fail('The private folder is in the build.');
const size = files.filter((f) => !f.endsWith('.map')).reduce((sum, f) => sum + statSync(f).size, 0);
console.log(`✓ ${files.length} files, ${(size / 1e6).toFixed(0)} MB without the source maps, which are not published. No private folder and no secrets found.`);
console.log('  A visitor downloads less than 1 MB to open an example, and 46 MB the first time they analyse a video (41 more if it has formulas).');

if (!channel) {
  const { url, close } = await serve(['dist'], Number(value('--port') ?? 4180));
  console.log(`✓ Open ${url.replace('127.0.0.1', 'localhost')} — Ctrl+C to stop. Only this computer can see it.`);
  process.on('SIGINT', () => { close(); process.exit(0); });
} else {
  const project = value('--project');
  const command = ['--yes', 'firebase-tools@latest', 'hosting:channel:deploy', channel, '--expires', value('--expires') ?? '7d', '--project', project ?? '<your-project-id>'];
  console.log(`\nWhat would run:\n  npx ${command.join(' ')}\nIt makes a separate address that stops working after the time given. Anyone with the address can open it.\nTo remove it sooner: npx firebase-tools hosting:channel:delete ${channel} --project ${project ?? '<your-project-id>'}`);
  if (!args.includes('--publish')) console.log('\nNothing has been published. Add --publish and --project <id> to do it, after "npx firebase-tools login".');
  else if (!project) fail('Publishing needs --project <id>.');
  else process.exit(spawnSync('npx', command, { stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1);
}
