import { TAU, clamp, lerp, easeRate, hsla, hueOfColor, createSeededRandom } from "../math.js";

const PITCH_SCALE_LOW_HZ = 70;
const PITCH_SCALE_HIGH_HZ = 1100;

const pitchToScene = (hz) => (hz ? clamp(Math.log2(hz / PITCH_SCALE_LOW_HZ) / Math.log2(PITCH_SCALE_HIGH_HZ / PITCH_SCALE_LOW_HZ)) : null);
const saturationFor = (sound) => (sound.kind === "noise" ? 12 : 92);

function azimuthToX(azimuthDeg, width) {
  if (Math.abs(azimuthDeg) > 90) return azimuthDeg > 0 ? width * 0.985 : width * 0.015;
  return width * 0.5 + (azimuthDeg / 90) * width * 0.46;
}

function softDot(context, x, y, radius, color) {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, Math.max(0.3, radius), 0, TAU);
  context.fill();
}

function radialGlow(context, x, y, radius, innerColor, outerColor) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, outerColor);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function drawPersonSilhouette(context, width, height) {
  context.fillStyle = "#171c21";
  context.beginPath();
  context.ellipse(width * 0.5, height * 1.03, width * 0.15, height * 0.38, 0, Math.PI, TAU);
  context.fill();
  context.beginPath();
  context.ellipse(width * 0.5, height * 0.43, height * 0.085, height * 0.105, 0, 0, TAU);
  context.fill();
}

const peripheralHalo = {
  id: "halo",
  title: "Peripheral Halo",
  description: "Nothing in the middle. Only the edges of your view glow, where the eye notices light and motion best.",
  bestFor: "smart glasses, an all-day quiet mode",
  mappings: [
    ["Pitch", "the glow climbs up or down the edge"],
    ["Dynamics", "glow brightness and size"],
    ["Timbre", "glow colour"],
    ["Harmony", "steady glow vs flickering grain"],
    ["Articulation", "quick flash vs slow swell"],
    ["Rhythm", "the frame breathes with the beat"],
    ["Texture", "grain inside the glow"],
    ["Form", "the glow fades out in pauses"],
  ],
  createState: () => ({ levels: {}, flashes: {} }),
  draw(context, width, height, scene, state, reduceMotion) {
    const deltaSeconds = scene.deltaSeconds;
    context.globalCompositeOperation = "lighter";
    for (const sound of scene.sounds) {
      const target = sound.active ? sound.loudness : 0;
      const level = state.levels[sound.id] || 0;
      state.levels[sound.id] = level + (target - level) * easeRate(sound.active ? lerp(3, 18, sound.sharpness) : 3, deltaSeconds);
      if (sound.onset) state.flashes[sound.id] = Math.max(state.flashes[sound.id] || 0, reduceMotion ? 0.25 : sound.sharpness);
      state.flashes[sound.id] = (state.flashes[sound.id] || 0) * Math.exp(-deltaSeconds * lerp(2.5, 10, sound.sharpness));
      const intensity = clamp(state.levels[sound.id] + 0.45 * state.flashes[sound.id], 0, 1.2);
      if (intensity < 0.01) continue;

      const isInFront = Math.abs(sound.azimuthDeg) < 20;
      const edgeX = isInFront ? azimuthToX(sound.azimuthDeg, width) : sound.azimuthDeg < 0 ? 0 : width;
      const edgeY = isInFront ? height : height * (0.88 - (sound.pitchHeight ?? 0.4) * 0.76);
      const radius = height * (0.2 + intensity * 0.5) * (Math.abs(sound.azimuthDeg) > 90 ? 1.25 : 1);
      const saturation = saturationFor(sound);
      const gradient = context.createRadialGradient(edgeX, edgeY, 0, edgeX, edgeY, radius);
      gradient.addColorStop(0, hsla(sound.hue, saturation, 62, 0.85 * intensity));
      gradient.addColorStop(0.45, hsla(sound.hue, saturation, 55, 0.28 * intensity));
      gradient.addColorStop(1, hsla(sound.hue, saturation, 50, 0));
      context.fillStyle = gradient;
      context.fillRect(edgeX - radius, edgeY - radius, radius * 2, radius * 2);

      const grainCount = Math.round(((1 - sound.purity) * 0.8 + scene.flatness * 0.5) * 46 * intensity);
      for (let grain = 0; grain < grainCount; grain++) {
        const angle = Math.random() * TAU;
        const distance = Math.random() * radius * 0.55;
        const grainX = clamp(edgeX + Math.cos(angle) * distance, 0, width);
        const grainY = clamp(edgeY + Math.sin(angle) * distance, 0, height);
        softDot(context, grainX, grainY, 0.9, `rgba(255,255,255,${(0.45 * intensity).toFixed(3)})`);
      }
    }
    if (scene.bpm) {
      const pulse = Math.pow(1 - scene.beatPhase, 3);
      const hue = scene.primary ? scene.primary.hue : 200;
      context.strokeStyle = hsla(hue, 80, 66, 0.05 + 0.3 * pulse * (reduceMotion ? 0.4 : 1));
      context.lineWidth = 2 + 6 * pulse;
      context.strokeRect(3, 3, width - 6, height - 6);
    }
    context.globalCompositeOperation = "source-over";
  },
};

