import { roadHeroSize, roadX } from "./road-layout.ts";
import { isScrollingStorybookRoad } from "./road-scrolling-background.ts";
import type { RoadBattle } from "./road-view.ts";

export type RoadCamera = { zoom: number; x: number; y: number };
export const wideRoad: RoadCamera = { zoom: 1, x: 0, y: 0 };

export function roadCamera(
  { width, height }: { width: number; height: number },
  battle: RoadBattle,
  background: string,
): RoadCamera {
  if (
    height <= width ||
    !isScrollingStorybookRoad(background) ||
    battle.heroes.length > 2 ||
    battle.scene ||
    battle.enemies.some((e) => e.hp > 0 || e.pose)
  )
    return wideRoad;
  // Keep the trailing walker and the lead's outstretched hands inside the frame.
  let zoom = Math.min(1.4, height / width);
  const pivot = width * 0.32;
  const margin = roadHeroSize(width, height) * 0.65;
  for (const hero of battle.heroes) {
    const x = roadX(hero.x, battle.distance, width, battle.stage);
    if (x - margin < pivot) zoom = Math.min(zoom, pivot / (pivot - x + margin));
    if (x + margin > pivot) zoom = Math.min(zoom, (width - pivot) / (x + margin - pivot));
  }
  if (zoom <= 1) return wideRoad;
  return { zoom, x: pivot * (1 - zoom), y: height * 0.62 * (1 - zoom) };
}

export function roadPoint(camera: RoadCamera, point: { x: number; y: number }) {
  return { x: (point.x - camera.x) / camera.zoom, y: (point.y - camera.y) / camera.zoom };
}
