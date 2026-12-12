export function entranceOutfits(anchor: HTMLElement | null | undefined): HTMLElement[];

export function alignedEntranceOrigin(
  element: Element | null | undefined,
  target: Element | null | undefined,
  x?: number,
  y?: number,
): string;

export function playEntranceBody(
  anchor: HTMLElement,
  img: HTMLImageElement | null,
  id: string,
  duration: number,
): () => void;

export function playEntranceBackdrop(node: HTMLElement, duration: number): () => void;
