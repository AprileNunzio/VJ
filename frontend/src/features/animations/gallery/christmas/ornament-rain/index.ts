import { drawGlow, glowSprite, hsl } from "../../../engine/glow.ts";
import { pick, range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Ornament {
  x: number;
  y: number;
  vy: number;
  radius: number;
  hue: number;
  bounces: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

const HUES = [0, 48, 200, 320, 140] as const;
const NOTES = [659.25, 783.99, 880, 987.77, 1174.66] as const;

export const ornamentRain: AnimationDefinition = {
  id: "ornament-rain",
  name: "Pioggia di palline",
  category: "christmas",
  description: "Palline luminose che rimbalzano e si dissolvono in scintille.",
  accent: "#ff6b81",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let spawnTimer = 0;
    let ornaments: Ornament[] = [];
    let sparks: Spark[] = [];
    const sprites = new Map<number, HTMLCanvasElement>(HUES.map((hue) => [hue, glowSprite(hsl(hue, 100, 60))]));
    return {
      update(dt) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = range(random, 0.15, 0.5);
          ornaments.push({
            x: random() * w,
            y: -30,
            vy: range(random, 40, 120),
            radius: range(random, 14, 30),
            hue: pick(random, HUES),
            bounces: 0,
          });
        }
        const floor = h * 0.92;
        const survivors: Ornament[] = [];
        for (const o of ornaments) {
          const vy = o.vy + 900 * dt;
          const y = o.y + vy * dt;
          if (y + o.radius >= floor) {
            audio.bell(pick(random, NOTES));
            for (let i = 0; i < 14; i++) {
              sparks.push({
                x: o.x,
                y: floor,
                vx: range(random, -180, 180),
                vy: range(random, -320, -60),
                life: 1,
                hue: o.hue,
              });
            }
            if (o.bounces < 2) survivors.push({ ...o, y: floor - o.radius, vy: -vy * 0.55, bounces: o.bounces + 1 });
          } else {
            survivors.push({ ...o, y, vy });
          }
        }
        ornaments = survivors;
        sparks = sparks
          .map((s) => ({ ...s, x: s.x + s.vx * dt, y: s.y + s.vy * dt, vy: s.vy + 600 * dt, life: s.life - dt * 1.2 }))
          .filter((s) => s.life > 0);
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#08060f";
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const o of ornaments) drawGlow(g, sprites.get(o.hue) ?? glowSprite("#fff"), o.x, o.y, o.radius * 1.8, 0.95);
        for (const s of sparks) drawGlow(g, sprites.get(s.hue) ?? glowSprite("#fff"), s.x, s.y, 7, s.life);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        ornaments = [];
        sparks = [];
      },
    };
  },
};