const ripplePond = {
  id: "ripples",
  title: "Ripple Pond",
  description: "Sound spreads like rings on water from whoever makes it. Each ring is one event you can count.",
  bestFor: "rhythm, music, learning to see beats",
  mappings: [
    ["Pitch", "rings drift upward or downward"],
    ["Dynamics", "ring thickness and speed"],
    ["Timbre", "ring colour"],
    ["Harmony", "clean circles vs wobbly rings"],
    ["Articulation", "spiky ring for sharp attacks"],
    ["Rhythm", "one ring per onset, spacing shows tempo"],
    ["Texture", "small grey rings in busy rooms"],
    ["Form", "the water goes still in pauses"],
  ],
  createState: () => ({ rings: [] }),
  draw(context, width, height, scene, state) {
    const deltaSeconds = scene.deltaSeconds;
    const scale = width / 600;
    for (const sound of scene.sounds) {
      const sourceX = azimuthToX(sound.azimuthDeg, width);
      const saturation = saturationFor(sound);
      if (sound.active && sound.loudness > 0.04) {
        radialGlow(context, sourceX, height * 0.47, height * 0.06, hsla(sound.hue, saturation, 62, 0.35 * sound.loudness), hsla(sound.hue, saturation, 62, 0));
      }
      if (sound.onset && sound.loudness > 0.05) {
        state.rings.push({
          x: sourceX,
          y: height * 0.47,
          radius: 3 * scale,
          speed: (55 + sound.loudness * 150) * scale,
          lineWidth: (0.8 + sound.loudness * 5) * scale,
          hue: sound.hue,
          saturation,
          sharpness: sound.sharpness,
          roughness: 1 - sound.purity,
          drift: (-((sound.pitchHeight ?? 0.4) - 0.4) * 60 - sound.slope * 3) * scale,
          alpha: 0.35 + 0.65 * sound.loudness,
          seed: Math.random() * TAU,
        });
      }
    }
    if (Math.random() < scene.flatness * scene.loudness * deltaSeconds * 14 && state.rings.length < 120) {
      const onLeft = Math.random() < 0.5;
      state.rings.push({
        x: (onLeft ? 0.04 + Math.random() * 0.2 : 0.76 + Math.random() * 0.2) * width,
        y: (0.1 + Math.random() * 0.8) * height,
        radius: 2 * scale, speed: 22 * scale, lineWidth: 0.8 * scale, hue: 210, saturation: 8,
        sharpness: 0, roughness: 0.6, drift: 0, alpha: 0.4, seed: Math.random() * TAU,
      });
    }

    const survivors = [];
    context.globalCompositeOperation = "lighter";
    for (const ring of state.rings) {
      ring.radius += ring.speed * deltaSeconds;
      ring.y += ring.drift * deltaSeconds;
      ring.alpha -= deltaSeconds * 0.42;
      if (ring.alpha <= 0 || ring.radius > width) continue;
      survivors.push(ring);
      context.beginPath();
      const steps = 90;
      for (let step = 0; step <= steps; step++) {
        const angle = (step / steps) * TAU;
        const spike = ring.sharpness > 0.6 ? Math.pow(Math.abs(Math.sin(angle * 14)), 6) * 0.09 * ring.sharpness : 0;
        const wobble = ring.roughness * 0.07 * Math.sin(angle * 3 + ring.seed + scene.time * 3);
        const radius = ring.radius * (1 + spike + wobble);
        const x = ring.x + Math.cos(angle) * radius;
        const y = ring.y + Math.sin(angle) * radius;
        if (step === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.strokeStyle = hsla(ring.hue, ring.saturation, 64, ring.alpha);
      context.lineWidth = ring.lineWidth * (0.4 + 0.6 * ring.alpha);
      context.stroke();
    }
    state.rings = survivors;
    context.globalCompositeOperation = "source-over";
  },
};

const soundCompass = {
  id: "compass",
  title: "Sound Compass",
  description: "A thin horizon at the bottom of your view shows every sound around you, including the ones behind.",
  bestFor: "safety, sirens, someone calling you (needs 3+ mics)",
  mappings: [
    ["Pitch", "blips rise above the horizon"],
    ["Dynamics", "blip size"],
    ["Timbre", "blip colour for each kind of sound"],
    ["Harmony", "solid blip for tones, hollow for noise"],
    ["Articulation", "blips pop vs fade in"],
    ["Rhythm", "a ring pulses out on each onset"],
    ["Texture", "small grey blips show how busy it is"],
    ["Form", "old positions fade, new ones slide in"],
  ],
  createState: () => ({ blips: {}, trails: {}, pulses: [] }),
  draw(context, width, height, scene, state, reduceMotion) {
    const deltaSeconds = scene.deltaSeconds;
    const scale = width / 600;
    const centerX = width / 2;
    const centerY = height * 1.02;
    const radiusX = width * 0.44;
    const radiusY = height * 0.36;
    const pointAt = (azimuthDeg) => {
      const angle = Math.PI + ((clamp(azimuthDeg, -90, 90) + 90) / 180) * Math.PI;
      return [centerX + radiusX * Math.cos(angle), centerY + radiusY * Math.sin(angle)];
    };

    context.strokeStyle = "rgba(255,255,255,0.32)";
    context.lineWidth = 1.4;
    context.beginPath();
    context.ellipse(centerX, centerY, radiusX, radiusY, 0, Math.PI, TAU);
    context.stroke();
    context.font = `500 ${(9 * scale + 2).toFixed(1)}px 'JetBrains Mono', ui-monospace, monospace`;
    context.textAlign = "center";
    for (const azimuth of [-90, -60, -30, 0, 30, 60, 90]) {
      const [x, y] = pointAt(azimuth);
      softDot(context, x, y, 1.8, "rgba(255,255,255,0.5)");
    }
    context.fillStyle = "rgba(255,255,255,0.35)";
    context.fillText("left", pointAt(-90)[0] + 14 * scale, pointAt(-90)[1] - 6);
    context.fillText("right", pointAt(90)[0] - 16 * scale, pointAt(90)[1] - 6);
    context.fillStyle = "rgba(255,255,255,0.7)";
    context.beginPath();
    context.moveTo(centerX, height * 0.93);
    context.lineTo(centerX - 6 * scale, height * 0.985);
    context.lineTo(centerX + 6 * scale, height * 0.985);
    context.closePath();
    context.fill();

    const busyBlips = Math.round(scene.flatness * scene.loudness * 16);
    const random = createSeededRandom(77);
    for (let blip = 0; blip < busyBlips; blip++) {
      const [x, y] = pointAt(-85 + random() * 170);
      context.strokeStyle = "rgba(170,180,190,0.4)";
      context.lineWidth = 1;
      context.beginPath();
      context.arc(x, y - random() * height * 0.05, 2.5 * scale, 0, TAU);
      context.stroke();
    }

    for (const sound of scene.sounds) {
      const blip = (state.blips[sound.id] = state.blips[sound.id] || { size: 0, pop: 0, alpha: 0, lastTrailTime: 0 });
      blip.size += ((sound.active ? sound.loudness : 0) - blip.size) * easeRate(6, deltaSeconds);
      blip.alpha += ((sound.active ? 1 : 0) - blip.alpha) * easeRate(lerp(2, 12, sound.sharpness), deltaSeconds);
      if (sound.onset && sound.loudness > 0.04) blip.pop = reduceMotion ? 0.3 : 1;
      blip.pop *= Math.exp(-deltaSeconds * lerp(4, 14, sound.sharpness));
      if (blip.alpha < 0.02) continue;

      const isBehind = Math.abs(sound.azimuthDeg) > 90;
      const [horizonX, horizonY] = pointAt(sound.azimuthDeg);
      const blipY = horizonY - (sound.pitchHeight ?? 0.3) * height * 0.16;
      const saturation = saturationFor(sound);
      const color = (alpha) => hsla(sound.hue, saturation, 64, alpha * blip.alpha);
      if (sound.onset && sound.loudness > 0.04) {
        state.pulses.push({ x: horizonX, y: blipY, radius: 4 * scale, alpha: 0.6, hue: sound.hue, saturation });
      }
      if (scene.time - blip.lastTrailTime > 0.1) {
        const trail = (state.trails[sound.id] = state.trails[sound.id] || []);
        trail.push({ x: horizonX, y: blipY, time: scene.time });
        while (trail.length && scene.time - trail[0].time > 1.5) trail.shift();
        blip.lastTrailTime = scene.time;
      }
      for (const trailPoint of state.trails[sound.id] || []) {
        const age = (scene.time - trailPoint.time) / 1.5;
        softDot(context, trailPoint.x, trailPoint.y, 1.6 * scale, color(0.35 * (1 - age)));
      }
      context.strokeStyle = color(0.35);
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(horizonX, horizonY);
      context.lineTo(horizonX, blipY);
      context.stroke();

      const radius = (3 + blip.size * 13) * scale * (1 + 0.6 * blip.pop);
      radialGlow(context, horizonX, blipY, radius * 2.6, color(0.3), color(0));
      if (sound.purity > 0.5) {
        softDot(context, horizonX, blipY, radius, color(1));
      } else {
        context.strokeStyle = color(1);
        context.lineWidth = 2;
        context.beginPath();
        context.arc(horizonX, blipY, radius, 0, TAU);
        context.stroke();
      }
      context.fillStyle = color(0.8);
      context.fillText(sound.label + (isBehind ? " · behind" : ""), clamp(horizonX, 50 * scale, width - 50 * scale), blipY - radius - 7 * scale);

      if (isBehind) {
        const edgeX = sound.azimuthDeg > 0 ? width - 14 * scale : 14 * scale;
        const direction = sound.azimuthDeg > 0 ? 1 : -1;
        context.strokeStyle = color(0.4 + 0.6 * blip.size);
        context.lineWidth = 3 * scale;
        context.beginPath();
        context.moveTo(edgeX - direction * 8 * scale, height * 0.44);
        context.lineTo(edgeX, height * 0.5);
        context.lineTo(edgeX - direction * 8 * scale, height * 0.56);
        context.stroke();
        const sideGlow = context.createLinearGradient(sound.azimuthDeg > 0 ? width : 0, 0, sound.azimuthDeg > 0 ? width * 0.85 : width * 0.15, 0);
        sideGlow.addColorStop(0, color(0.35 * blip.size));
        sideGlow.addColorStop(1, color(0));
        context.fillStyle = sideGlow;
        context.fillRect(0, 0, width, height);
      }
    }

    state.pulses = state.pulses.filter((pulse) => {
      pulse.radius += 40 * scale * deltaSeconds;
      pulse.alpha -= deltaSeconds * 1.4;
      if (pulse.alpha <= 0) return false;
      context.strokeStyle = hsla(pulse.hue, pulse.saturation, 66, pulse.alpha);
      context.lineWidth = 1.2;
      context.beginPath();
      context.arc(pulse.x, pulse.y, pulse.radius, 0, TAU);
      context.stroke();
      return true;
    });
    context.textAlign = "start";
  },
};

export const SCENE_VIEWS = [peripheralHalo, ripplePond, soundCompass];

export function findSceneView(id) {
  return SCENE_VIEWS.find((view) => view.id === id);
}

export function createSceneAdapter() {
  const adapter = { clockSeconds: 0, lastPitchHeight: 0.3, beatAnchor: 0, lastBeatIndex: -1 };

  adapter.toScene = ({ features, signal, visual, roomNoise, isRunning, deltaSeconds }) => {
    adapter.clockSeconds += deltaSeconds;
    const isSounding = isRunning && features.form.isActive && signal.isAboveNoiseFloor;
    const loudness = isRunning ? clamp((features.dynamics.db + 60) / 54) * (features.form.isActive ? 1 : 0.2) : 0;
    const attackMs = features.articulation.attackTimeMs;
    const sharpness = attackMs == null ? 0.4 : clamp(1 - (attackMs - 35) / 130);
    const purity = features.pitch.f0 ? clamp((features.harmony.hnr + 5) / 30) : isSounding ? 0.3 : 0.5;
    const pitchHeight = pitchToScene(features.pitch.f0);
    if (pitchHeight != null) adapter.lastPitchHeight = pitchHeight;
    const kind = features.source === "music" ? "music" : features.source === "noise" ? "noise" : "voice";
    const hue = hueOfColor(visual.color);

    const sound = {
      id: "speaker",
      label: kind,
      kind,
      azimuthDeg: features.spatial.azimuthDeg ?? 0,
      hue,
      active: isSounding,
      loudness,
      pitchHeight: pitchHeight ?? adapter.lastPitchHeight,
      slope: features.pitch.slope,
      onset: features.rhythm.onset && isSounding,
      sharpness,
      purity,
    };

    let beatPhase = 0;
    const bpm = features.rhythm.bpm;
    if (bpm) {
      const beats = (adapter.clockSeconds - adapter.beatAnchor) / (60 / bpm);
      beatPhase = beats - Math.floor(beats);
      adapter.lastBeatIndex = Math.floor(beats);
    }

    return {
      time: adapter.clockSeconds,
      deltaSeconds,
      sounds: [sound],
      primary: sound,
      loudness,
      flatness: clamp(roomNoise * 0.6 + (isSounding ? (1 - purity) * 0.32 : 0)),
      bpm,
      beatPhase,
    };
  };

  return adapter;
}
