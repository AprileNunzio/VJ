import { bokehSprite, drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Bubble {
  x: number;
  y: number;
  radius: number;
  speed: number;
  phase: number;
  depth: number;
}

export const champagneBubbles: AnimationDefinition = {
  id: "champagne-bubbles",
  name: "Bollicine di spumante",
  category: "newYear",
  description: "Bollicine dorate 3D con raggi caustici, rifrazioni e bokeh.",
  accent: "#f6d365",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let fizz = 0;
    const goldGlow = glowSprite("#ffd97d", 96);
    const goldBokeh = bokehSprite("#ffda82", 128);
    const columns = [0.22, 0.44, 0.62, 0.81];

    const spawn = (anywhere: boolean): Bubble => {
      const depth = random();
      const stream = random() < 0.55;
      const colX = columns[Math.floor(random() * columns.length)] ?? 0.5;
      return {
        x: stream ? (colX + range(random, -0.025, 0.025)) * w : random() * w,
        y: anywhere ? random() * h : h + 28,
        radius: depth > 0.88 ? range(random, 14, 28) : range(random, 2, 11),
        speed: range(random, 48, 175),
        phase: random() * Math.PI * 2,
        depth,
      };
    };
    let bubbles = Array.from({ length: 260 }, () => spawn(true));

    return {
      update(dt) {
        clock += dt;
        fizz -= dt;
        if (fizz <= 0) {
          fizz = range(random, 0.35, 0.9);
          audio.noise(0.35, { gain: 0.045, cutoff: 6200 });
        }
        bubbles = bubbles.map((b) => {
          const y = b.y - b.speed * dt * (0.55 + b.depth * 0.85);
          if (y < -32) return spawn(false);
          return { ...b, y, x: b.x + Math.sin(clock * 2.1 + b.phase) * (10 + b.depth * 14) * dt };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const liquid = g.createLinearGradient(0, 0, 0, h);
        liquid.addColorStop(0, "#120a02");
        liquid.addColorStop(0.45, "#2b1b05");
        liquid.addColorStop(0.85, "#593909");
        liquid.addColorStop(1, "#7d520c");
        g.fillStyle = liquid;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 4; i++) {
          const cx = w * (0.18 + i * 0.22 + Math.sin(clock * 0.35 + i) * 0.04);
          const ray = g.createLinearGradient(cx, 0, cx + w * 0.08, h);
          ray.addColorStop(0, "rgba(255,220,130,0.12)");
          ray.addColorStop(0.55, "rgba(255,196,84,0.04)");
          ray.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = ray;
          g.beginPath();
          g.moveTo(cx - w * 0.04, 0);
          g.lineTo(cx + w * 0.05, 0);
          g.lineTo(cx + w * 0.16, h);
          g.lineTo(cx + w * 0.02, h);
          g.closePath();
          g.fill();
        }

        for (const b of bubbles) {
          const fadeTop = Math.min(1, Math.max(0.15, (b.y + 40) / (h * 0.35)));
          if (b.depth > 0.88) {
            drawGlow(g, goldBokeh, b.x, b.y, b.radius * 1.4, 0.32 * fadeTop);
            continue;
          }
          drawGlow(g, goldGlow, b.x, b.y, b.radius * 2.1, (0.2 + b.depth * 0.28) * fadeTop);
          g.globalAlpha = (0.45 + b.depth * 0.45) * fadeTop;
          g.strokeStyle = "rgba(255,240,185,0.85)";
          g.lineWidth = Math.max(0.9, b.radius * 0.12);
          g.beginPath();
          g.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          g.stroke();
          if (b.radius > 3.5) {
            g.fillStyle = "#ffffff";
            g.globalAlpha = 0.72 * fadeTop;
            g.beginPath();
            g.arc(b.x - b.radius * 0.32, b.y - b.radius * 0.32, b.radius * 0.22, 0, Math.PI * 2);
            g.fill();
          }
        }

        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.024);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        bubbles = [];
      },
    };
  },
};
