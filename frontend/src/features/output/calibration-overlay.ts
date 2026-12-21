import type { MapPoint, ZoneMapping } from "../animations/show/model.ts";

export interface CalibrationLayer {
  readonly id: string;
  readonly name: string;
  readonly mapping: ZoneMapping;
}

const COLORS = ["#ff4d6d", "#4dd2ff", "#ffd24d", "#7dff7d", "#c58bff", "#ff9a4d"];
const GRID_DIVS = 8;

const solveHomography = (quad: readonly MapPoint[]): ((u: number, v: number) => MapPoint) | undefined => {
  const [p0, p1, p2, p3] = quad;
  if (!p0 || !p1 || !p2 || !p3) return undefined;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-9) return undefined;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w };
  };
};

const drawLine = (g: CanvasRenderingContext2D, a: MapPoint, b: MapPoint, sx: number, sy: number): void => {
  g.beginPath();
  g.moveTo(a.x * sx, a.y * sy);
  g.lineTo(b.x * sx, b.y * sy);
  g.stroke();
};

const drawQuadGrid = (
  g: CanvasRenderingContext2D,
  quad: readonly MapPoint[],
  sx: number,
  sy: number,
  color: string,
  lineWidth: number,
  selected: boolean,
): void => {
  const project = solveHomography(quad);
  if (!project) return;
  g.save();
  g.strokeStyle = color;
  g.globalAlpha = selected ? 0.55 : 0.28;
  g.lineWidth = Math.max(1, lineWidth * 0.45);
  for (let i = 1; i < GRID_DIVS; i += 1) {
    const t = i / GRID_DIVS;
    drawLine(g, project(t, 0), project(t, 1), sx, sy);
    drawLine(g, project(0, t), project(1, t), sx, sy);
  }
  g.globalAlpha = selected ? 0.85 : 0.4;
  g.lineWidth = Math.max(1.5, lineWidth * 0.6);
  drawLine(g, project(0, 0), project(1, 1), sx, sy);
  drawLine(g, project(1, 0), project(0, 1), sx, sy);
  g.globalAlpha = 1;
  g.lineWidth = selected ? lineWidth * 1.4 : lineWidth;
  g.beginPath();
  quad.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x * sx, p.y * sy) : g.lineTo(p.x * sx, p.y * sy)));
  g.closePath();
  g.stroke();
  g.restore();
};

const drawHandles = (
  g: CanvasRenderingContext2D,
  points: readonly MapPoint[],
  sx: number,
  sy: number,
  color: string,
  radius: number,
  numbered: boolean,
): void => {
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `bold ${Math.round(radius * 1.15)}px sans-serif`;
  points.forEach((point, idx) => {
    const x = point.x * sx;
    const y = point.y * sy;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = Math.max(2, radius * 0.16);
    g.strokeStyle = "#ffffff";
    g.stroke();
    if (numbered) {
      g.fillStyle = "#000000";
      g.fillText(String(idx + 1), x, y + 1);
    }
  });
  g.restore();
};

export const drawCalibration = (
  overlay: HTMLCanvasElement,
  layers: readonly CalibrationLayer[],
  activeZoneId: string,
  canvasWidth: number,
  canvasHeight: number,
  width: number,
  height: number,
): void => {
  const g = overlay.getContext("2d");
  if (!g) return;
  if (overlay.width !== width || overlay.height !== height) {
    overlay.width = width;
    overlay.height = height;
  }
  g.clearRect(0, 0, width, height);
  g.fillStyle = "#050507";
  g.fillRect(0, 0, width, height);
  const sx = width / canvasWidth;
  const sy = height / canvasHeight;
  const baseLine = Math.max(2, width / 420);
  const handleRadius = Math.max(12, width / 75);

  layers.forEach((layer, index) => {
    const color = COLORS[index % COLORS.length] ?? "#4dd2ff";
    const selected = !activeZoneId || layer.id === activeZoneId;
    const { mapping } = layer;
    if (mapping.kind === "rect") {
      const quad: readonly MapPoint[] = [
        { x: 0, y: 0 },
        { x: canvasWidth, y: 0 },
        { x: canvasWidth, y: canvasHeight },
        { x: 0, y: canvasHeight },
      ];
      drawQuadGrid(g, quad, sx, sy, color, baseLine, selected);
      if (selected) drawHandles(g, quad, sx, sy, color, handleRadius * 0.85, true);
    } else if (mapping.kind === "corners") {
      drawQuadGrid(g, mapping.points, sx, sy, color, baseLine, selected);
      drawHandles(g, mapping.points, sx, sy, color, selected ? handleRadius : handleRadius * 0.65, true);
    } else {
      const { columns, rows, points } = mapping;
      const at = (c: number, r: number): MapPoint => points[r * (columns + 1) + c] ?? { x: 0, y: 0 };
      g.save();
      g.strokeStyle = color;
      g.lineWidth = selected ? baseLine : baseLine * 0.7;
      for (let r = 0; r <= rows; r += 1) {
        g.beginPath();
        for (let c = 0; c <= columns; c += 1) {
          const p = at(c, r);
          if (c === 0) g.moveTo(p.x * sx, p.y * sy);
          else g.lineTo(p.x * sx, p.y * sy);
        }
        g.stroke();
      }
      for (let c = 0; c <= columns; c += 1) {
        g.beginPath();
        for (let r = 0; r <= rows; r += 1) {
          const p = at(c, r);
          if (r === 0) g.moveTo(p.x * sx, p.y * sy);
          else g.lineTo(p.x * sx, p.y * sy);
        }
        g.stroke();
      }
      g.restore();
      drawHandles(g, points, sx, sy, color, selected ? handleRadius * 0.55 : handleRadius * 0.35, false);
    }
    const labelPoints = mapping.kind === "rect"
      ? [{ x: canvasWidth * 0.5, y: canvasHeight * 0.5 }]
      : mapping.points;
    const cx = (labelPoints.reduce((acc, p) => acc + p.x, 0) / Math.max(1, labelPoints.length)) * sx;
    const cy = (labelPoints.reduce((acc, p) => acc + p.y, 0) / Math.max(1, labelPoints.length)) * sy;
    g.save();
    const fontSize = Math.max(18, Math.round(width / 42));
    g.font = `bold ${fontSize}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const text = `${layer.name} (${width}×${height})`;
    const pad = fontSize * 0.55;
    const tw = g.measureText(text).width + pad * 2;
    g.fillStyle = "rgba(0,0,0,0.78)";
    g.fillRect(cx - tw / 2, cy - fontSize * 0.85, tw, fontSize * 1.7);
    g.strokeStyle = color;
    g.lineWidth = Math.max(2, baseLine * 0.7);
    g.strokeRect(cx - tw / 2, cy - fontSize * 0.85, tw, fontSize * 1.7);
    g.fillStyle = "#ffffff";
    g.fillText(text, cx, cy);
    g.restore();
  });
};
