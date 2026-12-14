'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { appFixture } = require('../helpers/app-fixture.cjs');
const { createAuth } = require('../../src/auth');

const FRONTEND_DIST = path.join(__dirname, '../../frontend/dist');

const ROOM_GAMES = [
  { type: 'poker', path: 'poker', minHumans: 2, canStart: true },
  { type: 'thunder', path: 'race', minHumans: 2, canStart: true },
  { type: 'majority', path: 'majority', minHumans: 2, canStart: true },
  { type: 'gift', path: 'gift', minHumans: 3, canStart: true },
  { type: 'draw', path: 'draw', minHumans: 2, canStart: true },
  { type: 'trpg', path: 'trpg', minHumans: 2, canStart: true },
  { type: 'coc', path: 'coc', minHumans: 1, canStart: false }, // requires external AI key to start narration
  { type: 'telephone', path: 'telephone', minHumans: 3, canStart: true },
  { type: 'musicquiz', path: 'musicquiz', minHumans: 2, canStart: true },
  { type: 'minimal', path: 'minimal', minHumans: 3, canStart: true },
  { type: 'bluff', path: 'bluff', minHumans: 2, canStart: true },
  { type: 'decrypto', path: 'decrypto', minHumans: 4, canStart: true },
  { type: 'codenames', path: 'codenames', minHumans: 4, canStart: true },
  { type: 'quacks', path: 'quacks', minHumans: 2, canStart: true },
  { type: 'ceo', path: 'ceo', minHumans: 3, canStart: true },
  { type: 'second-wind', path: 'second-wind', minHumans: 2, canStart: true },
  { type: 'lounge', path: 'lounge', minHumans: 2, canStart: false }, // always-open hangout room
  { type: 'brainwave', path: 'brainwave', minHumans: 3, canStart: true },
  { type: 'drama-bar', path: 'drama-bar', minHumans: 3, canStart: true },
];

async function clearOverlays(page) {
  const skip = page.getByRole('button', { name: /略過開場/ });
  if ((await skip.count()) > 0 && (await skip.first().isVisible())) {
    await skip.first().click();
    await page.waitForTimeout(250);
  }
  await page.evaluate(() => {
    document.querySelectorAll('dialog[open]').forEach((d) => {
      try {
        d.close();
      } catch {}
    });
  });
  await page.waitForTimeout(120);
}

async function assertDialogAliveAndClose(page, label) {
  const vp = page.viewportSize();
  await page.mouse.move(Math.round(vp.width / 2), Math.round(vp.height / 2));
  await page.waitForTimeout(180);
  const dlg = page.locator('dialog[open]').last();
  assert.equal(await dlg.count(), 1, `${label}: expected open <dialog>`);
  const info = await dlg.evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      pe: cs.pointerEvents,
      vis: cs.visibility,
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  });
  assert.equal(info.pe, 'auto', `${label}: dialog pointer-events blocked`);
  assert.equal(info.vis, 'visible', `${label}: dialog not visible`);
  assert.ok(info.w >= 100 && info.h >= 50, `${label}: invalid dialog rect ${JSON.stringify(info)}`);
  await dlg.locator('header button').first().click({ timeout: 3000 });
  await page.waitForTimeout(180);
  assert.equal(await page.locator('dialog[open]').count(), 0, `${label}: dialog stuck open`);
}

async function loginUser(base, username, password) {
  const r = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(r.status, 200, `login failed for ${username}`);
  return (r.headers.get('set-cookie') || '').split(';')[0];
}

