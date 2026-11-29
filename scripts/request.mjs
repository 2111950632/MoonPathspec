import { invoke } from '../host.mjs';
import { readText } from '../io.mjs';

process.stderr.on('error', () => { process.exitCode = 2; });
process.stdout.on('error', error => {
  process.exitCode = 2;
  process.stderr.write(`moonpathspec: Cannot write stdout: ${error.message}\n`);
});
try {
  const input = readText('-');
  const request = JSON.parse(input.startsWith('\uFEFF') ? input.slice(1) : input);
  process.stdout.write(JSON.stringify(invoke(request)) + '\n');
} catch (error) {
  process.stdout.write(JSON.stringify({ schema_version: 1, exit_code: 2, selected: [], error: { code: 'host_error', message: error.message } }) + '\n');
  process.exitCode = 2;
}
