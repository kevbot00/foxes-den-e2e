// Starts a local Appium server and a fresh app session on an iOS simulator.
// Every run uninstalls the app first, so it starts like a new install: How to Play, three
// default players, every free category selected.
import {spawn, execFileSync, type ChildProcess} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {remote} from 'webdriverio';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A dedicated test simulator: every run uninstalls the app on it. Override with E2E_UDID. */
export const UDID = process.env.E2E_UDID ?? 'B53AADEA-9815-49A1-B76E-87115142E5D7';
/** Built by `npm run build` (Release, so the JS is bundled and no Metro is needed). */
export const APP_PATH =
  process.env.E2E_APP ?? join(ROOT, 'build/Build/Products/Release-iphonesimulator/imposter.app');
export const ARTIFACTS = join(ROOT, 'artifacts');
const PORT = Number(process.env.E2E_PORT ?? 4723);

export type Driver = Awaited<ReturnType<typeof remote>>;

async function serverUp(): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/status`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Starts Appium unless one is already listening on PORT. Returns a stop function. */
export async function startAppium(): Promise<() => void> {
  if (await serverUp()) {
    return () => {};
  }
  const bin = join(ROOT, 'node_modules/.bin/appium');
  const proc: ChildProcess = spawn(bin, ['--port', String(PORT), '--log-level', 'error'], {
    cwd: ROOT,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  for (let i = 0; i < 60; i++) {
    if (await serverUp()) {
      return () => proc.kill();
    }
    await new Promise(r => setTimeout(r, 500));
  }
  proc.kill();
  throw new Error(`Appium did not start on port ${PORT}`);
}

export async function freshSession(): Promise<Driver> {
  if (!existsSync(APP_PATH)) {
    throw new Error(`No app at ${APP_PATH}. Run \`npm run build\` first (see README).`);
  }
  const bundleId = execFileSync('plutil', [
    '-extract', 'CFBundleIdentifier', 'raw', join(APP_PATH, 'Info.plist'),
  ]).toString().trim();
  // Uninstall here instead of Appium's fullReset, which can erase the whole simulator.
  try {
    execFileSync('xcrun', ['simctl', 'uninstall', UDID, bundleId], {stdio: 'ignore'});
  } catch {
    // Not installed: nothing to remove
  }
  return remote({
    hostname: '127.0.0.1',
    port: PORT,
    logLevel: 'error',
    // The first run builds WebDriverAgent, which can take minutes; don't retry into a second session
    connectionRetryTimeout: 300000,
    connectionRetryCount: 0,
    capabilities: {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:udid': UDID,
      'appium:app': APP_PATH,
      'appium:noReset': true,
      'appium:newCommandTimeout': 120,
      'appium:wdaLaunchTimeout': 240000,
    },
  });
}

/** Saves a screenshot to artifacts/<name>.png and returns its path. */
export async function screenshot(driver: Driver, name: string): Promise<string> {
  mkdirSync(ARTIFACTS, {recursive: true});
  const file = join(ARTIFACTS, `${name}.png`);
  await driver.saveScreenshot(file);
  return file;
}
