import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Bubble {
  x: number;
  y: number;
  radius: number;
  speed: number;
  phase: number;
}

export const champagneBubbles: AnimationDefinition = {
  id: "champagne-bubbles",
  name: "Bollicine di spumante",
  category: "newYear",
  description: "Bollicine dorate che salgono con ondeggiamento e frizzante effetto sonoro.",
  accent: "#f6d365",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let fizz = 0;
    const sprite = glowSprite("#ffe29a", 48);
    const spawn = (anywhere: boolean): Bubble => ({
      x: random() * w,
      y: anywhere ? random() * h : h + 20,
      radius: range(random, 2, 14),
      speed: range(random, 40, 160),
      phase: random() * 6,
    });
    let bubbles = Array.from({ length: 180 }, () => spawn(true));
    return {
      update(dt) {
        clock += dt;
        fizz -= dt;
        if (fizz <= 0) {
          fizz = range(random, 0.3, 0.9);
          audio.noise(0.35, { gain: 0.05, cutoff: 6000 });
        }
        bubbles = bubbles.map((b) => {
          const y = b.y - b.speed * dt * (0.6 + b.radius / 14);
          return y < -20 ? spawn(false) : { ...b, y, x: b.x + Math.sin(clock * 2 + b.phase) * 14 * dt };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const liquid = g.createLinearGradient(0, 0, 0, h);
        liquid.addColorStop(0, "#1b1203");
        liquid.addColorStop(1, "#5a3d08");
        g.fillStyle = liquid;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const b of bubbles) {
          drawGlow(g, sprite, b.x, b.y, b.radius * 2, 0.25 + (1 - b.y / h) * 0.35);
          g.globalAlpha = 0.7;
          g.strokeStyle = "rgba(255,235,170,0.8)";
          g.lineWidth = 1;
          g.beginPath();
          g.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          g.stroke();
        }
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
