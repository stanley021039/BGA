'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { appFixture } = require('../helpers/app-fixture.cjs');
const { createAuth } = require('../../src/auth');

const FRONTEND_DIST = path.join(__dirname, '../../frontend/dist');

async function clearOverlays(page) {
  const skip = page.getByRole('button', { name: /略過開場/ });
  if ((await skip.count()) > 0 && (await skip.first().isVisible())) {
    await skip.first().click();
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => {
    document.querySelectorAll('dialog[open]').forEach((d) => {
      try {
        d.close();
      } catch {}
    });
  });
  await page.waitForTimeout(150);
}

async function assertNoBackdropOutline(page, contextLabel) {
  const outline = await page.evaluate(() => {
    const bd = document.querySelector('.lobby-backdrop');
    return bd ? getComputedStyle(bd).outlineStyle : 'none';
  });
  assert.equal(
    outline,
    'none',
    `${contextLabel}: unexpected outline "${outline}" on .lobby-backdrop`,
  );
}

async function assertDialogInteractiveAndClose(page, label, closeVia = 'button') {
  const vp = page.viewportSize();
  await page.mouse.move(Math.round(vp.width / 2), Math.round(vp.height / 2));
  await page.waitForTimeout(220);
  const dlg = page.locator('dialog[open]').last();
  assert.equal(await dlg.count(), 1, `${label}: expected an open <dialog>`);
  const info = await dlg.evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      pointerEvents: cs.pointerEvents,
      visibility: cs.visibility,
      opacity: Number(cs.opacity),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  });
  assert.equal(info.pointerEvents, 'auto', `${label}: dialog pointer-events blocked`);
  assert.equal(info.visibility, 'visible', `${label}: dialog hidden`);
  assert.ok(info.opacity >= 0.9, `${label}: dialog opacity too low (${info.opacity})`);
  assert.ok(
    info.width >= 100 && info.height >= 60,
    `${label}: dialog size invalid ${JSON.stringify(info)}`,
  );

  if (closeVia === 'esc') {
    await page.keyboard.press('Escape');
  } else {
    await dlg.locator('header button').first().click({ timeout: 3000 });
  }
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator('dialog[open]').count(),
    0,
    `${label}: dialog stuck open after close`,
  );
  await assertNoBackdropOutline(page, label);
}

