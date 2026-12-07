import AudioSettings from '../engines/audio-settings.js';
import ColorScheme from '../engines/color-scheme.js';
import MotionPolicy from '../engines/motion-policy.js';
import MediaAppearance from '../engines/media-appearance.js';
import BarrageFrames from '../engines/barrage-frames.js';
import EntryPreferences from '../engines/entry-intro.js';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { clampHudScale, clampSceneFov } from '../services/scene-camera';
import { defineStore } from 'pinia';
import type { BarrageController, BarrageRenderer, ExpressionPlayback } from '../contracts/social';
import type { RoomSnapshot } from '../contracts/room';
export interface MotionGate {
  update(snapshot: RoomSnapshot, options: { connected: boolean }): boolean;
  take(key: string, eligible?: boolean): boolean;
  dispose(): void;
}

type Theme = 'auto' | 'light' | 'dark';
interface ColorState {
  preference: Theme;
  scheme: 'light' | 'dark';
}
interface MotionState {
  enabled: boolean;
  barrages: boolean;
  reduced: boolean;
}
interface EntryState {
  enabled: boolean;
  persisted: boolean;
}
interface AudioState {
  version: number;
  music: { enabled: boolean; volume: number };
  effects: { enabled: boolean; volume: number };
}
export interface FrameOption {
  id: string;
  label: string;
  group?: string;
  achievementId?: string;
}
interface FrameState {
  version: number;
  enabled: boolean;
  selected: string;
}

declare global {
  interface Window {
    EntryOpening?: {
      get: () => string;
      remember: (id: string) => void;
      resolve: () => Promise<{
        id: string;
        image: string;
        sound: string;
        duration: number;
        label: string;
      }>;
    };
    EntryPreferences?: {
      get(): EntryState;
      set(enabled: boolean): EntryState;
      subscribe(fn: (state: EntryState) => void): () => void;
    };
    ColorScheme?: {
      get(): ColorState;
      set(theme: Theme): ColorState;
      subscribe(fn: (state: ColorState) => void): () => void;
    };
    MotionPolicy?: {
      get(): MotionState;
      set(value: Partial<MotionState>): MotionState;
      subscribe(fn: (state: MotionState) => void): () => void;
      createBarrageController(show: BarrageRenderer): BarrageController;
      createGate(): MotionGate;
      allowsMotion(): boolean;
      animate(
        node: Element | null,
        keyframes: Keyframe[],
        options: KeyframeAnimationOptions,
      ): Animation | null;
    };
    AudioSettings?: {
      get(): AudioState;
      subscribe(fn: (state: AudioState) => void): () => void;
      bindPreview(audio: HTMLAudioElement): () => void;
      set(
        kind: 'music' | 'effects',
        value: { enabled?: boolean; volume?: number },
        options?: { gesture?: boolean },
      ): void;
      stopEffect(clip: HTMLAudioElement | null | undefined): boolean;
      gachaEffectAssets: readonly string[];
      prepareSceneAudio?(): void;
      playEffect?(
        cue: string,
        options?: { onError?: () => void; onStop?: (clip: HTMLAudioElement) => void },
      ): HTMLAudioElement | undefined;
      playExpression(
        sound: { url: string; durationMs: number },
        options?: { onStop?: (clip: HTMLAudioElement) => void; onError?: () => void },
      ): HTMLAudioElement | undefined;
    };
    ExpressionSounds?: {
      encodeFile(file: File | null): Promise<{ base64: string; durationMs: number }>;
      create(): ExpressionPlayback;
    };
    BarrageFrames?: {
      options: readonly FrameOption[];
      canUse?(id: string, kind?: 'barrage' | 'media'): boolean;
      get(): FrameState;
      set(value: Partial<FrameState>): FrameState;
      subscribe(fn: (state: FrameState) => void): () => void;
      decorate(
        node: HTMLElement,
        frame: { kind: 'builtin'; id: string; version: 1 },
        name: string,
        message: string,
      ): HTMLElement;
      place(layer: HTMLElement, bubble: HTMLElement): boolean;
    };
    MediaAppearance?: {
      get(): string;
      set(id: string): string;
      subscribe(fn: (id: string) => void): () => void;
    };
  }
}

