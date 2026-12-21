export type TestPatternKind = "grid" | "checker" | "bars" | "focus";

export const TEST_PATTERNS: readonly { readonly id: TestPatternKind; readonly label: string }[] = [
  { id: "grid", label: "Griglia" },
  { id: "checker", label: "Scacchiera" },
  { id: "bars", label: "Barre colore" },
  { id: "focus", label: "Fuoco" },
];

const COLOR_BARS = ["#ffffff", "#facc15", "#22d3ee", "#22c55e", "#e879f9", "#ef4444", "#3b82f6", "#000000"];

export const drawTestPattern = (
  overlay: HTMLCanvasElement,
  kind: TestPatternKind,
  width: number,
  height: number,
): void => {
  const g = overlay.getContext("2d");
  if (!g) return;
  if (overlay.width !== width || overlay.height !== height) {
    overlay.width = width;
    overlay.height = height;
  }
  g.fillStyle = "#000000";
  g.fillRect(0, 0, width, height);

  if (kind === "checker") {
    const size = Math.max(24, Math.round(width / 16));
    const cols = Math.ceil(width / size);
    const rows = Math.ceil(height / size);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if ((r + c) % 2 === 0) {
          g.fillStyle = "#e5e7eb";
          g.fillRect(c * size, r * size, size, size);
        }
      }
    }
    return;
  }

  if (kind === "bars") {
    const barW = width / COLOR_BARS.length;
    COLOR_BARS.forEach((color, idx) => {
      g.fillStyle = color;
      g.fillRect(idx * barW, 0, barW + 1, height);
    });
    return;
  }

  if (kind === "focus") {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.min(width, height) * 0.48;
    g.strokeStyle = "#ffffff";
    g.lineWidth = Math.max(2, width / 600);
    for (let i = 1; i <= 8; i += 1) {
      g.beginPath();
      g.arc(cx, cy, (maxR * i) / 8, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, cy);
    g.lineTo(width, cy);
    g.moveTo(cx, 0);
    g.lineTo(cx, height);
    g.stroke();
    g.strokeStyle = "#22d3ee";
    g.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
  }
};
