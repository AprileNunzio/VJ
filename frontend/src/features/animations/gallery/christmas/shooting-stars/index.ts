import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export const shootingStars: AnimationDefinition = {
  id: "shooting-stars",
  name: "Stelle cadenti",
  category: "christmas",
  description: "Stelle cadenti dorate con scia su un cielo di Natale.",
  accent: "#ffe38a",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let next = 0.4;
    let meteors: Meteor[] = [];
    const head = glowSprite("#fff3c4");
    const twinkle = glowSprite("#9fc7ff", 32);
    const background = Array.from({ length: 120 }, () => ({ x: random(), y: random(), phase: random() * 6 }));
    return {
      update(dt) {
        clock += dt;
        next -= dt;
        if (next <= 0) {
          next = range(random, 0.3, 1.0);
          const speed = range(random, 500, 900);
          const angle = range(random, 0.35, 0.7);
          meteors.push({
            x: random() * w * 1.2,
            y: -20,
            vx: -Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
          });
          audio.tone(range(random, 1400, 2400), 0.5, { gain: 0.06 });
        }
        meteors = meteors
          .map((m) => ({ ...m, x: m.x + m.vx * dt, y: m.y + m.vy * dt, life: m.life - dt * 0.45 }))
          .filter((m) => m.life > 0 && m.y < h + 40);
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#030614");
        sky.addColorStop(1, "#14122e");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const s of background) drawGlow(g, twinkle, s.x * w, s.y * h, 5, 0.4 + 0.6 * Math.abs(Math.sin(clock * 1.5 + s.phase)));
        for (const m of meteors) {
          for (let i = 0; i < 18; i++) {
            const t = i / 18;
            drawGlow(g, head, m.x - m.vx * 0.03 * t, m.y - m.vy * 0.03 * t, 14 * (1 - t) + 3, (1 - t) * m.life);
          }
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        meteors = [];
      },
    };
  },
};
