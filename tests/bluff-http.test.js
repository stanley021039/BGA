'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  { randomUUID } = require('node:crypto');
const { appFixture } = require('./helpers/app-fixture.cjs'),
  { createAuth } = require('../src/auth');
for (const mode of ['text', 'picture'])
  test(
    'bluff HTTP ' + mode + ' auth, private roles, all rounds, history, rejoin and static routing',
    async (t) => {
      const { base } = await appFixture(t, {
        config: { achievementPurpose: 'test', marketAutomationEnabled: false },
        seed: (db) => createAuth(db).bootstrap('bluff_owner', 'synthetic-bluff-password'),
      });
      async function post(route, cookie, data = {}, status = 200) {
        const res = await fetch(base + '/api/' + route, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
            body: JSON.stringify(data),
          }),
          s = await res.json();
        assert.equal(res.status, status, JSON.stringify(s));
        return { s, cookie: res.headers.get('set-cookie')?.split(';')[0] };
      }
      const owner = (
          await post('auth/login', null, {
            username: 'bluff_owner',
            password: 'synthetic-bluff-password',
          })
        ).cookie,
        cookies = [owner];
      for (let i = 1; i < 3; i++) {
        const invite = (await post('admin/invites', owner)).s.code;
        cookies.push(
          (
            await post('auth/register', null, {
              username: 'bluff_peer' + i,
              password: 'synthetic-bluff-password',
              confirmPassword: 'synthetic-bluff-password',
              invite,
            })
          ).cookie,
        );
      }
      await post('create', null, { type: 'bluff' }, 401);
      await post('create', owner, { type: 'bluff', roleSeconds: 11 }, 400);
      const { code } = (await post('create', owner, { type: 'bluff', roleSeconds: 10 })).s;
      for (const c of cookies.slice(1)) await post('join', c, { code });
      await post('settings', cookies[1], { code, levels: [1] }, 403);
      await post('settings', owner, { code, mode: 'invalid' }, 400);
      await post('settings', cookies[1], { code, mode: 'picture' }, 403);
      await post('settings', owner, {
        code,
        levels: mode === 'picture' ? [2, 3] : [1, 2, 3],
        mode,
      });
      await post('start', cookies[1], { code }, 403);
      let s = (await post('start', owner, { code })).s;
      const select = async () => {
        const views = await Promise.all(
          cookies.map(
            async (c) =>
              await (
                await fetch(base + '/api/state?code=' + code, { headers: { Cookie: c } })
              ).json(),
          ),
        );
        const v = views.find((v) => v.me === v.thinkerId);
        assert.ok(views.filter((view) => view !== v).every((view) => !view.choices.length));
        if (mode === 'picture') {
          assert.equal(v.choices.length, 3);
          for (const choice of v.choices) {
            assert.equal(choice.title, '圖片題');
            assert.equal(choice.source, undefined);
            assert.equal(choice.imageCredit, undefined);
            for (const url of Object.values(choice.image)) {
              assert.match(url, /[?]v=/);
              const res = await fetch(base + url, { headers: { Cookie: owner } });
              assert.equal(res.status, 200);
              assert.equal(res.headers.get('content-type'), 'image/webp');
              assert.match(res.headers.get('cache-control'), /immutable/);
              await res.arrayBuffer();
              const stale = await fetch(base + url.split('?')[0] + '?v=wrong', {
                headers: { Cookie: owner },
              });
              assert.match(stale.headers.get('cache-control'), /no-cache/);
              await stale.arrayBuffer();
            }
          }
        } else assert.ok(v.choices.every((choice) => !choice.image));
        s = (
          await post('action', cookies[views.indexOf(v)], {
            code,
            action: 'choose',
            questionId: v.choices[0].id,
            roundId: v.roundId,
            requestId: randomUUID(),
          })
        ).s;
      };
      await select();
      assert.equal(s.options.roleSeconds, 10);
      assert.equal(s.options.mode, mode);
      assert.ok(s.deadline - s.serverNow <= 10000 && s.deadline - s.serverNow > 9000);
      const state = async (c) =>
        await (await fetch(base + '/api/state?code=' + code, { headers: { Cookie: c } })).json();
      for (let round = 0; round < 3; round++) {
        if (s.phase === 'selecting') await select();
        const views = await Promise.all(cookies.map(state));
        assert.equal(views.filter((s) => s.secretAnswer).length, 1);
        if (mode === 'picture') {
          assert.ok(views.every((view) => view.prompt.image.large === views[0].prompt.image.large));
          assert.ok(
            views.every(
              (view) =>
                view.prompt.title === '圖片題' && !view.prompt.imageCredit && !view.prompt.source,
            ),
          );
        }
        for (const v of views.filter((v) => v.myRole !== 'honest')) {
          assert.equal(v.secretAnswer, null);
          assert.equal(v.roles, undefined);
          assert.equal(v.prompt.answer, undefined);
        }
        for (const c of cookies)
          await post('action', c, {
            code,
            action: 'ready',
            roundId: s.roundId,
            requestId: randomUUID(),
          });
        const thinker = views.findIndex((v) => v.myRole === 'thinker'),
          honest = views.find((v) => v.myRole === 'honest').me;
        for (let i = 0; i < 3; i++)
          if (i !== thinker)
            await post('action', cookies[i], {
              code,
              action: 'spoken',
              roundId: s.roundId,
              requestId: randomUUID(),
            });
        s = (
          await post('action', cookies[thinker], {
            code,
            action: 'guess',
            targetId: honest,
            confirmed: true,
            roundId: s.roundId,
            requestId: randomUUID(),
          })
        ).s;
        if (round < 2) {
          await post('reconnect', owner, { code });
          s = (
            await post('action', owner, {
              code,
              action: 'next',
              roundId: s.roundId,
              requestId: randomUUID(),
            })
          ).s;
        }
      }
      assert.equal(s.phase, 'finished');
      assert.equal(s.results.length, 3);
      if (mode === 'picture') {
        assert.equal(new Set(s.results.map((result) => result.questionId)).size, 3);
        assert.ok(
          s.results.every(
            (result) =>
              result.questionId.startsWith('bp') &&
              result.image.large &&
              result.imageCredit.url &&
              result.title !== '圖片題',
          ),
        );
      }
      for (const path of ['/bluff', '/bluff/' + code]) {
        assert.equal((await fetch(base + path, { redirect: 'manual' })).status, 302);
        assert.equal((await fetch(base + path, { headers: { Cookie: owner } })).status, 503);
      } // API-only app: pages come from the Vue build (#233).
      const rooms = await (await fetch(base + '/api/rooms', { headers: { Cookie: owner } })).json();
      assert.equal(rooms.rooms.find((r) => r.code === code).maxPlayers, 9);
    },
  );
