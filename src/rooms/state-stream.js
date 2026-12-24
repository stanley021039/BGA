'use strict';
const { createHash } = require('node:crypto');

// Pushes each seated player's own room view when it changes, so everyone at a
// table sees a move at the same moment instead of on their next poll.
//
// Changes are announced with notify(room): the app calls it after every room
// request and every timed or bot transition. A slow sweep also re-checks every
// watched room, which catches changes no caller announced (presence, expiring
// emoji). A view is only sent when it differs from the last one that player
// received, ignoring the server clock.
//
// An open stream counts as the player being present: polling used to refresh
// the seat on every read, so the sweep does it through onAlive instead.
const withoutClock = (key, value) => (key === 'serverNow' ? undefined : value);
// Identifies a view's content for polling clients (`/api/state?since=`).
function stateTag(view) {
  return createHash('sha1')
    .update(JSON.stringify(view, withoutClock))
    .digest('base64url')
    .slice(0, 16);
}

function createStateStream({
  project,
  valid = () => true,
  onFlush = () => {},
  onAlive = () => {},
  onHeartbeat = () => {},
  onConnectionsChanged = () => {},
  sweepMs = 1000,
  shouldFastSweep,
  heartbeatMs = 15000,
  heartbeatEvents = false,
  roomLimit = 64,
  userLimit = 3,
  minGapMs = 0,
  stallMs = 10000,
  backlogBytes = 1024 * 1024,
  diffView,
}) {
  const rooms = new Map(),
    pending = new Map();
  let scheduled = false,
    closed = false;
  const event = (kind, data) => 'event: ' + kind + '\ndata: ' + data + '\n\n';

  function write(entry, text) {
    if (entry.closed) return false;
    try {
      // `false` only means the buffer passed its high-water mark. One busy scene
      // view (24 KB) does that on a healthy connection (#496), so wait for drain.
      if (!entry.res.write(text) && !entry.blockedAt) {
        entry.blockedAt = Date.now();
        entry.res.once('drain', () => {
          entry.blockedAt = 0;
          if (entry.waiting && !entry.closed) send(entry);
        });
      }
      if (!stalled(entry)) return true;
    } catch {
      /* The connection is already gone. */
    }
    entry.close();
    return false;
  }
  // A client that cannot keep up reconnects and receives a fresh view.
  function stalled(entry) {
    return (
      !!entry.blockedAt &&
      (Date.now() - entry.blockedAt >= stallMs || entry.res.writableLength > backlogBytes)
    );
  }
  function send(entry) {
    if (!valid(entry)) return entry.close();
    if (!project) return;
    // Never queue views behind an unread one; the newest is sent after drain.
    entry.waiting = !!entry.blockedAt;
    if (entry.waiting) {
      if (stalled(entry)) entry.close();
      return;
    }
    // A busy channel can change faster than anyone needs to see: within the gap
    // the view is not even built, and the next sweep sends what waited.
    const gap = typeof minGapMs === 'function' ? minGapMs(entry) : minGapMs;
    if (gap && Date.now() - entry.sentAt < gap) return;
    let view;
    try {
      view = project(entry.room, entry.playerId, entry);
    } catch {
      return entry.close();
    }
    const tag = stateTag(view);
    if (tag === entry.tag) return;
    const full = JSON.stringify({ ...view, stateTag: tag });
    let kind = 'state';
    let data = full;
    if (diffView && entry.context?.delta) {
      // Parse the serialized view to detach the baseline from mutable combat objects.
      const next = JSON.parse(full);
      if (entry.baseline && entry.tag && Date.now() - entry.fullAt < 10000) {
        const patch = JSON.stringify(diffView(entry.baseline, next));
        if (patch.length < full.length) {
          kind = 'state-delta';
          data = patch;
        }
      }
      entry.baseline = next;
      if (kind === 'state') entry.fullAt = Date.now();
    }
    if (write(entry, event(kind, data))) {
      entry.tag = tag;
      entry.sentAt = Date.now();
    }
  }
  function flush() {
    scheduled = false;
    const batch = [...pending.values()];
    pending.clear();
    for (const room of batch) {
      try {
        onFlush(room);
      } catch (error) {
        console.error(error);
      }
      for (const entry of [...(rooms.get(room.code) || [])]) if (entry.room === room) send(entry);
    }
  }
  function notify(room) {
    if (
      closed ||
      !room?.code ||
      ![...(rooms.get(room.code) || [])].some((entry) => entry.room === room)
    )
      return;
    pending.set(room.code, room);
    if (!scheduled) {
      scheduled = true;
      setImmediate(flush);
    }
  }
  // Timers run only while someone is connected.
  let sweep = null,
    fastSweep = null,
    heartbeat = null;
  function startTimers() {
    if (heartbeat) return;
    if (project) {
      sweep = setInterval(sweepRooms, sweepMs);
      sweep.unref();
      if (shouldFastSweep) {
        fastSweep = setInterval(sweepFastRooms, 250);
        fastSweep.unref();
      }
    }
    heartbeat = setInterval(beat, heartbeatMs);
    heartbeat.unref();
  }
  function stopTimers() {
    clearInterval(sweep);
    clearInterval(fastSweep);
    clearInterval(heartbeat);
    sweep = fastSweep = heartbeat = null;
  }
  function sweepFastRooms() {
    for (const set of rooms.values()) {
      const room = set.values().next().value?.room;
      if (room && shouldFastSweep(room))
        for (const entry of [...set]) if (entry.room === room) send(entry);
    }
  }
  function sweepRooms() {
    for (const set of [...rooms.values()]) {
      let room = null;
      for (const entry of [...set]) {
        if (!valid(entry)) {
          entry.close();
          continue;
        }
        room = entry.room;
        try {
          onAlive(entry);
        } catch {
          entry.close();
        }
      }
      if (room) notify(room);
    }
  }
  function beat() {
    for (const set of [...rooms.values()])
      for (const entry of [...set]) {
        if (!valid(entry)) entry.close();
        else if (write(entry, heartbeatEvents ? event('heartbeat', '{}') : ': heartbeat\n\n'))
          onHeartbeat(entry);
      }
  }

  // `context` is kept on the entry for project (the lobby's entrance effect).
  function subscribe(room, { req, res, user, playerId, context = null }) {
    if (closed) return null;
    const set = rooms.get(room.code) || new Set();
    if (set.size >= roomLimit || [...set].filter((e) => e.userId === user.id).length >= userLimit)
      return null;
    const entry = {
      room,
      req,
      res,
      user,
      userId: user.id,
      playerId,
      context,
      tag: null,
      baseline: null,
      fullAt: 0,
      sentAt: 0,
      blockedAt: 0,
      waiting: false,
      closed: false,
      close() {
        if (entry.closed) return;
        entry.closed = true;
        req.off('close', entry.close);
        set.delete(entry);
        if (!set.size && rooms.get(room.code) === set) rooms.delete(room.code);
        if (!rooms.size) stopTimers();
        onConnectionsChanged(entry.room);
        try {
          res.end();
        } catch {
          /* Already closed. */
        }
      },
    };
    set.add(entry);
    rooms.set(room.code, set);
    startTimers();
    req.once('close', entry.close);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    // Asks the browser to wait a moment before reconnecting.
    write(entry, 'retry: 2000\n\n');
    // Advertise observable health immediately, including when the connection
    // stalls before its first periodic heartbeat reaches the browser.
    if (heartbeatEvents) write(entry, event('heartbeat', '{}'));
    send(entry);
    if (!entry.closed) onConnectionsChanged(room);
    return entry;
  }
  // Small signals (new chat message, new invitation) that tell a page to read
  // that resource now instead of on its next slow poll.
  function hint(code, kind) {
    for (const entry of [...(rooms.get(code) || [])]) write(entry, event(kind, '{}'));
  }
  function hintUser(userId, kind) {
    for (const set of [...rooms.values()])
      for (const entry of [...set]) if (entry.userId === userId) write(entry, event(kind, '{}'));
  }
  function publish(code, kind, data, { excludeUserId } = {}) {
    const text = event(kind, JSON.stringify(data));
    for (const entry of [...(rooms.get(code) || [])]) {
      if (!valid(entry)) entry.close();
      else if (entry.userId !== excludeUserId) write(entry, text);
    }
  }
  const watched = (code) => !!rooms.get(code)?.size;
  function viewerNames(room, include = () => true) {
    const names = new Map();
    for (const entry of rooms.get(room.code) || [])
      if (entry.room === room && include(entry)) names.set(entry.userId, entry.user.display_name);
    return [...names.values()];
  }
  function closeRoom(code) {
    for (const entry of [...(rooms.get(code) || [])]) entry.close();
    rooms.delete(code);
    pending.delete(code);
  }
  function close() {
    closed = true;
    for (const code of [...rooms.keys()]) closeRoom(code);
    stopTimers();
  }
  function rebind(previous, next) {
    if (previous.code !== next.code) throw Error('Cannot rebind another room');
    pending.delete(previous.code);
    for (const entry of rooms.get(previous.code) || [])
      if (entry.room === previous) {
        entry.room = next;
        entry.tag = null;
        entry.baseline = null;
      }
    notify(next);
  }
  return {
    subscribe,
    notify,
    hint,
    hintUser,
    publish,
    watched,
    viewerNames,
    closeRoom,
    close,
    rebind,
  };
}

module.exports = { createStateStream, stateTag };
