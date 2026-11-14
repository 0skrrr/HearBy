const MAX_GRAINS = 260;
const SPRITE_SIZE_PX = 16;
const SMALLEST_GRAIN_PX = 3;
const LARGEST_GRAIN_PX = 6;
const LOWEST_OPACITY = 0.25;
const HIGHEST_OPACITY = 0.6;
const DRIFT_SHARE = 0.5;
const TWINKLE_SPEED = 2.2;

function createSprite() {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_SIZE_PX;
  sprite.height = SPRITE_SIZE_PX;
  const context = sprite.getContext("2d");
  const middle = SPRITE_SIZE_PX / 2;
  const gradient = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.35, "rgba(255, 255, 255, 0.55)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, SPRITE_SIZE_PX, SPRITE_SIZE_PX);
  return sprite;
}

export function createGrainLayer() {
  const grains = [];
  const sprite = createSprite();
  let clock = 0;

  return (context, frame, size) => {
    const amount = frame.mappings.texture && frame.isRunning ? Math.min(1, frame.roomNoise) : 0;
    const count = Math.floor(amount * MAX_GRAINS);
    while (grains.length < count) {
      grains.push({
        x: Math.random() * size.width,
        y: Math.random() * size.height,
        speed: 0.3 + Math.random(),
        size: SMALLEST_GRAIN_PX + Math.random() * (LARGEST_GRAIN_PX - SMALLEST_GRAIN_PX),
        phase: Math.random() * Math.PI * 2,
      });
    }
    grains.length = Math.min(grains.length, count);
    if (!count) return;
    clock += frame.deltaSeconds;
    const opacity = LOWEST_OPACITY + (HIGHEST_OPACITY - LOWEST_OPACITY) * amount;
    const twinkleSpeed = frame.reduceMotion ? 0 : TWINKLE_SPEED;
    context.save();
    context.globalCompositeOperation = "lighter";
    for (const grain of grains) {
      grain.x -= frame.visual.scrollSpeed * frame.deltaSeconds * grain.speed * DRIFT_SHARE;
      if (grain.x < -grain.size) {
        grain.x = size.width + grain.size;
        grain.y = Math.random() * size.height;
      }
      const twinkle = 0.65 + 0.35 * Math.sin(clock * twinkleSpeed + grain.phase);
      context.globalAlpha = opacity * twinkle;
      context.drawImage(sprite, grain.x - grain.size / 2, grain.y - grain.size / 2, grain.size, grain.size);
    }
    context.restore();
  };
}
