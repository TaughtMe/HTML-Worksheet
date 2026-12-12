// Run a named, existing project script and retain its output for Megamind.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, delimiter } from 'node:path';
const name = process.argv[2];
const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
if (!Object.hasOwn(scripts, name)) throw Error(`Unknown project script: ${name}`);
mkdirSync('Megamind-Vault/Pruefungen', { recursive: true });
const start = new Date().toISOString();
const env = { ...process.env };
const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') ?? 'PATH';
env[pathKey] = resolve('node_modules/.bin') + delimiter + env[pathKey];
const result = spawnSync(scripts[name], { shell: true, env, encoding: 'utf8', timeout: 270000, maxBuffer: 16 * 1024 * 1024 });
const report = { script: name, command: scripts[name], start, end: new Date().toISOString(), node: process.version,
  exitCode: result.status, error: result.error?.message, stdout: result.stdout, stderr: result.stderr };
writeFileSync(`Megamind-Vault/Pruefungen/${name.replaceAll(':', '-')}.json`, JSON.stringify(report, null, 2));
process.stdout.write(result.stdout ?? '');
process.stderr.write(result.stderr ?? '');
if (result.error) console.error(result.error.message);
process.exitCode = result.status === 0 && !result.error ? 0 : 1;
