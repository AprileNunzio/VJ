import { pick, range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  width: number;
  height: number;
  color: string;
  life: number;
}

const COLORS = ["#ff4d6d", "#ffd23f", "#3bceac", "#4cc9f0", "#b388ff", "#ffffff"] as const;

export const confettiCannon: AnimationDefinition = {
  id: "confetti-cannon",
  name: "Cannoni di coriandoli",
  category: "newYear",
  description: "Due cannoni sparano coriandoli colorati che ruotano e planano.",
  accent: "#ffd23f",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let timer = 0.1;
    let pieces: Piece[] = [];
    const fire = (fromLeft: boolean): void => {
      const direction = fromLeft ? 1 : -1;
      for (let i = 0; i < 90; i++) {
        const angle = range(random, 0.9, 1.35);
        const speed = range(random, 500, 1100);
        pieces.push({
          x: fromLeft ? 0 : w,
          y: h,
          vx: Math.cos(angle) * speed * direction * 0.6,
          vy: -Math.sin(angle) * speed,
          angle: random() * Math.PI,
          spin: range(random, -10, 10),
          width: range(random, 6, 12),
          height: range(random, 3, 7),
          color: pick(random, COLORS),
          life: 1,
        });
      }
      audio.noise(0.25, { gain: 0.4, cutoff: 2500 });
    };
    return {
      update(dt) {
        timer -= dt;
        if (timer <= 0) {
          timer = range(random, 1.4, 2.6);
          fire(true);
          fire(false);
        }
        pieces = pieces
          .map((p) => ({
            ...p,
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx * (1 - 1.4 * dt),
            vy: p.vy * (1 - 1.4 * dt) + 420 * dt,
            angle: p.angle + p.spin * dt,
            life: p.life - dt * 0.22,
          }))
          .filter((p) => p.life > 0 && p.y < h + 20);
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#0d0a1f";
        g.fillRect(0, 0, w, h);
        for (const p of pieces) {
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.angle);
          g.scale(1, Math.abs(Math.cos(p.angle * 2)) * 0.8 + 0.2);
          g.fillStyle = p.color;
          g.globalAlpha = Math.min(1, p.life * 2);
          g.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          g.restore();
        }
        g.globalAlpha = 1;
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        pieces = [];
      },
    };
  },
};
