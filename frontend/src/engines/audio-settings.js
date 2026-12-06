let AudioSettings;
/* Personal sound preferences shared by every game; room transport stays on the server. */
(() => {
  if (typeof document === 'undefined') return;
  const key = 'ah-audio-settings',
    listeners = new Set(),
    effects = new Map(),
    effectVolumes = new WeakMap(),
    gameEffects = new Set(),
    priorityEffects = new Set();
  let sceneCueContext, sceneCueBuffer, sceneCueVoice;
  const sceneCues = {
    teleport: {
      level: 0.7,
      duration: 0.42,
      toneDuration: 0.36,
      toneLevel: 0.08,
      filter: [
        [0, 1400],
        [0.035, 6200],
        [0.16, 1800],
        [0.41, 650],
      ],
      tone: [
        [0, 2500],
        [0.025, 4300],
        [0.17, 1300],
        [0.35, 600],
      ],
      envelope: [
        [0, 0.001],
        [0.008, 1],
        [0.14, 0.32],
        [0.21, 0.48],
        [0.415, 0.001],
      ],
    },
    'ultimate-cast': {
      level: 0.26,
      duration: 0.29,
      toneDuration: 0.29,
      toneLevel: 0.28,
      filter: [
        [0, 900],
        [0.045, 1600],
        [0.28, 420],
      ],
      tone: [
        [0, 380],
        [0.045, 570],
        [0.28, 165],
      ],
      envelope: [
        [0, 0.001],
        [0.016, 0.85],
        [0.08, 0.4],
        [0.285, 0.001],
      ],
    },
  };
  const chantDeadlineMs = 12150;
  const gachaCues = {
    'gacha-chant-you-say-run': ['/assets/game-sounds/gacha-chant-you-say-run.mp3', chantDeadlineMs],
    'gacha-chant-il-vento-doro': [
      '/assets/game-sounds/gacha-chant-il-vento-doro.mp3',
      chantDeadlineMs,
    ],
    'gacha-chant-attack-on-titan': [
      '/assets/game-sounds/gacha-chant-attack-on-titan.mp3',
      chantDeadlineMs,
    ],
    'gacha-chant-swordland': ['/assets/game-sounds/gacha-chant-swordland.mp3', chantDeadlineMs],
    'gacha-chant-unicorn': ['/assets/game-sounds/gacha-chant-unicorn.mp3', chantDeadlineMs],
    'gacha-rush': ['/assets/game-sounds/gacha-rush.mp3', 3100],
    'gacha-glint': ['/assets/game-sounds/gacha-glint.mp3', 270],
    'gacha-flat': ['/assets/game-sounds/gacha-flat.mp3', 2450],
    'gacha-shuffle': ['/assets/game-sounds/gacha-shuffle.mp3', 4550],
    'gacha-success': ['/assets/game-sounds/gacha-success.mp3', 4150],
    'gacha-scream': ['/assets/game-sounds/gacha-scream.mp3', 3050],
  };
  const defaults = () => ({
    version: 2,
    music: { enabled: false, volume: 0.3 },
    effects: { enabled: true, volume: 0.25 },
  });
  const validVolume = (value) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
  function normalize(value) {
    const result = defaults();
    for (const kind of ['music', 'effects']) {
      if (typeof value?.[kind]?.enabled === 'boolean') result[kind].enabled = value[kind].enabled;
      if (validVolume(value?.[kind]?.volume)) result[kind].volume = value[kind].volume;
    }
    return result;
  }
  function read() {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        const savedValue = JSON.parse(saved),
          result = normalize(savedValue);
        if (savedValue?.version !== 2) result.effects.enabled = true;
        return result;
      }
      const result = defaults();
      result.music.enabled = localStorage.getItem('ah-music-listen') === 'on';
      for (const [kind, keys] of [
        ['music', ['ah-music-volume']],
        ['effects', ['ah-gift-volume', 'ah-majority-volume', 'ah-race-volume', 'ah-poker-volume']],
      ])
        for (const old of keys) {
          const raw = localStorage.getItem(old);
          if (raw !== null && raw.trim() !== '' && validVolume(Number(raw))) {
            result[kind].volume = Number(raw);
            break;
          }
        }
      return result;
    } catch {
      return defaults();
    }
  }
  let preferences = read();
  const get = () => normalize(preferences);
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(preferences));
    } catch {}
  }
  function stopEffect(clip) {
    const cleanup = effects.get(clip);
    if (!cleanup) return false;
    effects.delete(clip);
    gameEffects.delete(clip);
    priorityEffects.delete(clip);
    cleanup();
    return true;
  }
  function stopEffects() {
    for (const clip of [...effects.keys()]) stopEffect(clip);
    const context = sceneCueContext;
    sceneCueContext = sceneCueBuffer = undefined;
    if (context) Promise.resolve(context.close()).catch(() => {});
  }
  function notify(gesture = false) {
    const settings = get();
    if (!settings.effects.enabled || !settings.effects.volume) stopEffects();
    else
      for (const clip of effects.keys())
        clip.volume = settings.effects.volume * (effectVolumes.get(clip) ?? 1);
    for (const listener of listeners) listener(settings, { gesture });
  }
  function set(kind, patch, { gesture = false } = {}) {
    if (!['music', 'effects'].includes(kind)) return;
    if (typeof patch.enabled === 'boolean') preferences[kind].enabled = patch.enabled;
    if (validVolume(patch.volume)) preferences[kind].volume = patch.volume;
    persist();
    notify(gesture);
  }
  function subscribe(listener) {
    listeners.add(listener);
    listener(get(), { gesture: false });
    return () => listeners.delete(listener);
  }
  const musicPlayers = new Set(),
    musicInterruptions = new Set();
  function registerMusic(controller) {
    const entry = { controller, resume: false };
    musicPlayers.add(entry);
    if (musicInterruptions.size) {
      entry.resume = controller.isPlaying();
      controller.pause();
    }
    const unregister = () => musicPlayers.delete(entry);
    unregister.requestResume = () => {
      entry.resume = true;
    };
    return unregister;
  }
  function suspendMusic() {
    const token = {};
    musicInterruptions.add(token);
    if (musicInterruptions.size === 1)
      for (const e of musicPlayers) {
        e.resume = !!e.controller.isPlaying();
        e.controller.pause();
      }
    const releaseTable = window.TableMusic?.suspendLocal?.();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      releaseTable?.();
      musicInterruptions.delete(token);
      if (!musicInterruptions.size)
        for (const e of musicPlayers) {
          const resume = e.resume;
          e.resume = false;
          if (resume && !document.hidden && preferences.music.enabled) e.controller.resume();
        }
    };
  }
  function bindPreview(audio) {
    const unregister = registerMusic({
      isPlaying: () => !audio.paused && !audio.ended,
      pause: () => audio.pause(),
      resume: () => {
        if (audio.isConnected !== false) Promise.resolve(audio.play()).catch(() => {});
      },
    });
    const unbind = subscribe((settings) => {
      audio.volume = settings.music.volume;
      audio.muted = !settings.music.enabled;
    });
    const play = () => {
      set('music', { enabled: true }, { gesture: true });
      if (musicInterruptions.size) {
        unregister.requestResume();
        audio.pause();
      }
    };
    const change = () => {
      const current = preferences.music;
      if (audio.volume !== current.volume || audio.muted === current.enabled)
        set('music', { volume: audio.volume, enabled: !audio.muted }, { gesture: true });
    };
    audio.addEventListener('play', play);
    audio.addEventListener('volumechange', change);
    return () => {
      unregister();
      unbind();
      audio.removeEventListener('play', play);
      audio.removeEventListener('volumechange', change);
    };
  }
  function playClip(
    url,
    durationMs,
    {
      onError,
      onStop,
      game = false,
      maxStartDelayMs = 10000,
      priority = false,
      volumeScale = 1,
    } = {},
  ) {
    const settings = preferences.effects;
    if (
      !settings.enabled ||
      !settings.volume ||
      document.hidden ||
      (priority ? priorityEffects.size >= 1 : effects.size - priorityEffects.size >= 4) ||
      (game && !priority && gameEffects.size >= 2)
    )
      return;
    let clip;
    try {
      clip = new Audio(url);
      const scale = validVolume(volumeScale) ? volumeScale : 1;
      effectVolumes.set(clip, scale);
      clip.volume = settings.volume * scale;
      let playing = false,
        deadline = setTimeout(() => {
          if (stopEffect(clip)) onError?.();
        }, maxStartDelayMs);
      effects.set(clip, () => {
        clearTimeout(deadline);
        clip.onplaying = null;
        clip.onended = null;
        clip.onerror = null;
        try {
          clip.pause();
          clip.currentTime = 0;
          clip.removeAttribute('src');
          clip.load();
        } catch {}
        try {
          onStop?.(clip);
        } catch {}
      });
      if (priority) priorityEffects.add(clip);
      else if (game) gameEffects.add(clip);
      if (
        game &&
        document.body.dataset.gameKind === 'quacks' &&
        new URLSearchParams(location.search).has('ui-verify')
      )
        clip.addEventListener('playing', () =>
          console.debug('[quacks-audio] playing ' + new URL(clip.src, location.origin).pathname),
        );
      if (game && url.startsWith('/assets/game-sounds/ping-'))
        clip.addEventListener('playing', () => console.debug('[ping-audio] playing ' + url));
      const started = () => {
        if (!effects.has(clip)) {
          try {
            clip.pause();
          } catch {}
          return;
        }
        if (playing) return;
        playing = true;
        clearTimeout(deadline);
        deadline = setTimeout(() => stopEffect(clip), Math.min(20000, durationMs));
      };
      const failed = () => {
        if (stopEffect(clip)) onError?.();
      };
      clip.onplaying = started;
      clip.onended = () => stopEffect(clip);
      clip.onerror = failed;
      Promise.resolve(clip.play()).then(started, failed);
      return clip;
    } catch {
      if (clip) stopEffect(clip);
      onError?.();
    }
  }
  function rampCue(param, points, at) {
    param.setValueAtTime(points[0][1], at);
    for (const [delay, value] of points.slice(1))
      param.exponentialRampToValueAtTime(value, at + delay);
  }
  function playSceneCue(kind, options) {
    const cue = sceneCues[kind];
    const settings = preferences.effects;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (kind === 'ultimate-cast' && sceneCueVoice?.kind === 'teleport') stopEffect(sceneCueVoice);
    if (
      !Context ||
      sceneCueVoice ||
      !settings.enabled ||
      !settings.volume ||
      document.hidden ||
      effects.size - priorityEffects.size >= 4 ||
      gameEffects.size >= 2
    )
      return;
    let clip, deadline;
    const nodes = [];
    try {
      const context = (sceneCueContext ||= new Context());
      if (!sceneCueBuffer) {
        const rate = Math.min(48000, context.sampleRate);
        sceneCueBuffer = context.createBuffer(
          1,
          Math.ceil(rate * sceneCues.teleport.duration),
          rate,
        );
        const data = sceneCueBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
      }
      const noise = context.createBufferSource(),
        filter = context.createBiquadFilter(),
        chirp = context.createOscillator(),
        chirpGain = context.createGain(),
        envelope = context.createGain(),
        output = context.createGain();
      nodes.push(noise, filter, chirp, chirpGain, envelope, output);
      noise.buffer = sceneCueBuffer;
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      chirp.type = 'sine';
      chirpGain.gain.value = cue.toneLevel;
      noise.connect(filter);
      filter.connect(envelope);
      chirp.connect(chirpGain);
      chirpGain.connect(envelope);
      envelope.connect(output);
      output.connect(context.destination);
      let stopped = false,
        volume = settings.volume;
      clip = {
        kind,
        get volume() {
          return volume;
        },
        set volume(value) {
          volume = value;
          output.gain.value = value * cue.level;
        },
      };
      clip.volume = settings.volume;
      sceneCueVoice = clip;
      const finish = () => stopEffect(clip);
      effects.set(clip, () => {
        stopped = true;
        clearTimeout(deadline);
        noise.onended = null;
        for (const node of nodes) {
          try {
            node.stop?.();
          } catch {}
          try {
            node.disconnect();
          } catch {}
        }
        if (sceneCueVoice === clip) sceneCueVoice = undefined;
        if (context === sceneCueContext) Promise.resolve(context.suspend()).catch(() => {});
        try {
          options.onStop?.(clip);
        } catch {}
      });
      gameEffects.add(clip);
      deadline = setTimeout(finish, 180);
      Promise.resolve(context.resume())
        .then(() => {
          if (stopped || document.hidden || context !== sceneCueContext) return finish();
          clearTimeout(deadline);
          const at = context.currentTime;
          rampCue(filter.frequency, cue.filter, at);
          rampCue(chirp.frequency, cue.tone, at);
          rampCue(envelope.gain, cue.envelope, at);
          noise.onended = finish;
          noise.start(at);
          noise.stop(at + cue.duration);
          chirp.start(at);
          chirp.stop(at + cue.toneDuration);
          deadline = setTimeout(finish, 600);
        })
        .catch(() => {
          finish();
          options.onError?.();
        });
      return clip;
    } catch {
      if (clip) stopEffect(clip);
      else {
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {}
        }
        const context = sceneCueContext;
        sceneCueContext = sceneCueBuffer = undefined;
        if (context) Promise.resolve(context.close()).catch(() => {});
      }
      options.onError?.();
    }
  }
  function playEffect(kind, options = {}) {
    if (Object.hasOwn(sceneCues, kind)) return playSceneCue(kind, options);
    // The 580ms draw recording uses onended; a 1s safety margin tolerates delayed media clocks.
    // Reuse the existing short double tone; warning is a distinct once-per-round cue.
    if (kind === 'countdown-warning') kind = 'turn';
    const cues = {
      'boss-warning': ['/assets/game-sounds/boss-warning-megaman-x4.mp3', 6643],
      'arena-countdown': ['/assets/game-sounds/arena-countdown-tick.mp3', 480],
      'arena-countdown-bell': ['/assets/game-sounds/arena-countdown-bell.mp3', 820],
      'ping-ping': ['/assets/game-sounds/ping-ping.wav', 1126],
      'ping-attention': ['/assets/game-sounds/ping-attention.wav', 2613],
      'ping-question': ['/assets/game-sounds/ping-question.wav', 1131],
      'ping-help': ['/assets/game-sounds/ping-help.wav', 2802],
      'ping-look': ['/assets/game-sounds/ping-look.wav', 1706],
      'ping-voice-amazing': ['/assets/game-sounds/ping-voice-amazing.mp3', 2500],
      'ping-voice-bad': ['/assets/game-sounds/ping-voice-bad.mp3', 4880],
      'ping-voice-card-check': ['/assets/game-sounds/ping-voice-card-check.mp3', 1180],
      'ping-voice-sleep': ['/assets/game-sounds/ping-voice-sleep.mp3', 1120],
      'ping-voice-look': ['/assets/game-sounds/ping-voice-look.mp3', 910],
      'ping-voice-legacy': ['/assets/game-sounds/ping-voice-legacy.mp3', 4250],
      'ping-voice-no-bluff': ['/assets/game-sounds/ping-voice-no-bluff.mp3', 2510],
      'ping-voice-cry': ['/assets/game-sounds/ping-voice-cry.mp3', 700],
      'ping-voice-coward': ['/assets/game-sounds/ping-voice-coward.mp3', 2420],
      'ping-voice-goodnight': ['/assets/game-sounds/ping-voice-goodnight.mp3', 3550],
      'ping-voice-senior': ['/assets/game-sounds/ping-voice-senior.mp3', 2100],
      'ping-voice-practice': ['/assets/game-sounds/ping-voice-practice.mp3', 1570],
      'ping-voice-huh': ['/assets/game-sounds/ping-voice-huh.mp3', 910],
      'ping-voice-what': ['/assets/game-sounds/ping-voice-what.mp3', 2040],
      'ping-voice-gay': ['/assets/game-sounds/ping-voice-gay.mp3', 1000],
      'ping-voice-sword-shield': ['/assets/game-sounds/ping-voice-sword-shield.mp3', 1550],
      'ping-voice-poor-thing': ['/assets/game-sounds/ping-voice-poor-thing.mp3', 900],
      'ping-voice-leather-shoes': ['/assets/game-sounds/ping-voice-leather-shoes.mp3', 1500],
      'ping-voice-answer-me': ['/assets/game-sounds/ping-voice-answer-me.mp3', 1100],
      'ping-voice-why-yelling': ['/assets/game-sounds/ping-voice-why-yelling.mp3', 1200],
      'ping-voice-butt-party': ['/assets/game-sounds/ping-voice-butt-party.mp3', 3850],
      'ping-voice-gay-club': ['/assets/game-sounds/ping-voice-gay-club.mp3', 4200],
      'ping-voice-wings': ['/assets/game-sounds/ping-voice-wings.mp3', 3750],
      'ping-voice-sneak-attack': ['/assets/game-sounds/ping-voice-sneak-attack.mp3', 1000],
      'ping-voice-group-chat': ['/assets/game-sounds/ping-voice-group-chat.mp3', 4200],
      'ping-voice-horn': ['/assets/game-sounds/ping-voice-horn.mp3', 3900],
      'ping-voice-god-of-gamblers': ['/assets/game-sounds/ping-voice-god-of-gamblers.mp3', 3800],
      'ping-voice-after-two-thousand': [
        '/assets/game-sounds/ping-voice-after-two-thousand.mp3',
        3900,
      ],
      'ping-voice-yare-yare': ['/assets/game-sounds/ping-voice-yare-yare.mp3', 2700],
      'ping-voice-nailong-laugh': ['/assets/game-sounds/ping-voice-nailong-laugh.mp3', 2300],
      'ping-voice-i-am-gay': ['/assets/game-sounds/ping-voice-i-am-gay.mp3', 3650],
      'ping-voice-no-no-no': ['/assets/game-sounds/ping-voice-no-no-no.mp3', 7550],
      'ping-voice-wei-wei-meng-meng': [
        '/assets/game-sounds/ping-voice-wei-wei-meng-meng.mp3',
        5300,
      ],
      'entry-home-family': ['/assets/game-sounds/entry-home-family.mp3', 8500],
      'entry-intro': ['/assets/game-sounds/entry-intro-user.mp3', 2040],
      'entrance-soul-world': ['/assets/game-sounds/entrance-soul-world.mp3', 3610],
      'majority-settlement': ['/assets/game-sounds/quacks-settlement-user.wav', 660],
      'quacks-stop': ['/assets/game-sounds/quacks-decline-user.wav', 1811],
      'quacks-settlement': ['/assets/game-sounds/quacks-settlement-user.wav', 660],
      'quacks-explosion': ['/assets/game-sounds/quacks-explosion-fish.wav', 1428],
      'quacks-draw': ['/assets/game-sounds/quacks-push-user.wav', 1580],
      'quacks-danger': ['/assets/game-sounds/quacks-danger.wav', 420],
      'quacks-potion': ['/assets/game-sounds/quacks-drink-real.mp3', 2700],
      'quacks-buy': ['/assets/game-sounds/quacks-buy.wav', 380],
      'quacks-ruby': ['/assets/game-sounds/quacks-ruby.wav', 460],
      'quacks-witch': ['/assets/game-sounds/quacks-witch.wav', 750],
      settlement: ['/assets/game-sounds/quacks-settlement.wav', 420],
      'potion-drink': ['/assets/game-sounds/quacks-drink-real.mp3', 2700],
      'ingredient-draw': ['/assets/game-sounds/quacks-push-user.wav', 1580],
      'card-draw': ['/assets/game-sounds/quacks-card.wav', 1500],
      'bluff-reaction': ['/assets/game-sounds/bluff-reaction.mp3', 1700],
      confirm: ['/assets/gift-sounds/confirmation_001.wav', 10000],
      reveal: ['/assets/gift-sounds/open_001.wav', 10000],
      turn: ['/assets/game-sounds/turn.wav', 720],
      invitation: ['/assets/game-sounds/turn.wav', 720],
      correct: ['/assets/game-sounds/correct-user.mp3', 3500],
      incorrect: ['/assets/game-sounds/incorrect-user.mp3', 1700],
      'dice-roll': ['/assets/game-sounds/dice-roll.wav', 650],
      shot: ['/assets/game-sounds/shot.wav', 1450],
      slam: ['/assets/game-sounds/slam.wav', 680],
      'combat-hit': ['/assets/game-sounds/slam.wav', 680],
      'combat-critical': ['/assets/game-sounds/slam.wav', 680],
      'combat-heavy': ['/assets/game-sounds/quacks-explosion.wav', 1600],
      'combat-block': ['/assets/game-sounds/gacha-glint.mp3', 270],
      'combat-shatter': ['/assets/game-sounds/slam.wav', 680],
      'combat-pickup': ['/assets/game-sounds/gacha-glint.mp3', 270],
      explosion: ['/assets/game-sounds/quacks-explosion.wav', 1600],
      nitro: ['/assets/game-sounds/nitro.wav', 1400],
      skid: ['/assets/game-sounds/skid.wav', 740],
    };
    const cue = Object.hasOwn(gachaCues, kind)
      ? gachaCues[kind]
      : Object.hasOwn(cues, kind)
        ? cues[kind]
        : null;
    if (cue) {
      const release =
        ['correct', 'incorrect'].includes(kind) &&
        preferences.effects.enabled &&
        preferences.effects.volume &&
        !document.hidden &&
        effects.size < 4 &&
        gameEffects.size < 2
          ? suspendMusic()
          : null;
      const clip = playClip(cue[0], cue[1], {
        volumeScale: kind === 'combat-pickup' ? 0.22 : 1,
        onError: options.onError,
        priority: kind.startsWith('arena-countdown') || kind === 'boss-warning',
        onStop: (item) => {
          release?.();
          options.onStop?.(item);
        },
        game: kind !== 'invitation',
        maxStartDelayMs:
          kind === 'gacha-glint' || kind.startsWith('combat-')
            ? 180
            : kind === 'confirm' || kind === 'reveal'
              ? 10000
              : kind.startsWith('ping-voice-')
                ? 5000
                : kind.startsWith('gacha-chant-') ||
                    ['ingredient-draw', 'quacks-draw', 'quacks-stop', 'boss-warning'].includes(kind)
                  ? 3000
                  : kind.startsWith('arena-countdown')
                    ? 350
                    : 1000,
      });
      if (!clip) release?.();
      return clip;
    }
  }
  // Only server-issued character sound resources may use the controlled effect player.
  function playExpression(sound, options = {}) {
    if (
      !sound ||
      typeof sound.url !== 'string' ||
      !Number.isInteger(sound.durationMs) ||
      sound.durationMs < 1 ||
      sound.durationMs > 10000
    )
      return;
    try {
      const url = new URL(sound.url, location.origin),
        uuid = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
      if (
        url.origin !== location.origin ||
        url.username ||
        url.password ||
        url.hash ||
        !new RegExp(
          '^/assets/characters/sounds/' +
            uuid +
            '/(?:happy|sad|surprised|thinking|angry|emote-' +
            uuid +
            ')$',
          'i',
        ).test(url.pathname)
      )
        return;
      const queries = [...url.searchParams];
      if (
        queries.length > 1 ||
        (queries.length === 1 && (queries[0][0] !== 'v' || !/^[a-f0-9]{64}$/i.test(queries[0][1])))
      )
        return;
      return playClip(url.pathname + url.search, sound.durationMs, options);
    } catch {}
  }
  // Browsers may require a fresh gesture after navigation, including default-enabled effects.
  const unlock = (event) => {
    if (event.isTrusted) notify(true);
  };
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopEffects();
  });
  window.addEventListener('pagehide', stopEffects);
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) {
      preferences = read();
      notify();
    }
  });
  persist();
  AudioSettings = {
    canPlayGameEffect: () => effects.size - priorityEffects.size < 4 && gameEffects.size < 2,
    get,
    set,
    subscribe,
    bindPreview,
    registerMusic,
    suspendMusic,
    isMusicSuspended: () => musicInterruptions.size > 0,
    playEffect,
    gachaEffectAssets: Object.values(gachaCues).map(([url]) => url),
    playExpression,
    stopEffect,
    stopEffects,
  };
})();

export default AudioSettings;
