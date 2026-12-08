import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Build an executable JAR; starting and stopping it remains the test fixture's responsibility.
const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
const windows = process.platform === 'win32';
const command = windows ? (process.env['ComSpec'] ?? 'cmd.exe') : 'bash';
const args = windows
  ? ['/d', '/s', '/c', '.\\gradlew.bat bootJar --console=plain']
  : ['./gradlew', 'bootJar', '--console=plain'];
const result = spawnSync(command, args, { cwd: backend, stdio: 'inherit', windowsHide: true });
if (result.error) console.error('Could not build the backend JAR:', result.error.message);
process.exitCode = result.status ?? 1;
