import AudioSettings from './audio-settings.js';
let GameSounds;
/* Live game cues share the effect player; rendering and sound preferences are independent. */
((root) => {
  'use strict';
  const document = root.document;
  let visibilityEpoch = 0;
  document?.addEventListener('visibilitychange', () => {
    visibilityEpoch++;
  });
  const known = new Set([
    'turn',
    'correct',
    'dice-roll',
    'ingredient-draw',
    'card-draw',
    'potion-drink',
    'quacks-explosion',
    'quacks-stop',
    'quacks-settlement',
    'settlement',
    'shot',
    'slam',
    'explosion',
    'nitro',
    'skid',
    'confirm',
    'reveal',
    'quacks-draw',
    'quacks-danger',
    'quacks-potion',
    'quacks-buy',
    'quacks-ruby',
    'quacks-witch',
    'countdown-warning',
    'boss-warning',
    'arena-countdown',
    'arena-countdown-bell',
    'combat-hit',
    'combat-critical',
    'combat-heavy',
    'combat-block',
    'combat-pickup',
  ]);
  const quietCues = new Set(['shot', 'slam', 'nitro', 'skid']);
  function create({ now = () => Date.now(), maxSeen = 256, maxGapMs = 5000 } = {}) {
    maxSeen = Math.max(1, Math.min(1024, Number(maxSeen) || 256));
    // Room streams can wait ten seconds between unchanged safety polls.
    maxGapMs = Math.max(1, Math.min(15000, Number(maxGapMs) || 5000));
    let context = null,
      version = -1,
      lastAt = 0,
      initialized = false,
      live = false,
      epoch = 0,
      visibleAt = visibilityEpoch,
      destroyed = false,
      lastQuietAt = -Infinity;
    const seen = new Set(),
      clips = new Set();
    function stop() {
      for (const clip of [...clips]) AudioSettings?.stopEffect?.(clip);
      clips.clear();
    }
    function invalidate() {
      epoch++;
      live = false;
      stop();
      lastQuietAt = -Infinity;
    }
    function reset() {
      invalidate();
      context = null;
      version = -1;
      initialized = false;
      lastAt = 0;
      visibleAt = visibilityEpoch;
      seen.clear();
    }
    function update(state, { connected = true } = {}) {
      if (destroyed) return false;
      const next = String(state?.code || ''),
        nextVersion = Number.isFinite(state?.version) ? state.version : version,
        at = now();
      const same = initialized && context === next,
        visible = visibleAt === visibilityEpoch,
        gap = at - lastAt <= maxGapMs && at >= lastAt;
      if (same && nextVersion < version) {
        live = false;
        return false;
      }
      if (!same) {
        invalidate();
        seen.clear();
      } else if (!connected || document?.hidden || !visible || !gap) invalidate();
      live = same && connected && !document?.hidden && visible && gap;
      context = next;
      version = nextVersion;
      lastAt = at;
      visibleAt = visibilityEpoch;
      initialized = true;
      return live;
    }
    function play(
      cue,
      key,
      {
        live: eligible = live,
        epoch: token = epoch,
        quiet = quietCues.has(cue),
        onStop,
        retryIfUnavailable = false,
      } = {},
    ) {
      if (destroyed || !known.has(cue) || key == null) return;
      key = String(key);
      if (seen.has(key)) return;
      seen.add(key);
      while (seen.size > maxSeen) seen.delete(seen.values().next().value);
      if (
        !eligible ||
        !live ||
        token !== epoch ||
        visibleAt !== visibilityEpoch ||
        document?.hidden
      )
        return;
      const at = now();
      if (quiet && at - lastQuietAt < 250) return;
      let ended = false;
      const allowRetry = () => {
        if (retryIfUnavailable && token === epoch) seen.delete(key);
      };
      const clip = AudioSettings?.playEffect?.(cue, {
        onError: allowRetry,
        onStop: (item) => {
          ended = true;
          clips.delete(item);
          try {
            onStop?.(item);
          } catch {}
        },
      });
      if (!clip) allowRetry();
      if (clip && !ended) {
        clips.add(clip);
        if (quiet) lastQuietAt = at;
      }
      return clip;
    }
    const hide = () => {
      if (document?.hidden) invalidate();
    };
    const leave = () => reset();
    document?.addEventListener('visibilitychange', hide);
    root.addEventListener?.('pagehide', leave);
    return {
      update,
      play,
      hasCapacity: () => AudioSettings?.canPlayGameEffect?.() !== false,
      epoch: () => epoch,
      disconnect() {
        invalidate();
        initialized = false;
      },
      reset,
      stop,
      size: () => seen.size,
      destroy() {
        if (destroyed) return;
        reset();
        destroyed = true;
        document?.removeEventListener?.('visibilitychange', hide);
        root.removeEventListener?.('pagehide', leave);
      },
    };
  }
  GameSounds = { create };
})(typeof window === 'object' ? window : globalThis);

export default GameSounds;
