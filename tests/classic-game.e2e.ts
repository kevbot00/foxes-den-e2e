// One full Classic game from a fresh install: How to Play → Home → Game Setup → every player
// peeks and passes → Make Your Guess → vote → Results. Stops at Results, before
// Play Again / New Game, so it never reaches an interstitial ad or a purchase.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {freshSession, screenshot, startAppium, type Driver} from '../lib/session.ts';

const WAIT = 15000;
let driver: Driver;
let stopAppium: () => void = () => {};

before(async () => {
  stopAppium = await startAppium();
  driver = await freshSession();
});

after(async () => {
  await driver?.deleteSession().catch(() => {});
  stopAppium();
});

async function tap(id: string) {
  const el = await driver.$(`~${id}`);
  await el.waitForDisplayed({timeout: WAIT});
  await el.waitForEnabled({timeout: WAIT});
  await el.click();
}

/** Swipes the curtain up past the peek threshold, like a player lifting it to see the word. */
async function peek() {
  const hint = await driver.$('~reveal-peek');
  await hint.waitForDisplayed({timeout: WAIT});
  const {x, y} = await hint.getLocation();
  const {width, height} = await hint.getSize();
  const startX = Math.round(x + width / 2);
  const startY = Math.round(y + height / 2);
  await driver
    .action('pointer', {parameters: {pointerType: 'touch'}})
    .move({x: startX, y: startY})
    .down()
    .pause(100)
    .move({x: startX, y: Math.max(40, startY - 300), duration: 600})
    .pause(200)
    .up()
    .perform();
}

/** Waits until one of the ids is on screen and returns it. */
async function firstOf(ids: string[]): Promise<string> {
  let found = '';
  await driver.waitUntil(
    async () => {
      for (const id of ids) {
        if (await driver.$(`~${id}`).isDisplayed().catch(() => false)) {
          found = id;
          return true;
        }
      }
      return false;
    },
    {timeout: WAIT, timeoutMsg: `None of ${ids.join(', ')} appeared`},
  );
  return found;
}

test('a fresh install plays one full Classic game to Results', async t => {
  try {
    // First launch opens How to Play; Skip goes to Home
    await tap('howto-skip');
    await tap('home-start');
    // Three default players and every free category are ready, so Start Game is enabled
    await tap('setup-start');

    let players = 0;
    while ((await firstOf(['reveal-peek', 'discussion-guess'])) === 'reveal-peek') {
      await peek();
      await tap('reveal-next');
      players += 1;
      assert.ok(players <= 20, 'The reveal loop never reached Discussion');
    }
    assert.equal(players, 3, 'A fresh install deals to the three default players');

    await tap('discussion-guess');
    // One Fox with three players: pick the first card and confirm
    await tap('vote-card-0');
    await tap('vote-confirm');

    // Skip the countdown if it's still running, then Results must offer Play Again
    // Best effort: the countdown can end on its own between seeing Skip and tapping it
    if ((await firstOf(['results-skip', 'results-play-again'])) === 'results-skip') {
      await driver.$('~results-skip').click().catch(() => {});
    }
    // Exists, not displayed: on the SE, Play Again sits below the fold of the Results scroll view
    await driver.$('~results-play-again').waitForExist({timeout: WAIT});
    t.diagnostic(`results screenshot: ${await screenshot(driver, 'classic-results')}`);
  } catch (e) {
    if (driver) {
      t.diagnostic(`failure screenshot: ${await screenshot(driver, 'classic-failure')}`);
    }
    throw e;
  }
});
