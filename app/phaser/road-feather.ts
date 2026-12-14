import type Phaser from "phaser";

// Feather the painted edges once, leaving the moving ground and the surround independent.
export function setRoadTexture(
  scene: Phaser.Scene,
  backdrop: Phaser.GameObjects.Image,
  repeat: Phaser.GameObjects.Image,
  background: string,
  paintedHeight: number,
) {
  const { width, height } = scene.scale;
  const texture =
    height > width && paintedHeight < height ? featherRoad(scene, background) : background;
  const previous = backdrop.texture.key;
  backdrop.setTexture(texture);
  repeat.setTexture(texture);
  if (previous !== texture && previous.startsWith("feather:")) scene.textures.remove(previous);
}

function featherRoad(scene: Phaser.Scene, background: string) {
  const key = "feather:" + background;
  if (scene.textures.exists(key)) return key;
  const source = scene.textures.get(background).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return background;
  const mask = ctx.createLinearGradient(0, 0, 0, canvas.height);
  mask.addColorStop(0, "transparent");
  mask.addColorStop(0.21, "black");
  mask.addColorStop(0.85, "black");
  mask.addColorStop(1, "transparent");
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return scene.textures.addCanvas(key, canvas) ? key : background;
}

export function paintSurround(
  image: Phaser.GameObjects.Image,
  { width, height }: { width: number; height: number },
  source: { width: number; height: number },
  distance: number,
) {
  const scale = Math.max(width / source.width, height / source.height);
  const spare = (source.width * scale - width) / 2;
  const drift = height > width ? Math.min(16, spare) * Math.sin(distance / 480) : 0;
  image
    .setDisplaySize(source.width * scale, source.height * scale)
    .setPosition(width / 2 - drift, height / 2);
}
