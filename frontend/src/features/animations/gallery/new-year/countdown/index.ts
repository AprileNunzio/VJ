import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

const START = 10;
const HOLD_SECONDS = 5;

export const countdown: AnimationDefinition = {
  id: "countdown",
  name: "Conto alla rovescia",
  category: "newYear",
  description: "Da 10 a 0 con impulsi di luce, poi esplosione di festa e auguri.",
  accent: "#00e5ff",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let shown = START + 1;
    let sparks: Spark[] = [];
    const sprite = glowSprite("#ffffff", 48);
    const year = new Date().getFullYear() + 1;
    const emit = (hue: number, count: number): void => {
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2;
        const speed = range(random, 80, 520);
        sparks.push({ x: w / 2, y: h / 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, hue: hue + range(random, -25, 25) });
      }
    };
    return {
      update(dt) {
        clock += dt;
        const remaining = START - Math.floor(clock);
        if (remaining !== shown && remaining >= 0) {
          shown = remaining;
          emit(remaining === 0 ? 45 : 190, remaining === 0 ? 420 : 60);
          if (remaining === 0) [523.25, 659.25, 783.99, 1046.5].forEach((f) => audio.tone(f, 2, { gain: 0.2 }));
          else audio.tone(880, 0.18, { type: "square", gain: 0.12 });
        }
        if (clock > START + HOLD_SECONDS) {
          clock = 0;
          shown = START + 1;
        }
        sparks = sparks
          .map((s) => ({ ...s, x: s.x + s.vx * dt, y: s.y + s.vy * dt, vx: s.vx * 0.97, vy: s.vy * 0.97 + 60 * dt, life: s.life - dt * 0.8 }))
          .filter((s) => s.life > 0);
      },
      render(g) {
        fadeFrame(g, w, h, 0.3);
        g.globalCompositeOperation = "lighter";
        for (const s of sparks) drawGlow(g, sprite, s.x, s.y, 10 * s.life + 2, s.life * 0.9);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const phase = clock % 1;
        const done = shown <= 0;
        const scale = done ? 1 : 1 + (1 - phase) * 0.25;
        const size = Math.min(w, h) * (done ? 0.14 : 0.5) * scale;
        const hue = done ? 45 : 190;
        g.font = `800 ${size}px system-ui, sans-serif`;
        g.shadowColor = hsl(hue, 100, 60);
        g.shadowBlur = 40;
        g.fillStyle = hsl(hue, 100, 85);
        g.fillText(done ? `BUON ${year}!` : shown > START ? "" : String(shown), w / 2, h / 2);
        g.shadowBlur = 0;
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        sparks = [];
      },
    };
  },
};