describe('All 19 Games Full Playwright E2E Suite', () => {
  const cleanups = [];
  let base;
  const cookies = [];
  let browser;
  let context;
  let page;

  before(async () => {
    const fx = await appFixture(
      { after: (fn) => cleanups.push(fn) },
      {
        config: { frontendEnabled: true, frontendRoot: FRONTEND_DIST },
        seed: async (db) => {
          await createAuth(db).bootstrap('host1', 'Password123!');
          db.prepare('UPDATE users SET display_name = ? WHERE username = ?').run(
            '房主一號',
            'host1',
          );
        },
      },
    );
    base = fx.base;
    const hostCookie = await loginUser(base, 'host1', 'Password123!');
    cookies.push(hostCookie);
    for (let i = 2; i <= 4; i++) {
      const invRes = await fetch(base + '/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: base, Cookie: hostCookie },
        body: JSON.stringify({ days: 7 }),
      });
      assert.equal(invRes.status, 200, 'create invite failed');
      const { code: inviteCode } = await invRes.json();
      const regRes = await fetch(base + '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: base },
        body: JSON.stringify({
          invite: inviteCode,
          username: `player${i}`,
          password: 'Password123!',
          confirmPassword: 'Password123!',
          displayName: `玩家${i}號`,
        }),
      });
      assert.equal(regRes.status, 200, `register player${i} failed: ${await regRes.text()}`);
      cookies.push((regRes.headers.get('set-cookie') || '').split(';')[0]);
    }

    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const [name, value] = cookies[0].split('=');
    await context.addCookies([{ name, value, url: base }]);
    page = await context.newPage();
  });

  after(async () => {
    await context?.close();
    await browser?.close();
    for (const fn of cleanups.reverse()) await fn();
  });

  for (const game of ROOM_GAMES) {
    it(`Game E2E [${game.type}]: room UI, #more dialogs, settings, chat, Tab, start & mobile`, async () => {
      const pageErrors = [];
      const consoleErrors = [];
      const onPageErr = (err) => pageErrors.push(err.message);
      const onConsole = (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      };
      page.on('pageerror', onPageErr);
      page.on('console', onConsole);

      let code = '';
      try {
        await page.setViewportSize({ width: 1366, height: 768 });

        // 1. Create room as host1 & join needed guests
        const createRes = await fetch(base + '/api/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookies[0] },
          body: JSON.stringify({ type: game.type, roomName: `E2E-${game.type}` }),
        });
        const created = await createRes.json();
        assert.equal(
          createRes.status,
          200,
          `[${game.type}] create failed: ${JSON.stringify(created)}`,
        );
        code = created.code;

        for (let i = 1; i < game.minHumans; i++) {
          const jr = await fetch(base + '/api/join', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookies[i] },
            body: JSON.stringify({ code }),
          });
          assert.equal(
            jr.status,
            200,
            `[${game.type}] guest ${i + 1} join failed: ${await jr.text()}`,
          );
        }

        // 2. Load room page in Playwright
        await page.goto(`${base}/${game.path}/${code}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(650);
        await clearOverlays(page);

        // 3. Check 0 desktop horizontal overflow
        const overflowDesktop = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.equal(overflowDesktop, 0, `[${game.type}] desktop overflowX=${overflowDesktop}px`);

        // 4. Verify unified RoomHeader #more popover -> Help & RoomManager dialogs
        const moreBtn = page.locator('.vue-room-nav-more');
        assert.ok(await moreBtn.isVisible(), `[${game.type}] ⚙ 更多 button not visible`);

        await moreBtn.click();
        await page.waitForTimeout(160);
        const helpBtn = page.locator('.vue-room-more-actions button', { hasText: /遊戲說明/ });
        if ((await helpBtn.count()) > 0 && (await helpBtn.isVisible())) {
          await helpBtn.click();
          await page.waitForTimeout(180);
          await assertDialogAliveAndClose(page, `[${game.type}] Help`);
        } else {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(120);
        }

        await moreBtn.click();
        await page.waitForTimeout(160);
        const mgrBtn = page.locator('.vue-room-more-actions button', { hasText: /房間管理/ });
        if (
          (await mgrBtn.count()) > 0 &&
          (await mgrBtn.isVisible()) &&
          (await mgrBtn.isEnabled())
        ) {
          await mgrBtn.click();
          await page.waitForTimeout(180);
          await assertDialogAliveAndClose(page, `[${game.type}] RoomManager`);
        } else {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(120);
        }

        // 5. Verify Invite & GameSwitcher dialogs
        const invBtn = page.locator('.vue-room-invite-trigger');
        if ((await invBtn.count()) > 0 && (await invBtn.isVisible())) {
          await invBtn.click();
          await page.waitForTimeout(160);
          await assertDialogAliveAndClose(page, `[${game.type}] RoomInvite`);
        }
        const switchBtn = page.locator('.vue-room-topbar-actions button', { hasText: /更換遊戲/ });
        if ((await switchBtn.count()) > 0 && (await switchBtn.isVisible())) {
          await switchBtn.click();
          await page.waitForTimeout(160);
          await assertDialogAliveAndClose(page, `[${game.type}] RoomGameSwitcher`);
        }

        // 6. Toggle a waiting-room setting if present (select / checkbox inside settings area)
        const settingSelect = page.locator('.vue-waiting-settings select:not([disabled])').first();
        if ((await settingSelect.count()) > 0 && (await settingSelect.isVisible())) {
          const vals = await settingSelect
            .locator('option:not([disabled])')
            .evaluateAll((os) => os.map((o) => o.value));
          const cur = await settingSelect.inputValue();
          const alt = vals.find((v) => v && v !== cur);
          if (alt) {
            await settingSelect.selectOption(alt);
            await page.waitForTimeout(250);
          }
        }

        // 7. Expand right-side Chat panel -> send real message -> verify appears -> collapse
        const openChat = page.locator('button[aria-label="展開聊天室"]');
        if ((await openChat.count()) > 0 && (await openChat.isVisible())) {
          await openChat.click();
          await page.waitForTimeout(220);
          const chatInput = page.locator('.vue-chat-compose input:not([disabled])');
          if ((await chatInput.count()) > 0 && (await chatInput.isVisible())) {
            const msgText = `E2E-${game.type}-hello`;
            await chatInput.fill(msgText);
            await page.locator('.vue-chat-send').click();
            await page.waitForTimeout(450);
            assert.ok(
              (await page.locator('.vue-chat-messages').innerText()).includes(msgText),
              `[${game.type}] chat message did not appear`,
            );
          }
          const closeChat = page.locator('button[aria-label="收合聊天室"]');
          if ((await closeChat.count()) > 0 && (await closeChat.isVisible())) {
            await closeChat.click();
            await page.waitForTimeout(160);
          }
        }

        // 8. Hold & release Tab online players -> verify zero full-screen orange outline
        await page.evaluate(() =>
          document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined,
        );
        await page.keyboard.down('Tab');
        await page.waitForTimeout(160);
        await page.keyboard.up('Tab');
        await page.waitForTimeout(160);
        const outline = await page.evaluate(() => {
          const bd = document.querySelector('.lobby-backdrop');
          return bd ? getComputedStyle(bd).outlineStyle : 'none';
        });
        assert.equal(outline, 'none', `[${game.type}] Tab left full-screen outline: ${outline}`);

        // 9. Start the actual game (for all playable games!) and verify active gameplay renders cleanly!
        if (game.canStart) {
          const startBtn = page
            .locator('button:not([disabled])', {
              hasText: /開始遊戲|開始對局|開始作畫|開始比賽|開始這桌|發牌開局|開始回合/,
            })
            .first();
          if ((await startBtn.count()) > 0 && (await startBtn.isVisible())) {
            await startBtn.click();
            await page.waitForTimeout(900);
            const activeOverflow = await page.evaluate(
              () => document.documentElement.scrollWidth - window.innerWidth,
            );
            assert.equal(
              activeOverflow,
              0,
              `[${game.type}] active gameplay desktop overflowX=${activeOverflow}px`,
            );
          }
        }

        // 10. Mobile viewport (390x844) overflow check in room
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(250);
        const overflowMobile = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.equal(overflowMobile, 0, `[${game.type}] mobile overflowX=${overflowMobile}px`);

        assert.deepEqual(pageErrors, [], `[${game.type}] pageErrors: ${pageErrors.join('; ')}`);
        assert.deepEqual(
          consoleErrors,
          [],
          `[${game.type}] consoleErrors: ${consoleErrors.join('; ')}`,
        );
      } finally {
        page.off('pageerror', onPageErr);
        page.off('console', onConsole);
        // Unmount room page before closing the room so stale long-poll doesn't race the next test
        await page.goto('about:blank').catch(() => {});
        // Cleanly leave room for all players so next game starts fresh
        if (code) {
          for (let i = 0; i < game.minHumans; i++) {
            await fetch(base + '/api/leave', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookies[i] },
              body: JSON.stringify({ code }),
            }).catch(() => {});
          }
        }
      }
    });
  }

  it('Game E2E [spectator]: RoomSpectator unified #more popover & zero errors', async () => {
    const pageErrors = [];
    const onPageErr = (err) => pageErrors.push(err.message);
    page.on('pageerror', onPageErr);
    let code = '';
    try {
      await page.setViewportSize({ width: 1366, height: 768 });
      // Create room as player2 so host1 can spectate it!
      const createRes = await fetch(base + '/api/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookies[1] },
        body: JSON.stringify({ type: 'poker', roomName: 'E2E觀戰桌' }),
      });
      code = (await createRes.json()).code;
      await page.goto(`${base}/poker/${code}?watch=1`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);
      await clearOverlays(page);

      const moreBtn = page.locator('.vue-room-nav-more');
      assert.ok(await moreBtn.isVisible(), '[spectator] ⚙ 更多 button not visible');
      await moreBtn.click();
      await page.waitForTimeout(160);
      assert.ok(
        (await page.locator('.vue-room-more-actions').innerText()).includes('試玩教學'),
        '[spectator] #more missing 試玩教學',
      );
      await page.keyboard.press('Escape');
      assert.deepEqual(pageErrors, [], `[spectator] pageErrors: ${pageErrors.join('; ')}`);
    } finally {
      page.off('pageerror', onPageErr);
      if (code) {
        await fetch(base + '/api/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookies[1] },
          body: JSON.stringify({ code }),
        }).catch(() => {});
      }
    }
  });

  it('Game E2E [market]: all tabs, collapsible rules/automation details & mobile responsiveness', async () => {
    const pageErrors = [];
    const consoleErrors = [];
    const onPageErr = (err) => pageErrors.push(err.message);
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    };
    page.on('pageerror', onPageErr);
    page.on('console', onConsole);
    try {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto(`${base}/market`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      await clearOverlays(page);

      const tabs = page.locator('[role="tab"]');
      const tabCount = await tabs.count();
      assert.ok(tabCount >= 4, `[market] expected >= 4 tabs, got ${tabCount}`);
      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(180);
      }
      const det = page.locator('details.vue-market-panel').first();
      if ((await det.count()) > 0 && (await det.isVisible())) {
        await det.locator('summary').click();
        await page.waitForTimeout(150);
        assert.equal(
          await det.evaluate((el) => el.open),
          true,
          '[market] rules details did not expand',
        );
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        0,
        '[market] desktop overflow',
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        0,
        '[market] mobile overflow',
      );
      assert.deepEqual(pageErrors, [], `[market] pageErrors: ${pageErrors.join('; ')}`);
      assert.deepEqual(consoleErrors, [], `[market] consoleErrors: ${consoleErrors.join('; ')}`);
    } finally {
      page.off('pageerror', onPageErr);
      page.off('console', onConsole);
    }
  });
});
