import { drawAnamorphicFlare, drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { pick } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Needle {
  u: number;
  angle: number;
  size: number;
  warm: boolean;
}

interface Bulb {
  u: number;
  angle: number;
  color: string;
  phase: number;
  rate: number;
}

interface Snow {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}

const COLORS = ["#ff4040", "#ffd95a", "#4db8ff", "#ff7bd5", "#fff7e2"] as const;
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880] as const;

export const christmasTree: AnimationDefinition = {
  id: "christmas-tree",
  name: "Albero di luce",
  category: "christmas",
  description: "Albero volumetrico 3D con ghirlanda dorata, riflessi e stella anamorfica.",
  accent: "#3ddc84",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let chime = 1.5;
    const pine = glowSprite("#1bbf62", 96);
    const emerald = glowSprite("#4df5a2", 96);
    const gold = glowSprite("#ffd56b", 96);
    const white = glowSprite("#e8f4ff", 64);
    const bulbSprites = new Map<string, HTMLCanvasElement>(COLORS.map((c) => [c, glowSprite(c, 96)]));

    const needles: Needle[] = Array.from({ length: 1900 }, () => ({
      u: Math.pow(random(), 0.62),
      angle: random() * Math.PI * 2,
      size: 1.8 + random() * 3.8,
      warm: random() < 0.24,
    }));
    const garland: Array<{ u: number; angle: number }> = Array.from({ length: 240 }, (_, i) => {
      const u = i / 239;
      return { u: 0.04 + u * 0.94, angle: u * Math.PI * 16 };
    });
    const bulbs: Bulb[] = Array.from({ length: 82 }, () => ({
      u: 0.09 + random() * 0.89,
      angle: random() * Math.PI * 2,
      color: pick(random, COLORS),
      phase: random() * Math.PI * 2,
      rate: 1.4 + random() * 2.4,
    }));
    const snow: Snow[] = Array.from({ length: 90 }, () => ({
      x: random(),
      y: random(),
      speed: 0.03 + random() * 0.08,
      size: 1.4 + random() * 3.5,
      phase: random() * Math.PI * 2,
    }));

    const project = (u: number, angle: number, spin: number): [number, number, number] => {
      const treeH = h * 0.76;
      const baseR = Math.min(w * 0.28, treeH * 0.39);
      const tier = 1 + 0.14 * Math.sin(u * Math.PI * 12);
      const radius = baseR * u * tier;
      const a = angle + spin;
      const depth = Math.sin(a);
      const perspective = 1 + depth * 0.14;
      const x = w / 2 + Math.cos(a) * radius * perspective;
      const y = h * 0.88 - treeH * (1 - u) + depth * radius * 0.12;
      return [x, y, depth];
    };

    return {
      update(dt) {
        clock += dt;
        chime -= dt;
        if (chime <= 0) {
          chime = 2 + random() * 3;
          audio.bell(pick(random, PENTATONIC));
        }
        for (const s of snow) {
          s.y += s.speed * dt;
          if (s.y > 1.04) {
            s.y = -0.04;
            s.x = random();
          }
        }
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const bg = g.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.55, Math.max(w, h) * 0.72);
        bg.addColorStop(0, "#0b1a28");
        bg.addColorStop(0.55, "#040a14");
        bg.addColorStop(1, "#010308");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        const floor = g.createRadialGradient(w * 0.5, h * 0.89, 0, w * 0.5, h * 0.89, Math.min(w, h) * 0.44);
        floor.addColorStop(0, "rgba(62, 232, 138, 0.2)");
        floor.addColorStop(0.5, "rgba(255, 212, 110, 0.08)");
        floor.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = floor;
        g.fillRect(0, h * 0.65, w, h * 0.35);

        g.globalCompositeOperation = "lighter";
        const spin = clock * 0.32;

        for (const p of needles) {
          const [x, y, depth] = project(p.u, p.angle, spin);
          const front = (depth + 1) * 0.5;
          drawGlow(g, p.warm ? emerald : pine, x, y, p.size * (2.2 + front * 1.4), 0.1 + front * 0.22);
        }

        for (const p of garland) {
          const [x, y, depth] = project(p.u, p.angle, spin);
          const front = (depth + 1) * 0.5;
          const shimmer = 0.55 + 0.45 * Math.sin(clock * 4 + p.u * 26);
          drawGlow(g, gold, x, y, 5 + front * 7, (0.28 + front * 0.45) * shimmer);
        }

        for (const b of bulbs) {
          const [x, y, depth] = project(b.u, b.angle, spin);
          const front = (depth + 1) * 0.5;
          const sprite = bulbSprites.get(b.color) ?? gold;
          const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(clock * b.rate + b.phase), 2);
          drawGlow(g, sprite, x, y, (8 + front * 12) * (0.85 + blink * 0.35), blink * (0.45 + front * 0.55));
          if (front > 0.65 && blink > 0.78) {
            drawStarburst(g, x, y, 9 + front * 6, b.color, blink * 0.6, 4);
          }
        }

        for (const s of snow) {
          const sx = (s.x + Math.sin(clock * 0.8 + s.phase) * 0.015) * w;
          drawGlow(g, white, sx, s.y * h, s.size * 2.2, 0.28);
        }

        const topY = h * 0.12;
        const pulse = 1 + Math.sin(clock * 2.8) * 0.12;
        drawAnamorphicFlare(g, w / 2, topY, h * 0.085 * pulse, "#ffe28a", 0.92);
        drawStarburst(g, w / 2, topY, h * 0.095 * pulse, "#fff0bd", 0.95, 8, clock * 0.18);

        drawVignette(g, w, h, 0.58);
        drawFilmGrain(g, w, h, clock, 0.025);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        needles.length = 0;
      },
    };
  },
};