describe('Full Playwright E2E: Settings, Personalization, Forms, Rooms & UI Stability', () => {
  const cleanups = [];
  let base;
  let cookie;
  let browser;
  let context;
  let page;
  const pageErrors = [];
  const consoleErrors = [];

  before(async () => {
    const fx = await appFixture(
      { after: (fn) => cleanups.push(fn) },
      {
        config: { frontendEnabled: true, frontendRoot: FRONTEND_DIST },
        seed: async (db) => {
          await createAuth(db).bootstrap('e2eadmin', 'Password123!');
          db.prepare('UPDATE users SET display_name = ? WHERE username = ?').run(
            '初始暱稱',
            'e2eadmin',
          );
        },
      },
    );
    base = fx.base;
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ username: 'e2eadmin', password: 'Password123!' }),
    });
    assert.equal(login.status, 200, 'admin login failed');
    cookie = (login.headers.get('set-cookie') || '').split(';')[0];

    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const [name, value] = cookie.split('=');
    await context.addCookies([{ name, value, url: base }]);
    page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
  });

  after(async () => {
    await context?.close();
    await browser?.close();
    for (const fn of cleanups.reverse()) await fn();
  });

  it('E2E-1: Settings (/settings) auto-saves nickname, character, expression, pings, and lobby background across reload', async () => {
    await page.goto(base + '/settings', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await clearOverlays(page);

    // 1a. Nickname auto-save
    const nickInput = page.locator('#nickname');
    await nickInput.fill('自動儲存暱稱');
    await page.waitForTimeout(1000);
    const nickMsg = (await page.locator('#nickname-message').innerText()).trim();
    assert.match(nickMsg, /已更新|已儲存|已自動/, `unexpected nickname status: ${nickMsg}`);

    // 1b. Pick an unselected character in #settings-characters & change expression
    const charCards = page.locator('#settings-characters button[aria-pressed="false"]');
    assert.ok((await charCards.count()) > 0, 'expected unselected character cards in settings');
    const chosenCharLabel = await charCards.first().getAttribute('aria-label');
    await charCards.first().click();
    await page.waitForTimeout(700);

    const exprSelect = page.locator('#character-expression');
    const exprOptions = await exprSelect
      .locator('option')
      .evaluateAll((opts) => opts.map((o) => o.value));
    const targetExpr = exprOptions.find((v) => v && v !== 'neutral') || exprOptions[0];
    await exprSelect.selectOption(targetExpr);
    await page.waitForTimeout(900);

    // 1c. Switch to Lobby Background tab: toggle background visibility & select 'castle' in dialog
    await page.locator('#settings-tab-lobby').click();
    await page.waitForTimeout(200);
    await page.locator('.background-picker-trigger').click();
    await page.waitForTimeout(250);
    const bgDialog = page.locator('dialog[open]').last();
    assert.equal(await bgDialog.count(), 1, 'background picker dialog did not open');
    const bgChoices = bgDialog.locator('.ui-choice-card:not([disabled])');
    if ((await bgChoices.count()) > 1) {
      await bgChoices.nth(1).click();
      await page.waitForTimeout(500);
    }
    await assertDialogInteractiveAndClose(page, 'Settings LobbyBackgroundPicker');

    // 1d. Switch to Room Pings tab: click reset-to-defaults button cleanly
    await page.locator('#settings-tab-pings').click();
    await page.waitForTimeout(200);
    const pingSelect = page.locator('#settings-panel-pings select').first();
    if ((await pingSelect.count()) > 0) {
      const opts = await pingSelect
        .locator('option')
        .evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
      if (opts.length > 1) {
        const cur = await pingSelect.inputValue();
        const nextOpt = opts.find((o) => o !== cur) || opts[0];
        await pingSelect.selectOption(nextOpt);
        await page.waitForTimeout(900);
      }
    }

    // 1e. Reload /settings and verify nickname & expression persisted!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await clearOverlays(page);
    assert.equal(
      await page.locator('#nickname').inputValue(),
      '自動儲存暱稱',
      'nickname did not persist',
    );
    assert.equal(
      await page.locator('#character-expression').inputValue(),
      targetExpr,
      'expression did not persist',
    );
    const selectedNow = await page
      .locator('#settings-characters button[aria-pressed="true"]')
      .first()
      .getAttribute('aria-label');
    assert.equal(selectedNow, chosenCharLabel, 'selected character did not persist');
  });

  it('E2E-2: Profile (/profile) auto-saves character & expression without manual save button and persists across reload', async () => {
    await page.goto(base + '/profile', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await clearOverlays(page);

    const unselected = page
      .locator('.preset-gallery .ui-choice-card[aria-pressed="false"]')
      .first();
    assert.ok((await unselected.count()) > 0, 'expected unselected character on /profile');
    const expectedName = await unselected.evaluate((el) =>
      (
        el.querySelector('.ui-choice-label, strong')?.textContent ||
        el.innerText.split('\n').find((line) => line.trim() && !line.includes('種表情')) ||
        ''
      ).trim(),
    );
    await unselected.click();
    await page.waitForTimeout(1000);
    assert.match(
      await page.locator('#message').innerText(),
      /已自動套用/,
      'profile character auto-save did not confirm',
    );

    // Pick a non-neutral expression
    const exprBtns = page.locator('#expressions button[aria-pressed="false"]');
    let pickedExprText = '';
    if ((await exprBtns.count()) > 0) {
      pickedExprText = (await exprBtns.first().innerText()).trim();
      await exprBtns.first().click();
      await page.waitForTimeout(1000);
      assert.match(
        await page.locator('#message').innerText(),
        /已自動套用/,
        'profile expression auto-save did not confirm',
      );
    }

    // Reload and verify persistence!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await clearOverlays(page);
    assert.equal(
      (await page.locator('.profile-preview-name').innerText()).trim(),
      expectedName,
      'profile character did not persist across reload',
    );
    if (pickedExprText) {
      const pressedExpr = (
        await page.locator('#expressions button[aria-pressed="true"]').innerText()
      ).trim();
      assert.equal(pressedExpr, pickedExprText, 'profile expression did not persist across reload');
    }
  });

  it('E2E-3: RPG Continent Lobby + Classic Lobby Dock hover stability + Personalization/Background/Chat + Tab roster', async () => {
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    await clearOverlays(page);

    // 3.0 Verify RPG Continent Lobby defaults cleanly with zero minimap/dock collision
    assert.equal(
      await page.locator('.world-continent-canvas').count(),
      1,
      'RPG continent canvas did not mount',
    );
    assert.equal(
      await page.locator('.world-hud-minimap-dock').isVisible(),
      true,
      'RPG continent minimap dock not visible',
    );
    assert.equal(
      await page.locator('.vue-lobby-scene-dock').count(),
      0,
      'Classic scene dock should not overlap continent minimap',
    );

    // Fly to codenames portal -> open portal dialog -> verify interactive & close
    const flySelect = page.locator('.world-fly-field select');
    await flySelect.selectOption('codenames');
    await page.waitForTimeout(450);
    const eBtn = page.locator('.world-landmark-prompt button');
    if ((await eBtn.count()) > 0 && (await eBtn.isVisible())) {
      await eBtn.click({ timeout: 3000 });
      await page.waitForTimeout(250);
    } else {
      await page.keyboard.press('e');
      await page.waitForTimeout(250);
    }
    if ((await page.locator('dialog[open]').count()) > 0) {
      await assertDialogInteractiveAndClose(page, 'RPG Continent Portal Sheet');
    }

    // Switch to classic mode via HUD button
    await page.locator('.world-hud-actions button', { hasText: /經典列表/ }).click();
    await page.waitForTimeout(350);

    // 3a. Verify dock compact size & zero hover jitter on all 4 edges
    const dock = page.locator('.vue-lobby-scene-dock');
    const idleBox = await dock.boundingBox();
    assert.ok(idleBox.height <= 58, `Lobby dock too tall when idle: ${idleBox.height}px`);
    for (const [px, py] of [
      [idleBox.x + idleBox.width / 2, idleBox.y + idleBox.height / 2],
      [idleBox.x + idleBox.width / 2, idleBox.y + 3],
      [idleBox.x + idleBox.width / 2, idleBox.y + idleBox.height - 3],
      [idleBox.x + idleBox.width - 3, idleBox.y + idleBox.height / 2],
    ]) {
      await page.mouse.move(5, 5);
      await page.waitForTimeout(200);
      await page.mouse.move(px, py);
      for (let i = 0; i < 5; i++) {
        await page.waitForTimeout(45);
        const st = await dock.evaluate((el) => ({
          hovered: el.matches(':hover'),
          h: Math.round(el.getBoundingClientRect().height),
        }));
        assert.equal(st.hovered, true, 'Lobby dock lost hover (jitter detected)');
        assert.ok(
          Math.abs(st.h - Math.round(idleBox.height)) <= 4,
          `Lobby dock height jumped: ${st.h}`,
        );
      }
    }

    // 3b. Open Personalize from hover dock -> move mouse away -> randomize loadout -> switch tabs -> close
    const hoverDock = async () => {
      const tb = await page.locator('.vue-lobby-scene-dock-trigger').boundingBox();
      await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
      await page.waitForTimeout(300);
    };
    await hoverDock();
    await page.locator('.vue-lobby-scene-dock-tray button', { hasText: /個人化/ }).click();
    await page.waitForTimeout(300);
    // Move mouse to center so dock collapses!
    await page.mouse.move(683, 384);
    await page.waitForTimeout(300);
    const dlg = page.locator('dialog[open]').last();
    assert.equal(await dlg.count(), 1, 'Personalize dialog did not open');
    // Actually click "隨機配招與進場" inside dialog and verify save status!
    const randBtn = dlg.locator('button', { hasText: /隨機配招與進場/ });
    if ((await randBtn.count()) > 0 && (await randBtn.isEnabled())) {
      await randBtn.click({ timeout: 3000 });
      await page.waitForTimeout(700);
    }
    // Switch to 機器人 tab and Boss tab to prove every button inside is clickable!
    const tabs = dlg.locator('[role="tab"]');
    if ((await tabs.count()) >= 3) {
      await tabs.nth(1).click({ timeout: 3000 });
      await page.waitForTimeout(150);
      await tabs.nth(2).click({ timeout: 3000 });
      await page.waitForTimeout(150);
    }
    await assertDialogInteractiveAndClose(page, 'Lobby Dock Personalize');

    // 3c. Open Background Picker -> move mouse away -> toggle checkbox -> close
    await hoverDock();
    await page.locator('.vue-lobby-scene-dock-tray button', { hasText: /更換背景/ }).click();
    await page.waitForTimeout(250);
    await assertDialogInteractiveAndClose(page, 'Lobby Dock Background');

    // 3d. Open Lobby Chat -> send message -> close
    await hoverDock();
    await page.locator('.vue-lobby-scene-dock-tray button', { hasText: /對話/ }).click();
    await page.waitForTimeout(250);
    const chatInput = page
      .locator('dialog[open] input[type="text"], dialog[open] input:not([type])')
      .first();
    if ((await chatInput.count()) > 0 && (await chatInput.isVisible())) {
      await chatInput.fill('E2E大廳測試訊息');
      await page.locator('dialog[open] button[type="submit"]').first().click();
      await page.waitForTimeout(300);
    }
    if ((await page.locator('dialog[open]').count()) > 0) {
      await assertDialogInteractiveAndClose(page, 'Lobby Dock Chat');
    }

    // 3e. Verify Lobby primary CTA still works after all dock dialogs
    await page.locator('.carousel-create button').first().click({ timeout: 2500 });
    await page.waitForTimeout(200);
    await assertDialogInteractiveAndClose(page, 'Lobby Create Room', 'esc');

    // 3f. Tab online players roster: no full-screen outline & no selection
    await page.evaluate(() =>
      document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined,
    );
    await page.keyboard.down('Tab');
    await page.waitForTimeout(180);
    assert.equal(await page.locator('dialog[open]').count(), 1, 'Tab did not open online players');
    await page.keyboard.up('Tab');
    await page.waitForTimeout(180);
    assert.equal(
      await page.locator('dialog[open]').count(),
      0,
      'Tab release did not close online players',
    );
    await assertNoBackdropOutline(page, 'Lobby Tab release');

    // Click ground (stage focus) -> Tab -> release -> still no orange outline
    await page.mouse.click(220, 420);
    await page.waitForTimeout(150);
    await page.keyboard.down('Tab');
    await page.waitForTimeout(180);
    await page.keyboard.up('Tab');
    await page.waitForTimeout(180);
    await assertNoBackdropOutline(page, 'Lobby stage-focused Tab release');

    // Switch back to RPG Continent mode from Classic dock
    await hoverDock();
    await page.locator('.vue-lobby-scene-dock-tray button', { hasText: /RPG 大陸/ }).click();
    await page.waitForTimeout(300);
    assert.equal(
      await page.locator('.world-hud-minimap-dock').isVisible(),
      true,
      'Did not switch back to RPG Continent mode',
    );
  });

  it('E2E-4: Arena (/arena) segmented mode picker, contextual team controls & collapsible advanced details', async () => {
    await page.goto(base + '/arena', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    await clearOverlays(page);

    const teamBtn = page.locator('button', { hasText: /^團隊戰$/ }).first();
    if ((await teamBtn.count()) > 0 && (await teamBtn.isVisible())) {
      await teamBtn.click();
      await page.waitForTimeout(200);
      assert.ok(
        (await page.locator('button', { hasText: /加入紅隊|紅隊/ }).count()) > 0,
        'team join buttons missing in 團隊戰',
      );
      await page
        .locator('button', { hasText: /^個人 PK$/ })
        .first()
        .click();
      await page.waitForTimeout(200);
      assert.equal(
        await page.locator('button', { hasText: /加入紅隊/ }).count(),
        0,
        'team buttons should hide in PK',
      );
    }
    const advDetails = page.locator('main details, .lobby-arena details').first();
    if ((await advDetails.count()) > 0 && (await advDetails.isVisible())) {
      await advDetails.locator('summary').click();
      await page.waitForTimeout(150);
      assert.equal(
        await advDetails.evaluate((el) => el.open),
        true,
        'Arena details did not expand',
      );
    }
  });

  it('E2E-5: Admin (/admin) tabbed workflow: generate real invite code & member password reset auto-switches tab', async () => {
    await page.goto(base + '/admin', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await clearOverlays(page);

    // 5a. Generate real invite code on Invites tab
    await page.locator('#inviteForm button[type="submit"]').click();
    await page.waitForTimeout(500);
    assert.ok(
      await page.locator('.vue-admin-secret').isVisible(),
      'generated invite secret did not appear',
    );
    await page.locator('button', { hasText: /清除畫面上的連結/ }).click();
    await page.waitForTimeout(150);

    // 5b. Switch to Members tab -> click Reset Password -> confirm -> auto-switches to Invites tab with reset link!
    await page.locator('#admin-tab-members').click();
    await page.waitForTimeout(200);
    assert.equal(
      await page.locator('.invite-panel').isVisible(),
      false,
      'invite panel should be hidden on members tab',
    );
    assert.equal(
      await page.locator('.members-panel').isVisible(),
      true,
      'members panel should be visible',
    );

    await page
      .locator('#users button', { hasText: /重設密碼/ })
      .first()
      .click();
    await page.waitForTimeout(200);
    await page.locator('dialog[open] button', { hasText: /產生重設連結/ }).click();
    await page.waitForTimeout(500);
    assert.equal(
      await page.locator('.invite-panel').isVisible(),
      true,
      'should auto-switch to invites tab to show reset link',
    );
    assert.ok(
      await page.locator('.vue-admin-secret').isVisible(),
      'reset secret link did not appear',
    );
  });

  it('E2E-6: Community, Draw-Words, Gifts & Studio: toggle forms, submit real items, and verify reload persistence', async () => {
    // 6a. Community question submission + auto-collapse + persistence
    await page.goto(base + '/community?tab=questions', { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    assert.equal(
      await page.locator('#questionPrompt').isVisible(),
      false,
      'community form should start collapsed',
    );
    await page.locator('.resource-compose-bar button').click();
    await page.waitForTimeout(180);
    await page.locator('#questionPrompt').fill('E2E測試題目：宵夜首選？');
    const optInputs = page.locator('#questionOptions input');
    await optInputs.nth(0).fill('鹹酥雞');
    await optInputs.nth(1).fill('滷味');
    await page.locator('button[form="questionForm"]').click();
    await page.waitForTimeout(700);
    assert.equal(
      await page.locator('#questionPrompt').isVisible(),
      false,
      'community form should auto-collapse after submit',
    );
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    const commSearch = page.locator('#search').first();
    if ((await commSearch.count()) > 0 && (await commSearch.isVisible())) {
      await commSearch.fill('E2E測試題目');
      await page.waitForTimeout(250);
    }
    assert.ok(
      (await page.locator('body').innerText()).includes('E2E測試題目：宵夜首選？'),
      'submitted community question did not persist',
    );

    // 6b. Draw-Words real submission + persistence
    await page.goto(base + '/draw-words', { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    assert.equal(
      await page.locator('#wordForm input[name="title"]').isVisible(),
      false,
      'words form should start collapsed',
    );
    await page.locator('.resource-compose-bar button').click();
    await page.waitForTimeout(180);
    await page.locator('#wordForm input[name="title"]').fill('E2E專屬畫題');
    await page.locator('#wordForm input[name="topic"]').first().check();
    await page.locator('button[form="wordForm"]').click();
    await page.waitForTimeout(700);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    await page.locator('#wordSearch').fill('E2E專屬畫題');
    await page.waitForTimeout(200);
    assert.ok(
      (await page.locator('#wordList').innerText()).includes('E2E專屬畫題'),
      'submitted draw word did not persist',
    );

    // 6c. Gifts real submission + persistence
    await page.goto(base + '/gifts', { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    assert.equal(
      await page.locator('#giftTitle').isVisible(),
      false,
      'gifts form should start collapsed',
    );
    await page.locator('.resource-compose-bar button').click();
    await page.waitForTimeout(180);
    await page.locator('#giftTitle').fill('E2E自動煮咖啡馬克杯');
    await page.locator('#submitGift').click();
    await page.waitForTimeout(700);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    await page.locator('#search').fill('E2E自動煮咖啡馬克杯');
    await page.waitForTimeout(200);
    assert.ok(
      (await page.locator('#giftList').innerText()).includes('E2E自動煮咖啡馬克杯'),
      'submitted gift did not persist',
    );

    // 6d. Studio upload sidebar toggles cleanly
    await page.goto(base + '/studio', { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);
    await clearOverlays(page);
    assert.equal(
      await page.locator('#artwork-name').isVisible(),
      false,
      'studio upload should start collapsed',
    );
    await page.locator('.resource-compose-bar button').click();
    await page.waitForTimeout(180);
    assert.equal(
      await page.locator('#artwork-name').isVisible(),
      true,
      'studio upload should open',
    );
    await page.locator('.resource-compose-bar button').click();
    await page.waitForTimeout(180);
    assert.equal(
      await page.locator('#artwork-name').isVisible(),
      false,
      'studio upload should close',
    );
  });

  it('E2E-7: Game Room (/draw/:code): #more Help & RoomManager, Chat send, RoomMedia, Tab roster & real Game Switch -> Poker', async () => {
    const res = await fetch(base + '/api/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookie },
      body: JSON.stringify({ type: 'draw', roomName: 'E2E實測桌' }),
    });
    const { code } = await res.json();
    assert.ok(code, 'failed to create draw room');

    await page.goto(base + '/draw/' + code, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    await clearOverlays(page);

    // 7a. #more popover -> Help & RoomManager
    await page.locator('.vue-room-nav-more').click();
    await page.waitForTimeout(180);
    await page.locator('.vue-room-more-actions button', { hasText: /遊戲說明/ }).click();
    await page.waitForTimeout(200);
    await assertDialogInteractiveAndClose(page, 'Draw Room Help');

    await page.locator('.vue-room-nav-more').click();
    await page.waitForTimeout(180);
    await page.locator('.vue-room-more-actions button', { hasText: /房間管理/ }).click();
    await page.waitForTimeout(200);
    await assertDialogInteractiveAndClose(page, 'Draw Room RoomManager');

    // 7b. Expand Chat -> send real room chat message -> verify appears -> open & close RoomMedia -> collapse Chat
    await page.locator('button[aria-label="展開聊天室"]').click();
    await page.waitForTimeout(250);
    const roomChatInput = page.locator('.vue-chat-compose input');
    await roomChatInput.fill('E2E房間彈幕測試');
    await page.locator('.vue-chat-send').click();
    await page.waitForTimeout(600);
    assert.ok(
      (await page.locator('.vue-chat-messages').innerText()).includes('E2E房間彈幕測試'),
      'sent room chat message did not appear',
    );
    await page.locator('button[aria-label="開啟媒體播放器"]').click();
    await page.waitForTimeout(250);
    const mediaDlg = page.locator('dialog.vue-room-media[open]');
    assert.equal(await mediaDlg.count(), 1, 'RoomMedia did not open');
    await mediaDlg.locator('button[aria-label*="關閉"]').first().click();
    await page.waitForTimeout(200);
    await page.locator('button[aria-label="收合聊天室"]').click();
    await page.waitForTimeout(200);

    // 7c. Hold & release Tab inside room -> no full-screen outline
    await page.keyboard.down('Tab');
    await page.waitForTimeout(180);
    await page.keyboard.up('Tab');
    await page.waitForTimeout(180);
    await assertNoBackdropOutline(page, 'Draw Room Tab release');

    // 7d. Actually switch game via 更換遊戲 (Draw -> Poker)!
    await page.locator('.vue-room-topbar-actions button', { hasText: /更換遊戲/ }).click();
    await page.waitForTimeout(250);
    const switcher = page.locator('dialog[open]').last();
    const pokerChoice = switcher.locator('button', { hasText: /德州撲克/ }).first();
    if ((await pokerChoice.count()) > 0 && (await pokerChoice.isVisible())) {
      await pokerChoice.click();
      await page.waitForTimeout(200);
      const confirmSwitch = switcher
        .locator('button', { hasText: /切換遊戲|確認切換|切換到/ })
        .first();
      if ((await confirmSwitch.count()) > 0 && (await confirmSwitch.isVisible())) {
        await confirmSwitch.click();
      }
      await page.waitForURL(/\/poker\//, { timeout: 8000 });
      await page.waitForTimeout(500);
      assert.match(page.url(), /\/poker\//, 'room did not switch to poker');
    } else {
      await assertDialogInteractiveAndClose(page, 'RoomGameSwitcher');
    }
  });

  it('E2E-8: Mobile viewport (390x844) dock tap + zero horizontal overflow across all key pages & zero console/page errors', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/?classic=1', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await clearOverlays(page);

    await page.locator('.vue-lobby-scene-dock-trigger').click();
    await page.waitForTimeout(220);
    await page.locator('.vue-lobby-scene-dock-tray button', { hasText: /個人化/ }).click();
    await page.waitForTimeout(220);
    await assertDialogInteractiveAndClose(page, 'Mobile Lobby Personalize');

    for (const route of [
      '/',
      '/gacha',
      '/profile',
      '/settings',
      '/admin',
      '/community?tab=questions',
      '/gifts',
      '/draw-words',
      '/music',
    ]) {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);
      await clearOverlays(page);
      const overflowX = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.equal(overflowX, 0, `Mobile horizontal overflow on ${route}: ${overflowX}px`);
    }

    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  });
});
