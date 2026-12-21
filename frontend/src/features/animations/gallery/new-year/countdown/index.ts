import { drawAnamorphicFlare, drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Spark {
  x: number;
  y: number;
  px: number;
  py: number;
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
  description: "Sequenza cinematografica da 10 a 0 con ghiera luminosa e flare.",
  accent: "#00e5ff",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let shown = START + 1;
    let pulse = 0;
    let sparks: Spark[] = [];
    const glow = glowSprite("#7cecff", 128);
    const goldGlow = glowSprite("#ffd86b", 128);
    const year = new Date().getFullYear() + 1;

    const emit = (hue: number, count: number): void => {
      pulse = 1;
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2;
        const speed = range(random, 120, 620);
        sparks.push({
          x: w / 2,
          y: h / 2,
          px: w / 2,
          py: h / 2,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          hue: hue + range(random, -22, 22),
        });
      }
    };

    return {
      update(dt) {
        clock += dt;
        pulse = Math.max(0, pulse - dt * 2.2);
        const remaining = START - Math.floor(clock);
        if (remaining !== shown && remaining >= 0) {
          shown = remaining;
          emit(remaining === 0 ? 44 : 192, remaining === 0 ? 340 : 75);
          if (remaining === 0) [523.25, 659.25, 783.99, 1046.5].forEach((f) => audio.tone(f, 2, { gain: 0.2 }));
          else audio.tone(880, 0.16, { type: "triangle", gain: 0.12 });
        }
        if (clock > START + HOLD_SECONDS) {
          clock = 0;
          shown = START + 1;
        }
        sparks = sparks
          .map((s) => ({
            ...s,
            px: s.x,
            py: s.y,
            x: s.x + s.vx * dt,
            y: s.y + s.vy * dt,
            vx: s.vx * 0.968,
            vy: s.vy * 0.968 + 75 * dt,
            life: s.life - dt * 0.78,
          }))
          .filter((s) => s.life > 0);
      },
      render(g) {
        fadeFrame(g, w, h, 0.28, "2,5,14");
        const cx = w / 2;
        const cy = h / 2;
        const done = shown <= 0;
        const hue = done ? 44 : 192;
        const phase = clock % 1;
        const ringR = Math.min(w, h) * 0.36;

        g.globalCompositeOperation = "lighter";
        drawGlow(g, done ? goldGlow : glow, cx, cy, ringR * (1.2 + pulse * 0.35), 0.16 + pulse * 0.28);

        if (pulse > 0.02) {
          const shockR = ringR * (0.6 + (1 - pulse) * 1.1);
          g.globalAlpha = pulse * 0.55;
          g.strokeStyle = hsl(hue, 100, 74);
          g.lineWidth = 3 * pulse + 1;
          g.beginPath();
          g.arc(cx, cy, shockR, 0, Math.PI * 2);
          g.stroke();
        }

        g.save();
        g.translate(cx, cy);
        g.rotate(clock * 0.15);
        g.globalAlpha = 0.28;
        g.strokeStyle = hsl(hue, 90, 68);
        g.lineWidth = 1.4;
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2;
          const len = i % 5 === 0 ? 18 : 8;
          g.beginPath();
          g.moveTo(Math.cos(a) * (ringR - len), Math.sin(a) * (ringR - len));
          g.lineTo(Math.cos(a) * ringR, Math.sin(a) * ringR);
          g.stroke();
        }
        g.restore();

        if (!done) {
          g.globalAlpha = 0.9;
          g.strokeStyle = hsl(hue, 100, 70);
          g.lineWidth = Math.max(4, Math.min(w, h) * 0.008);
          g.lineCap = "round";
          g.beginPath();
          g.arc(cx, cy, ringR + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - phase));
          g.stroke();
        }

        g.lineCap = "round";
        for (const s of sparks) {
          g.globalAlpha = s.life;
          g.strokeStyle = hsl(s.hue, 100, 68 + s.life * 26);
          g.lineWidth = 2.6 * s.life + 0.6;
          g.beginPath();
          g.moveTo(s.px, s.py);
          g.lineTo(s.x, s.y);
          g.stroke();
        }

        drawAnamorphicFlare(g, cx, cy, ringR * (0.28 + pulse * 0.3), hsl(hue, 100, 75), 0.35 + pulse * 0.55);

        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const scale = done ? 1 + Math.sin(clock * 3) * 0.025 : 1 + (1 - phase) * 0.22;
        const size = Math.min(w, h) * (done ? 0.145 : 0.44) * scale;
        const label = done ? `BUON ${year}!` : shown > START ? "" : String(shown);
        g.font = `900 ${size}px system-ui, sans-serif`;
        const textGrad = g.createLinearGradient(cx, cy - size * 0.5, cx, cy + size * 0.5);
        textGrad.addColorStop(0, "#ffffff");
        textGrad.addColorStop(0.55, hsl(hue, 100, 82));
        textGrad.addColorStop(1, hsl(hue, 95, 56));
        g.fillStyle = textGrad;
        g.fillText(label, cx, cy);
        g.lineWidth = Math.max(2, size * 0.015);
        g.strokeStyle = hsl(hue, 100, 92, 0.55);
        g.strokeText(label, cx, cy);

        drawVignette(g, w, h, 0.58);
        drawFilmGrain(g, w, h, clock, 0.026);
        g.globalAlpha = 1;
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
