import { drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { pick, range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  tilt: number;
  tiltRate: number;
  width: number;
  height: number;
  color: string;
  life: number;
}

interface Flash {
  left: boolean;
  life: number;
}

const COLORS = ["#ff4d6d", "#ffd23f", "#3bceac", "#4cc9f0", "#f4d58d", "#e0e7ff"] as const;

export const confettiCannon: AnimationDefinition = {
  id: "confetti-cannon",
  name: "Cannoni di coriandoli",
  category: "newYear",
  description: "Coriandoli metallizzati con riflessi, riflettori di scena e flash.",
  accent: "#ffd23f",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let timer = 0.12;
    let pieces: Piece[] = [];
    let flashes: Flash[] = [];
    const flashSprite = glowSprite("#ffe8a3", 128);

    const fire = (fromLeft: boolean): void => {
      const direction = fromLeft ? 1 : -1;
      flashes.push({ left: fromLeft, life: 1 });
      for (let i = 0; i < 115; i++) {
        const angle = range(random, 0.85, 1.38);
        const speed = range(random, 520, 1220);
        pieces.push({
          x: fromLeft ? 0 : w,
          y: h,
          vx: Math.cos(angle) * speed * direction * 0.62,
          vy: -Math.sin(angle) * speed,
          angle: random() * Math.PI * 2,
          spin: range(random, -9, 9),
          tilt: random() * Math.PI * 2,
          tiltRate: range(random, 4, 11),
          width: range(random, 7, 15),
          height: range(random, 4, 8),
          color: pick(random, COLORS),
          life: 1,
        });
      }
      audio.noise(0.26, { gain: 0.36, cutoff: 2600 });
    };

    return {
      update(dt) {
        clock += dt;
        timer -= dt;
        if (timer <= 0) {
          timer = range(random, 1.45, 2.5);
          fire(true);
          fire(false);
        }
        pieces = pieces
          .map((p) => {
            const drag = 1 - 1.35 * dt;
            return {
              ...p,
              x: p.x + (p.vx + Math.sin(clock * 4 + p.tilt) * 28) * dt,
              y: p.y + p.vy * dt,
              vx: p.vx * drag,
              vy: p.vy * drag + 420 * dt,
              angle: p.angle + p.spin * dt,
              tilt: p.tilt + p.tiltRate * dt,
              life: p.life - dt * 0.21,
            };
          })
          .filter((p) => p.life > 0 && p.y < h + 28);
        flashes = flashes.map((f) => ({ ...f, life: f.life - dt * 3.2 })).filter((f) => f.life > 0);
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const bg = g.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#05040f");
        bg.addColorStop(0.65, "#110c24");
        bg.addColorStop(1, "#090717");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        for (const side of [-1, 1]) {
          const sx = side < 0 ? w * 0.16 : w * 0.84;
          const sway = Math.sin(clock * 0.65 + side) * w * 0.14;
          const beam = g.createLinearGradient(sx, h, sx + side * -w * 0.22 + sway, 0);
          beam.addColorStop(0, side < 0 ? "rgba(255,210,110,0.16)" : "rgba(110,195,255,0.16)");
          beam.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = beam;
          g.beginPath();
          g.moveTo(sx - 20, h);
          g.lineTo(sx + 20, h);
          g.lineTo(sx + side * -w * 0.34 + sway, 0);
          g.lineTo(sx + side * -w * 0.08 + sway, 0);
          g.closePath();
          g.fill();
        }

        for (const f of flashes) {
          drawGlow(g, flashSprite, f.left ? 10 : w - 10, h - 10, Math.min(w, h) * 0.38, f.life * 0.85);
        }

        g.globalCompositeOperation = "source-over";
        for (const p of pieces) {
          const flip = Math.cos(p.tilt);
          const alpha = Math.min(1, p.life * 2);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.angle);
          g.scale(1, Math.abs(flip) * 0.82 + 0.18);
          g.globalAlpha = alpha;
          g.fillStyle = p.color;
          g.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          const glint = Math.abs(flip);
          if (glint > 0.86) {
            g.fillStyle = "#ffffff";
            g.globalAlpha = alpha * (glint - 0.72) * 2.4;
            g.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          }
          g.restore();
          if (glint > 0.96 && p.life > 0.35) {
            drawStarburst(g, p.x, p.y, 12, "#ffffff", alpha * 0.75, 4);
          }
        }

        drawVignette(g, w, h, 0.52);
        drawFilmGrain(g, w, h, clock, 0.022);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        pieces = [];
        flashes = [];
      },
    };
  },
};
