import { colorWithAlpha } from "../math.js";

export function createDirectionDial(canvas) {
  const context = canvas.getContext("2d");
  const dial = { shownAzimuth: 0 };

  dial.draw = (spatial, color, pixelRatio) => {
    const bounds = canvas.getBoundingClientRect();
    if (canvas.width !== bounds.width * pixelRatio) {
      canvas.width = bounds.width * pixelRatio;
      canvas.height = bounds.height * pixelRatio;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const { width, height } = bounds;
    context.clearRect(0, 0, width, height);

    const centerX = width / 2;
    const centerY = height - 14;
    const radius = Math.min(width / 2 - 16, height - 26);
    context.strokeStyle = "rgba(247,247,247,.25)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(centerX, centerY, radius, Math.PI, 0);
    context.stroke();
    context.fillStyle = "rgba(255,98,0,.8)";
    context.font = "10.5px Outfit, system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText("L", centerX - radius - 8, centerY + 3);
    context.fillText("R", centerX + radius + 8, centerY + 3);
    context.fillText("front", centerX, centerY - radius - 5);
    context.fillStyle = "#f7f7f7";
    context.beginPath();
    context.arc(centerX, centerY, 4, 0, Math.PI * 2);
    context.fill();

    if (spatial.azimuthDeg != null) {
      dial.shownAzimuth += (spatial.azimuthDeg - dial.shownAzimuth) * 0.15;
      const angle = ((dial.shownAzimuth - 90) * Math.PI) / 180;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      context.strokeStyle = colorWithAlpha(color, 0.6);
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(centerX, centerY);
      context.lineTo(x, y);
      context.stroke();
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, 6 + spatial.confidence * 5, 0, Math.PI * 2);
      context.fill();
    }
    context.textAlign = "start";
  };

  return dial;
}
