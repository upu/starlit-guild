import type Phaser from "phaser";
import {
  ROAD_CARGO,
  ROAD_DESTINATION,
  ROAD_WORKSITES,
  ROAD_BERNE_WORKSITES,
  ROAD_LEDGER_DESK,
  ROAD_SIGNPOST,
} from "./road-art";

const frames: Partial<Record<string, [string, number, number, number, number][]>> = {
  [ROAD_SIGNPOST]: [["signpost", 470, 340, 370, 605]],
  [ROAD_DESTINATION]: [["marker", 209, 86, 874, 1144]],
  [ROAD_BERNE_WORKSITES]: [
    ["stonework", 53, 271, 788, 433],
    ["records", 933, 250, 797, 468],
  ],
  [ROAD_LEDGER_DESK]: [["ledger", 15, 240, 1230, 930]],
  [ROAD_WORKSITES]: [
    ["moss", 133, 215, 497, 339],
    ["waterway", 798, 147, 564, 433],
    ["parcels", 1504, 195, 538, 398],
  ],
  [ROAD_CARGO]: [["cart", 48, 344, 1164, 582]],
};

// A work atlas may arrive long after the painter is constructed.
export function registerRoadWorkArt(scene: Phaser.Scene, asset: string) {
  const entries = frames[asset];
  if (!entries) return;
  const texture = scene.textures.get(asset);
  if (texture.has(entries[0][0])) return;
  for (const [name, x, y, w, h] of entries) texture.add(name, 0, x, y, w, h);
}
