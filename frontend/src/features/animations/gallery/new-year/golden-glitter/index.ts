import { bokehSprite, drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Glint {
  x: number;
  y: number;
  size: number;
  fall: number;
  phase: number;
  rate: number;
  rotation: number;
  spin: number;
  rays: number;
  depth: number;
}

export const goldenGlitter: AnimationDefinition = {
  id: "golden-glitter",
  name: "Pioggia d'oro",
  category: "newYear",
  description: "Cascata di luce dorata con bokeh di profondità e scintillii ottici.",
  accent: "#ffcf56",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const halo = glowSprite("#ffb703", 96);
    const goldBokeh = bokehSprite("#ffd166", 128);

    const spawn = (anywhere: boolean): Glint => {
      const depth = random();
      return {
        x: random() * w,
        y: anywhere ? random() * h : -28,
        size: depth > 0.88 ? range(random, 16, 30) : range(random, 4, 15),
        fall: range(random, 24, 130) * (0.6 + depth * 0.7),
        phase: random() * Math.PI * 2,
        rate: range(random, 1.8, 6.2),
        rotation: random() * Math.PI,
        spin: range(random, -0.8, 0.8),
        rays: random() < 0.25 ? 8 : 4,
        depth,
      };
    };
    let glints = Array.from({ length: 280 }, () => spawn(true));

    return {
      update(dt) {
        clock += dt;
        glints = glints.map((glint) => {
          const y = glint.y + glint.fall * dt;
          if (y > h + 32) return spawn(false);
          return { ...glint, y, rotation: glint.rotation + glint.spin * dt };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const bg = g.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#090603");
        bg.addColorStop(0.55, "#150e05");
        bg.addColorStop(1, "#0a0602");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 3; i++) {
          const bx = w * (0.2 + i * 0.3 + Math.sin(clock * 0.25 + i * 2) * 0.05);
          const beam = g.createLinearGradient(bx, 0, bx + w * 0.14, h);
          beam.addColorStop(0, "rgba(255,208,102,0.11)");
          beam.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = beam;
          g.beginPath();
          g.moveTo(bx - w * 0.06, 0);
          g.lineTo(bx + w * 0.06, 0);
          g.lineTo(bx + w * 0.24, h);
          g.lineTo(bx + w * 0.02, h);
          g.closePath();
          g.fill();
        }

        for (const s of glints) {
          const flash = Math.pow(0.5 + 0.5 * Math.sin(clock * s.rate + s.phase), 2);
          if (s.depth > 0.88) {
            drawGlow(g, goldBokeh, s.x, s.y, s.size * 1.6, 0.16 + flash * 0.24);
            continue;
          }
          drawGlow(g, halo, s.x, s.y, s.size * 2.1, 0.1 + flash * 0.38);
          if (flash > 0.28) {
            drawStarburst(g, s.x, s.y, s.size * (0.7 + flash * 0.65), "#fff0b3", flash, s.rays, s.rotation);
          }
        }

        drawVignette(g, w, h, 0.58);
        drawFilmGrain(g, w, h, clock, 0.024);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        glints = [];
      },
    };
  },
};
