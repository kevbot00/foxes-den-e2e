# Foxes Den: end-to-end tests with Appium

Automated UI tests for **Foxes Den**, a pass-the-phone party game for iOS built with React Native.
Appium drives the real app on an iOS simulator and plays a full round the way a group of players
would: it swipes, taps, votes and checks the result.

<img src="docs/results.png" alt="The Results screen the test ends on: Fox wins, the word was Sushi" width="300">

## What the test does

[`tests/classic-game.e2e.ts`](tests/classic-game.e2e.ts) starts from a fresh install and plays one
Classic round:

1. **How to Play:** it skips the first-launch tutorial.
2. **Home and Game Setup:** it starts a game with the three default players.
3. **Word reveal:** for each player, it swipes the curtain up to peek at the secret word (a real
   touch gesture, not a shortcut), then passes the phone on.
4. **Discussion:** it taps Make Your Guess.
5. **Vote:** it picks a suspect and confirms.
6. **Results:** it checks the Results screen and saves a screenshot.

One round takes about 15 seconds.

## Stack

- **[Appium](https://appium.io) 4 with the XCUITest driver:** drives the iOS simulator.
- **[WebdriverIO](https://webdriver.io) 10:** the client the tests use to talk to Appium.
- **TypeScript on Node's built-in test runner** (`node --test`): Node runs the `.ts` files
  directly, so there's no Jest, Mocha or build step for the tests.

## Design choices

- **Every run is a fresh install.** The app is uninstalled before each session. Saved players or
  settings from an earlier run can't make a test pass or fail by accident.
- **Elements are found by `testID`.** In React Native, `testID` becomes the iOS accessibility
  identifier, which Appium finds with `~id`. It doesn't depend on button text, which changes with
  the phone's language, and it's invisible to players.
- **The test runs a Release build.** The JavaScript is bundled into the app, so no Metro dev server
  is needed. This is the code users actually get.
- **It stops before monetisation.** The test ends on Results, before Play Again, so it never
  triggers an interstitial ad or a purchase.
- **"Exists", not "displayed", for below-the-fold buttons.** On a small iPhone SE screen, Play
  Again sits below the fold of a scroll view. XCUITest reports it as present but not visible,
  which is the reason the first version of this test failed.
- **Failures leave a screenshot** in `artifacts/`.

## The `testID`s

| Screen | testID |
|---|---|
| How to Play | `howto-skip` |
| Home | `home-start` |
| Game Setup | `setup-start` |
| Word reveal | `reveal-peek` (swipe up on it), `reveal-next` |
| Discussion | `discussion-guess` |
| Vote | `vote-card-0`, `vote-card-1`, …, `vote-confirm` |
| Results | `results-skip` (countdown), `results-play-again` |

## Running it

The app's source is in a private repository, so you can browse this code but can't run it without
that repository. With access:

```bash
npm install
IMPOSTER_DIR=/path/to/imposter npm run build   # Release simulator build, about 5 minutes
npm test                                       # starts Appium, runs the tests, stops Appium
```

**Choosing the simulator:** set `E2E_UDID` to pick a different one. Use a simulator kept for
testing, because every run uninstalls the app on it. The first run also builds WebDriverAgent,
Appium's helper app on the simulator, so it's slow once.

## Roadmap

Next tests, listed as `todo` in [`tests/exercises.e2e.ts`](tests/exercises.e2e.ts):

1. **Play Again starts round 2.**
   - **Scroll first:** `results-play-again` is below the fold on the SE, so scroll to it before
     tapping (`scrollIntoView`).
   - **Check:** the reveal screen comes back.
   - **Stop before the ad:** the 3rd finished game can show an interstitial ad, so stop after 2
     rounds.
2. **Add a 4th player.**
   - **New testIDs:** the Players card and the name field need new `testID`s in the app.
   - **Typing:** enter the name with `setValue` / `addValue`.
   - **Check:** the reveal loop counts 4 players.
3. **A double tap on Start Game deals only one round.**
   - **The guard:** the app has a guard against double-starting a round, so prove it holds.
   - **Tapping twice:** use a pointer action with two quick taps (see `peek()` for the pattern).
   - **Check:** read the "player 1 of 3" pill on the reveal screen.
4. **Kill and relaunch mid-round.**
   - **Kill and relaunch:** call `terminateApp`, then `activateApp`.
   - **Decide first:** before you write the check, decide what should happen. If the app does
     something else, that's a bug report, not a test to bend.

**Debugging tip:** when an element "isn't found", `console.log(await driver.getPageSource())`
shows the screen as Appium sees it. Most surprises are an element hidden inside a parent that
VoiceOver treats as one button.
