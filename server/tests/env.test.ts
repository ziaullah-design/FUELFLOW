import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { assertDemoSeedAllowed } from '../dist/utils/seedGuard.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envModuleUrl = pathToFileURL(path.resolve(__dirname, '../dist/config/env.js')).href;

async function runEnvCheck(customEnv: Record<string, string | undefined>) {
  const script = `import(${JSON.stringify(envModuleUrl)}).then((m) => console.log(JSON.stringify({ APP_ENV: m.env.APP_ENV, NODE_ENV: m.env.NODE_ENV })))`;
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, ['-e', script], {
      cwd: os.tmpdir(),
      env: {
        PATH: process.env.PATH ?? '',
        SYSTEMROOT: process.env.SYSTEMROOT ?? '',
        ...customEnv,
      },
    });
    return { ok: true as const, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err: unknown) {
    const e = err as { code?: number; stdout?: string; stderr?: string };
    return {
      ok: false as const,
      code: e.code ?? 1,
      stdout: (e.stdout ?? '').trim(),
      stderr: (e.stderr ?? '').trim(),
    };
  }
}

const VALID_SECRETS = {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/fuelflow_test',
  JWT_ACCESS_SECRET: 'test-only-client-access-secret-111111111111',
  JWT_REFRESH_SECRET: 'test-only-client-refresh-secret-222222222222',
  DEV_JWT_ACCESS_SECRET: 'test-only-dev-access-secret-33333333333333',
  DEV_JWT_REFRESH_SECRET: 'test-only-dev-refresh-secret-4444444444444',
};

test('development defaults APP_ENV to development when both APP_ENV and NODE_ENV are omitted', async () => {
  const res = await runEnvCheck({});
  assert.equal(res.ok, true, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), { APP_ENV: 'development', NODE_ENV: 'development' });
});

test('production with APP_ENV omitted reports APP_ENV as production', async () => {
  const res = await runEnvCheck({
    NODE_ENV: 'production',
    ...VALID_SECRETS,
  });
  assert.equal(res.ok, true, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), { APP_ENV: 'production', NODE_ENV: 'production' });
});

test('staging reports APP_ENV as staging when explicitly set', async () => {
  const res = await runEnvCheck({
    NODE_ENV: 'production',
    APP_ENV: 'staging',
    CORS_ORIGIN: 'https://staging.example.test',
    ...VALID_SECRETS,
  });
  assert.equal(res.ok, true, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), { APP_ENV: 'staging', NODE_ENV: 'production' });
});

test('missing or placeholder secrets are rejected in strict environments', async () => {
  const missingRes = await runEnvCheck({
    NODE_ENV: 'production',
    APP_ENV: 'staging',
    DATABASE_URL: VALID_SECRETS.DATABASE_URL,
  });
  assert.equal(missingRes.ok, false);

  const placeholderRes = await runEnvCheck({
    NODE_ENV: 'production',
    ...VALID_SECRETS,
    DEV_JWT_REFRESH_SECRET: 'replace_with_unique_staging_dev_refresh_secret',
  });
  assert.equal(placeholderRes.ok, false);

  const upperPlaceholderRes = await runEnvCheck({
    NODE_ENV: 'production',
    ...VALID_SECRETS,
    JWT_ACCESS_SECRET: 'REPLACE_WITH_64_CHAR_RANDOM_HEX_1111111111111111',
  });
  assert.equal(upperPlaceholderRes.ok, false);
});

test('wildcard CORS_ORIGIN is rejected in both staging and production', async () => {
  const prodWildcard = await runEnvCheck({
    NODE_ENV: 'production',
    APP_ENV: 'production',
    CORS_ORIGIN: '*',
    ...VALID_SECRETS,
  });
  assert.equal(prodWildcard.ok, false);

  const stagingWildcard = await runEnvCheck({
    NODE_ENV: 'production',
    APP_ENV: 'staging',
    CORS_ORIGIN: '*',
    ...VALID_SECRETS,
  });
  assert.equal(stagingWildcard.ok, false);
});

test('any duplicate combination of the four JWT secrets is rejected', async () => {
  const keys = [
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'DEV_JWT_ACCESS_SECRET',
    'DEV_JWT_REFRESH_SECRET',
  ] as const;

  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const dupEnv = {
        NODE_ENV: 'production',
        APP_ENV: 'staging',
        CORS_ORIGIN: 'https://staging.example.test',
        ...VALID_SECRETS,
        [keys[j]]: VALID_SECRETS[keys[i]],
      };
      const res = await runEnvCheck(dupEnv);
      assert.equal(res.ok, false, `Expected duplicate ${keys[i]} === ${keys[j]} to fail`);
    }
  }
});

test('valid unique secrets are accepted in strict environments', async () => {
  const res = await runEnvCheck({
    NODE_ENV: 'production',
    APP_ENV: 'production',
    ...VALID_SECRETS,
  });
  assert.equal(res.ok, true, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout), { APP_ENV: 'production', NODE_ENV: 'production' });
});

test('demo seed guard blocks NODE_ENV=production even if APP_ENV=development', () => {
  assert.throws(
    () => assertDemoSeedAllowed({ NODE_ENV: 'production', APP_ENV: 'development' }),
    /SAFETY BLOCK/
  );
});

test('demo seed guard blocks NODE_ENV=production even if APP_ENV=staging', () => {
  assert.throws(
    () => assertDemoSeedAllowed({ NODE_ENV: 'production', APP_ENV: 'staging' }),
    /SAFETY BLOCK/
  );
});

test('demo seed guard blocks APP_ENV=production', () => {
  assert.throws(
    () => assertDemoSeedAllowed({ NODE_ENV: 'development', APP_ENV: 'production' }),
    /SAFETY BLOCK/
  );
});

test('demo seed guard allows development or staging when neither env is production', () => {
  assert.doesNotThrow(() => assertDemoSeedAllowed({ NODE_ENV: 'development', APP_ENV: 'development' }));
  assert.doesNotThrow(() => assertDemoSeedAllowed({ NODE_ENV: 'development', APP_ENV: 'staging' }));
  assert.doesNotThrow(() => assertDemoSeedAllowed({}));
});

test('demo seed guard allows override only when ALLOW_DEMO_SEED=true', () => {
  assert.doesNotThrow(() =>
    assertDemoSeedAllowed({
      NODE_ENV: 'production',
      APP_ENV: 'staging',
      ALLOW_DEMO_SEED: 'true',
    })
  );
  assert.throws(
    () =>
      assertDemoSeedAllowed({
        NODE_ENV: 'production',
        APP_ENV: 'staging',
        ALLOW_DEMO_SEED: 'false',
      }),
    /SAFETY BLOCK/
  );
});