// Bridge to the existing preference owners during migration. No duplicate storage schema.
export const usePreferencesStore = defineStore('preferences', () => {
  const color = shallowRef<ColorState | null>(null);
  const motion = shallowRef<MotionState | null>(null);
  const entry = shallowRef<EntryState | null>(null);
  const audio = shallowRef<AudioState | null>(null);
  const barrage = shallowRef<FrameState | null>(null),
    media = shallowRef('default');
  const readStorage = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const writeStorage = (key: string, val: string) => {
    try {
      localStorage.setItem(key, val);
    } catch {
      /* ignore storage errors */
    }
  };
  const sceneFov = ref(clampSceneFov(readStorage('ah-scene-fov') ?? 1));
  const hudScale = ref(clampHudScale(readStorage('ah-hud-scale') ?? 1));
  const initialLobbyMode = (): 'continent' | 'classic' => {
    if (
      typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('classic') === '1'
    )
      return 'classic';
    return readStorage('ah-lobby-mode') === 'classic' ? 'classic' : 'continent';
  };
  const lobbyMode = ref<'continent' | 'classic'>(initialLobbyMode());
  function setLobbyMode(mode: 'continent' | 'classic') {
    lobbyMode.value = mode;
    writeStorage('ah-lobby-mode', mode);
  }
  const applyHudScaleVar = (v: number) => {
    if (typeof document !== 'undefined')
      document.documentElement.style.setProperty('--hud-scale', String(v));
  };
  applyHudScaleVar(hudScale.value);
  function setSceneFov(value: number) {
    const next = clampSceneFov(value);
    sceneFov.value = next;
    writeStorage('ah-scene-fov', String(next));
  }
  function setHudScale(value: number) {
    const next = clampHudScale(value);
    hudScale.value = next;
    writeStorage('ah-hud-scale', String(next));
    applyHudScaleVar(next);
  }
  const frames = BarrageFrames?.options || [];
  const unsubscribers: (() => void)[] = [];
  if (EntryPreferences)
    unsubscribers.push(
      EntryPreferences.subscribe((value) => {
        entry.value = value;
      }),
    );
  if (ColorScheme)
    unsubscribers.push(
      ColorScheme.subscribe((value) => {
        color.value = value;
      }),
    );
  if (MotionPolicy)
    unsubscribers.push(
      MotionPolicy.subscribe((value) => {
        motion.value = value;
      }),
    );
  if (AudioSettings)
    unsubscribers.push(
      AudioSettings.subscribe((value) => {
        audio.value = value;
      }),
    );
  if (BarrageFrames)
    unsubscribers.push(
      BarrageFrames.subscribe((value) => {
        barrage.value = value;
      }),
    );
  if (MediaAppearance)
    unsubscribers.push(
      MediaAppearance.subscribe((value) => {
        media.value = value;
      }),
    );
  onScopeDispose(() => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  });
  function setFrame(kind: 'barrage' | 'media', id: string) {
    if (kind === 'barrage') BarrageFrames?.set({ selected: id });
    else MediaAppearance?.set(id);
  }
  return {
    canUse: (id: string, kind: 'barrage' | 'media' = 'barrage') => {
      // Reward notifications share the barrage subscription, even for player-only views.
      void barrage.value;
      return BarrageFrames?.canUse?.(id, kind) !== false;
    },
    color,
    motion,
    entry,
    audio,
    barrage,
    media,
    frames,
    sceneFov,
    hudScale,
    setSceneFov,
    setHudScale,
    lobbyMode,
    setLobbyMode,
    setFrame,
    setMotion: (enabled: boolean) => MotionPolicy?.set({ enabled }),
    setEntryIntro: (enabled: boolean) => EntryPreferences?.set(enabled),
    setTheme: (theme: Theme) => ColorScheme?.set(theme),
  };
});
