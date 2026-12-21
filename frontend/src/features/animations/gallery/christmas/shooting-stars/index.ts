import { drawAnamorphicFlare, drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  hue: string;
}

interface Ember {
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
  description: "Meteore luminose con scie di plasma e nebulosa profonda.",
  accent: "#ffe38a",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let next = 0.35;
    let meteors: Meteor[] = [];
    let embers: Ember[] = [];
    const head = glowSprite("#fff2c2", 128);
    const cool = glowSprite("#a5d8ff", 64);
    const warm = glowSprite("#ffd8a8", 64);
    const nebulaA = glowSprite("#2f3e8c", 128);
    const nebulaB = glowSprite("#6b2f6e", 128);
    const stars = Array.from({ length: 220 }, () => ({
      x: random(),
      y: random(),
      size: 1.5 + Math.pow(random(), 3) * 5.5,
      phase: random() * Math.PI * 2,
      rate: 0.8 + random() * 2.2,
      warm: random() < 0.35,
      hero: random() < 0.06,
    }));

    return {
      update(dt) {
        clock += dt;
        next -= dt;
        if (next <= 0) {
          next = range(random, 0.35, 1.15);
          const speed = range(random, 620, 1080);
          const angle = range(random, 0.34, 0.66);
          meteors.push({
            x: random() * w * 1.25,
            y: -30,
            vx: -Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            size: range(random, 0.8, 1.45),
            hue: random() < 0.7 ? "#ffe296" : "#a8f0ff",
          });
          audio.tone(range(random, 1400, 2400), 0.45, { gain: 0.05 });
        }
        for (const m of meteors) {
          if (random() < 0.75) {
            embers.push({
              x: m.x,
              y: m.y,
              vx: -m.vx * 0.08 + range(random, -35, 35),
              vy: -m.vy * 0.08 + range(random, -35, 35),
              life: range(random, 0.45, 0.9),
            });
          }
        }
        meteors = meteors
          .map((m) => ({ ...m, x: m.x + m.vx * dt, y: m.y + m.vy * dt, life: m.life - dt * 0.52 }))
          .filter((m) => m.life > 0 && m.y < h + 80);
        embers = embers
          .map((e) => ({ ...e, x: e.x + e.vx * dt, y: e.y + e.vy * dt, life: e.life - dt * 1.4 }))
          .filter((e) => e.life > 0);
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#020510");
        sky.addColorStop(0.58, "#090f28");
        sky.addColorStop(1, "#181433");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        drawGlow(g, nebulaA, w * 0.32, h * 0.38, Math.max(w, h) * 0.45, 0.14);
        drawGlow(g, nebulaB, w * 0.68, h * 0.55, Math.max(w, h) * 0.42, 0.11);

        for (const s of stars) {
          const sx = s.x * w;
          const sy = s.y * h;
          const tw = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(clock * s.rate + s.phase), 2);
          drawGlow(g, s.warm ? warm : cool, sx, sy, s.size, tw * 0.9);
          if (s.hero && tw > 0.68) {
            drawStarburst(g, sx, sy, s.size * 2.2, s.warm ? "#ffe4b5" : "#d0ebff", tw * 0.7, 4);
          }
        }

        for (const e of embers) {
          drawGlow(g, head, e.x, e.y, 4.5 * e.life + 1, e.life * 0.75);
        }

        for (const m of meteors) {
          const tailLen = 0.17 * m.size;
          const tx = m.x - m.vx * tailLen;
          const ty = m.y - m.vy * tailLen;
          const tail = g.createLinearGradient(m.x, m.y, tx, ty);
          tail.addColorStop(0, "#ffffff");
          tail.addColorStop(0.18, m.hue);
          tail.addColorStop(0.65, "rgba(120,185,255,0.22)");
          tail.addColorStop(1, "rgba(0,0,0,0)");
          g.globalAlpha = m.life;
          g.strokeStyle = tail;
          g.lineWidth = 4.2 * m.size;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(m.x, m.y);
          g.lineTo(tx, ty);
          g.stroke();
          g.lineWidth = 1.8 * m.size;
          g.strokeStyle = "#ffffff";
          g.beginPath();
          g.moveTo(m.x, m.y);
          g.lineTo(m.x - m.vx * tailLen * 0.32, m.y - m.vy * tailLen * 0.32);
          g.stroke();
          drawAnamorphicFlare(g, m.x, m.y, 18 * m.size, m.hue, m.life * 0.85);
          drawStarburst(g, m.x, m.y, 14 * m.size, "#ffffff", m.life * 0.8, 4);
        }

        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.026);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        meteors = [];
        embers = [];
      },
    };
  },
};
