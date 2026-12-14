export declare const STANDARD_WORLD: { readonly width: 1280; readonly height: 960 };
export declare const EXPANDED_WORLD: { readonly width: 2560; readonly height: 1920 };
export declare const EXPANDED_VIEW: { readonly width: 1280; readonly height: 720 };
export declare const CONTINENT_WORLD: { readonly width: 9600; readonly height: 6600 };
export declare const CONTINENT_VIEW: { readonly width: 1440; readonly height: 840 };
export declare const PORTRAIT_VIEW: { readonly width: 760; readonly height: 570 };
export declare const SCENE_FOV_MIN: number;
export declare const SCENE_FOV_MAX: number;
export declare const HUD_SCALE_MIN: number;
export declare const HUD_SCALE_MAX: number;

export interface SceneCameraInput {
  viewportW: number;
  viewportH: number;
  expanded: boolean;
  continent?: boolean;
  worldW?: number;
  worldH?: number;
  clampBounds?: boolean;
  focusX: number;
  focusY: number;
  fov?: number;
  dpr?: number;
}

export interface SceneCameraState {
  viewportW: number;
  viewportH: number;
  worldW: number;
  worldH: number;
  scale: number;
  dpr: number;
  visWorldW: number;
  visWorldH: number;
  camX: number;
  camY: number;
  panning: boolean;
  x: number;
  y: number;
}

export declare function clampSceneFov(value: unknown): number;
export declare function clampHudScale(value: unknown): number;
export declare function computeSceneCamera(input: SceneCameraInput): SceneCameraState;
export declare function clientToWorldPercent(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } | null;
export declare function worldTransformCss(camera: SceneCameraState): string;
