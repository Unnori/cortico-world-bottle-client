#!/usr/bin/env node
/**
 * 校验并同步两仓（open-source/bottle-server 与 extensions/cortico-world-bottle）的线协议 shared/ 目录。
 *
 * 用法：
 *   node scripts/sync-shared-protocol.mjs --check [--server <dir>]
 *   node scripts/sync-shared-protocol.mjs --sync  [--server <dir>]
 *   node scripts/sync-shared-protocol.mjs --write-lock [--server <dir>]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SHARED_PROTOCOL_FILES = [
  'shared/ago.ts',
  'shared/contract.ts',
  'shared/seedSlots.ts',
  'shared/stationery.ts',
  'shared/text.ts',
  'shared/tide.ts',
];

const DEFAULT_CLIENT_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const DEFAULT_SERVER_ROOT = resolve(DEFAULT_CLIENT_ROOT, '../../open-source/bottle-server');
const LOCK_REL = 'scripts/protocol-checksums.json';

function normalizeLf(text) {
  return text.replace(/\r\n?/g, '\n');
}

function sha256Lf(filePath) {
  const normalized = normalizeLf(readFileSync(filePath, 'utf8'));
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function readProtocolRevision(rootDir) {
  const contract = readFileSync(join(rootDir, 'shared/contract.ts'), 'utf8');
  const match = /\bPROTOCOL_REVISION\s*=\s*(\d+)/.exec(contract);
  if (!match) throw new Error(`Missing PROTOCOL_REVISION in ${join(rootDir, 'shared/contract.ts')}`);
  return Number(match[1]);
}

export function computeChecksums(rootDir) {
  const files = {};
  for (const rel of SHARED_PROTOCOL_FILES) {
    const full = join(rootDir, rel);
    if (!existsSync(full)) throw new Error(`Missing protocol file: ${rel} in ${rootDir}`);
    files[rel] = sha256Lf(full);
  }
  return {
    protocolRevision: readProtocolRevision(rootDir),
    files,
  };
}

export function checkProtocolSync(clientRoot = DEFAULT_CLIENT_ROOT, serverRoot = DEFAULT_SERVER_ROOT) {
  const lockPath = join(clientRoot, LOCK_REL);
  if (!existsSync(lockPath)) throw new Error(`Missing protocol lock file: ${LOCK_REL}`);
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const client = computeChecksums(clientRoot);
  const errors = [];

  if (lock.protocolRevision !== client.protocolRevision) {
    errors.push(`Lock protocolRevision (${lock.protocolRevision}) != client (${client.protocolRevision})`);
  }
  for (const rel of SHARED_PROTOCOL_FILES) {
    if (lock.files?.[rel] !== client.files[rel]) {
      errors.push(`Client ${rel} drifted from ${LOCK_REL}`);
    }
  }

  let serverChecked = false;
  if (serverRoot && existsSync(join(serverRoot, 'shared/contract.ts'))) {
    serverChecked = true;
    const server = computeChecksums(serverRoot);
    if (server.protocolRevision !== client.protocolRevision) {
      errors.push(`Server protocolRevision (${server.protocolRevision}) != client (${client.protocolRevision})`);
    }
    for (const rel of SHARED_PROTOCOL_FILES) {
      if (server.files[rel] !== client.files[rel]) {
        errors.push(`Client ${rel} differs from open-source/bottle-server/${rel}`);
      }
    }
    const serverLockPath = join(serverRoot, LOCK_REL);
    if (existsSync(serverLockPath)) {
      const serverLock = JSON.parse(readFileSync(serverLockPath, 'utf8'));
      if (JSON.stringify(serverLock) !== JSON.stringify(server)) {
        errors.push(`Server ${LOCK_REL} drifted from server shared/ files`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    protocolRevision: client.protocolRevision,
    serverChecked,
    errors,
  };
}

function writeLocks(clientRoot, serverRoot) {
  const clientData = computeChecksums(clientRoot);
  const content = JSON.stringify(clientData, null, 2) + '\n';
  writeFileSync(join(clientRoot, LOCK_REL), content, 'utf8');
  if (serverRoot && existsSync(join(serverRoot, 'shared/contract.ts'))) {
    const serverData = computeChecksums(serverRoot);
    writeFileSync(join(serverRoot, LOCK_REL), JSON.stringify(serverData, null, 2) + '\n', 'utf8');
  }
  return clientData;
}

function syncFromServer(clientRoot, serverRoot) {
  if (!existsSync(join(serverRoot, 'shared/contract.ts'))) {
    throw new Error(`Canonical server repo not found at ${serverRoot}`);
  }
  for (const rel of SHARED_PROTOCOL_FILES) {
    const text = normalizeLf(readFileSync(join(serverRoot, rel), 'utf8'));
    writeFileSync(join(clientRoot, rel), text, 'utf8');
  }
  return writeLocks(clientRoot, serverRoot);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let mode = 'check';
  let serverRoot = DEFAULT_SERVER_ROOT;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--sync') mode = 'sync';
    else if (args[i] === '--write-lock') mode = 'write-lock';
    else if (args[i] === '--check') mode = 'check';
    else if (args[i] === '--server') serverRoot = resolve(args[++i] ?? '');
  }
  if (mode === 'sync') {
    const res = syncFromServer(DEFAULT_CLIENT_ROOT, serverRoot);
    console.log(JSON.stringify({ synced: true, ...res }, null, 2));
  } else if (mode === 'write-lock') {
    const res = writeLocks(DEFAULT_CLIENT_ROOT, serverRoot);
    console.log(JSON.stringify({ locked: true, ...res }, null, 2));
  } else {
    const res = checkProtocolSync(DEFAULT_CLIENT_ROOT, serverRoot);
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  }
}
