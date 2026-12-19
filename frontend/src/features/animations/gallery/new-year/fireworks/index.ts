import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Rocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  hue: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

export const fireworks: AnimationDefinition = {
  id: "fireworks",
  name: "Fuochi d'artificio",
  category: "newYear",
  description: "Razzi che esplodono in sfere di particelle con scie e fruscio sonoro.",
  accent: "#ff9f1c",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let timer = 0.2;
    let rockets: Rocket[] = [];
    let particles: Particle[] = [];
    const sprites = new Map<number, HTMLCanvasElement>();
    const sprite = (hue: number): HTMLCanvasElement => {
      const key = Math.round(hue / 20) * 20;
      const cached = sprites.get(key);
      if (cached) return cached;
      const created = glowSprite(hsl(key, 100, 60), 48);
      sprites.set(key, created);
      return created;
    };
    const burst = (x: number, y: number, hue: number): void => {
      const count = 110;
      const power = range(random, 140, 260);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const speed = power * (0.55 + random() * 0.45);
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, hue: hue + range(random, -20, 20) });
      }
      audio.noise(0.7, { gain: 0.35, cutoff: 900 });
    };
    return {
      update(dt) {
        timer -= dt;
        if (timer <= 0) {
          timer = range(random, 0.5, 1.4);
          rockets.push({ x: range(random, w * 0.15, w * 0.85), y: h, vy: -range(random, 500, 700), targetY: range(random, h * 0.15, h * 0.5), hue: random() * 360 });
          audio.tone(range(random, 500, 700), 0.45, { type: "sawtooth", gain: 0.05 });
        }
        const flying: Rocket[] = [];
        for (const rocket of rockets) {
          const y = rocket.y + rocket.vy * dt;
          if (y <= rocket.targetY) burst(rocket.x, y, rocket.hue);
          else flying.push({ ...rocket, y });
        }
        rockets = flying;
        particles = particles
          .map((p) => ({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vx: p.vx * 0.985, vy: p.vy * 0.985 + 90 * dt, life: p.life - dt * 0.6 }))
          .filter((p) => p.life > 0);
      },
      render(g) {
        fadeFrame(g, w, h, 0.22);
        g.globalCompositeOperation = "lighter";
        for (const r of rockets) drawGlow(g, sprite(r.hue), r.x, r.y, 10, 1);
        for (const p of particles) drawGlow(g, sprite(p.hue), p.x, p.y, 8 * p.life + 2, p.life);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        rockets = [];
        particles = [];
      },
    };
  },
};
