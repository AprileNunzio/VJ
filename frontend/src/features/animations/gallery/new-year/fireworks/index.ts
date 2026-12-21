import { drawAnamorphicFlare, drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  hue: number;
  kind: "sphere" | "willow" | "ring";
}

interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  drag: number;
  gravity: number;
  hue: number;
  strobe: boolean;
}

interface BurstFlash {
  x: number;
  y: number;
  hue: number;
  life: number;
}

export const fireworks: AnimationDefinition = {
  id: "fireworks",
  name: "Fuochi d'artificio",
  category: "newYear",
  description: "Spettacolo pirotecnico cinematografico con scie, salici dorati e flare.",
  accent: "#ff9f1c",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let timer = 0.18;
    let rockets: Rocket[] = [];
    let particles: Particle[] = [];
    let flashes: BurstFlash[] = [];
    const sprites = new Map<number, HTMLCanvasElement>();
    const sprite = (hue: number): HTMLCanvasElement => {
      const key = Math.round(((hue % 360) + 360) % 360 / 20) * 20;
      const cached = sprites.get(key);
      if (cached) return cached;
      const created = glowSprite(hsl(key, 100, 62), 96);
      sprites.set(key, created);
      return created;
    };

    const burst = (rocket: Rocket): void => {
      flashes.push({ x: rocket.x, y: rocket.y, hue: rocket.hue, life: 1 });
      const power = range(random, 190, 340);
      if (rocket.kind === "willow") {
        const count = 130;
        for (let i = 0; i < count; i++) {
          const angle = random() * Math.PI * 2;
          const speed = power * (0.45 + random() * 0.55);
          particles.push({
            x: rocket.x,
            y: rocket.y,
            px: rocket.x,
            py: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            decay: range(random, 0.36, 0.52),
            drag: 0.968,
            gravity: 145,
            hue: 42 + range(random, -10, 10),
            strobe: random() < 0.25,
          });
        }
      } else if (rocket.kind === "ring") {
        const outer = 96;
        for (let i = 0; i < outer; i++) {
          const angle = (i / outer) * Math.PI * 2;
          particles.push({
            x: rocket.x,
            y: rocket.y,
            px: rocket.x,
            py: rocket.y,
            vx: Math.cos(angle) * power,
            vy: Math.sin(angle) * power,
            life: 1,
            decay: 0.55,
            drag: 0.978,
            gravity: 75,
            hue: rocket.hue,
            strobe: false,
          });
        }
        const inner = 54;
        for (let i = 0; i < inner; i++) {
          const angle = (i / inner) * Math.PI * 2;
          particles.push({
            x: rocket.x,
            y: rocket.y,
            px: rocket.x,
            py: rocket.y,
            vx: Math.cos(angle) * power * 0.52,
            vy: Math.sin(angle) * power * 0.52,
            life: 1,
            decay: 0.65,
            drag: 0.978,
            gravity: 75,
            hue: (rocket.hue + 140) % 360,
            strobe: true,
          });
        }
      } else {
        const count = 155;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + range(random, -0.04, 0.04);
          const speed = power * (0.35 + Math.pow(random(), 0.45) * 0.72);
          particles.push({
            x: rocket.x,
            y: rocket.y,
            px: rocket.x,
            py: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            decay: range(random, 0.48, 0.72),
            drag: 0.974,
            gravity: 96,
            hue: rocket.hue + range(random, -22, 22),
            strobe: random() < 0.22,
          });
        }
      }
      audio.noise(0.75, { gain: 0.32, cutoff: 880 });
    };

    return {
      update(dt) {
        clock += dt;
        timer -= dt;
        if (timer <= 0) {
          timer = range(random, 0.48, 1.25);
          const roll = random();
          const kind: Rocket["kind"] = roll < 0.32 ? "willow" : roll < 0.58 ? "ring" : "sphere";
          rockets.push({
            x: range(random, w * 0.14, w * 0.86),
            y: h + 10,
            vx: range(random, -42, 42),
            vy: -range(random, 560, 780),
            targetY: range(random, h * 0.14, h * 0.48),
            hue: random() * 360,
            kind,
          });
          audio.tone(range(random, 480, 720), 0.42, { type: "sawtooth", gain: 0.045 });
        }
        const flying: Rocket[] = [];
        for (const r of rockets) {
          const x = r.x + r.vx * dt;
          const y = r.y + r.vy * dt;
          if (y <= r.targetY) burst({ ...r, x, y });
          else flying.push({ ...r, x, y });
        }
        rockets = flying;
        particles = particles
          .map((p) => ({
            ...p,
            px: p.x,
            py: p.y,
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx * p.drag,
            vy: p.vy * p.drag + p.gravity * dt,
            life: p.life - dt * p.decay,
          }))
          .filter((p) => p.life > 0);
        flashes = flashes.map((f) => ({ ...f, life: f.life - dt * 2.2 })).filter((f) => f.life > 0);
      },
      render(g) {
        fadeFrame(g, w, h, 0.19, "3,5,14");
        g.globalCompositeOperation = "lighter";

        for (const f of flashes) {
          const glow = sprite(f.hue);
          drawGlow(g, glow, f.x, f.y, Math.min(w, h) * 0.34, f.life * 0.28);
          drawAnamorphicFlare(g, f.x, f.y, 44 * f.life, hsl(f.hue, 100, 78), f.life * 0.85);
        }

        for (const r of rockets) {
          drawGlow(g, sprite(45), r.x, r.y, 14, 0.92);
          g.globalAlpha = 0.72;
          g.strokeStyle = "#ffe6a8";
          g.lineWidth = 2.4;
          g.beginPath();
          g.moveTo(r.x, r.y);
          g.lineTo(r.x - r.vx * 0.06, r.y - r.vy * 0.06);
          g.stroke();
        }

        g.lineCap = "round";
        for (const p of particles) {
          const flicker = p.strobe && Math.sin(clock * 38 + p.x) < 0 ? 0.22 : 1;
          const alpha = Math.max(0, Math.min(1, p.life * flicker));
          g.globalAlpha = alpha;
          g.strokeStyle = hsl(p.hue, 100, 62 + p.life * 28);
          g.lineWidth = 2.6 * p.life + 0.8;
          g.beginPath();
          g.moveTo(p.px, p.py);
          g.lineTo(p.x, p.y);
          g.stroke();
          if (p.life > 0.3) {
            drawGlow(g, sprite(p.hue), p.x, p.y, 7 * p.life + 2, alpha * 0.65);
          }
        }

        drawVignette(g, w, h, 0.5);
        drawFilmGrain(g, w, h, clock, 0.022);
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
        flashes = [];
      },
    };
  },
};
