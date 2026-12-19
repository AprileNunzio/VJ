import type { ShowState } from "./model.ts";

export const DEFAULT_SHOW: ShowState = {
  version: 1,
  zones: [
    {
      id: "zona-1",
      name: "Zona principale",
      loop: "playlist",
      audio: false,
      entries: [
        { animation: "snowfall", seconds: 30 },
        { animation: "christmas-tree", seconds: 30 },
        { animation: "string-lights", seconds: 20 },
        { animation: "northern-aurora", seconds: 30 },
      ],
    },
    {
      id: "zona-2",
      name: "Zona laterale",
      loop: "playlist",
      audio: false,
      entries: [
        { animation: "shooting-stars", seconds: 25 },
        { animation: "ornament-rain", seconds: 25 },
        { animation: "fireworks", seconds: 30 },
      ],
    },
  ],
};
