import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const BANDS = [
  { hue: 140, offset: 0.3, speed: 0.22 },
  { hue: 175, offset: 0.38, speed: 0.17 },
  { hue: 280, offset: 0.3, speed: 0.12 },
] as const;

export const northernAurora: AnimationDefinition = {
  id: "northern-aurora",
  name: "Aurora boreale",
  category: "christmas",
  description: "Cortine di luce verdi e viola su un cielo stellato invernale.",
  accent: "#5dffb0",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const star = glowSprite("#ffffff", 32);
    const stars = Array.from({ length: 160 }, () => ({ x: random(), y: random() * 0.8, phase: random() * 6 }));
    return {
      update(dt) {
        clock += dt;
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#020712");
        sky.addColorStop(1, "#0b2030");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const s of stars) drawGlow(g, star, s.x * w, s.y * h, 5, 0.3 + 0.5 * Math.abs(Math.sin(clock + s.phase)));
        const columns = Math.ceil(w / 6);
        for (const band of BANDS) {
          for (let i = 0; i < columns; i++) {
            const x = i * 6;
            const t = x / w;
            const wave =
              Math.sin(t * 6 + clock * band.speed * 4) * 0.5 + Math.sin(t * 13 - clock * band.speed * 6) * 0.25;
            const top = h * (band.offset + wave * 0.12);
            const length = h * (0.25 + 0.15 * Math.sin(t * 9 + clock * band.speed * 5));
            const gradient = g.createLinearGradient(0, top, 0, top + length);
            gradient.addColorStop(0, `hsla(${band.hue},100%,65%,0)`);
            gradient.addColorStop(0.2, `hsla(${band.hue},100%,60%,0.35)`);
            gradient.addColorStop(1, `hsla(${band.hue},100%,50%,0)`);
            g.fillStyle = gradient;
            g.fillRect(x, top, 6, length);
          }
        }
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {},
    };
  },
};
