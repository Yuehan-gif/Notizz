import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();
const apiDir = path.join(projectRoot, 'src', 'app', 'api');
const backupDir = path.join(projectRoot, '.static-export-api-backup');
const nextCli = path.join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');

let movedApi = false;

try {
  if (fs.existsSync(apiDir)) {
    if (fs.existsSync(backupDir)) {
      throw new Error(
        `Temporary backup directory already exists at ${backupDir}. Restore it manually before running this script.`,
      );
    }
    fs.renameSync(apiDir, backupDir);
    movedApi = true;
    console.log('[build-static] Temporarily excluded src/app/api for static export.');
  }

  // Clear stale Next.js generated types that may reference excluded API routes
  for (const dir of [
    path.join(projectRoot, '.next', 'types'),
    path.join(projectRoot, '.next', 'dev', 'types'),
  ]) {
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  const result = spawnSync(process.execPath, [nextCli, 'build', '--webpack'], {
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      BUILD_TARGET: 'capacitor',
    },
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  }
} finally {
  if (movedApi && fs.existsSync(backupDir)) {
    fs.renameSync(backupDir, apiDir);
    console.log('[build-static] Restored src/app/api.');
  }
}
