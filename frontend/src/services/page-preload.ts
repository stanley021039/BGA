import type { GameType } from '../contracts/room';
import { requestJson } from './http';
import { record, strings } from './validation';
import { preloadAllowed, warm } from './preload';

// Preload the fingerprinted code and styles for known page destinations.
const pages = new Map<string, Promise<void>>();
type WarmablePage = GameType | 'market' | 'gacha' | 'settings' | 'achievements' | 'collection';
export function warmGamePage(type: WarmablePage): void {
  if (type === 'market' || pages.has(type) || !preloadAllowed()) return;
  pages.set(
    type,
    requestJson('/api/frontend/page-assets?type=' + encodeURIComponent(type))
      .then((value) => warm(strings(record(value).assets), { idle: false }))
      .catch(() => {
        pages.delete(type);
      }),
  );
}
