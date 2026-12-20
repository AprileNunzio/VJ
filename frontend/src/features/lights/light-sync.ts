import { errorChannel } from "../../core/errors/error-channel.ts";
import { onKernelEvent } from "../../core/ipc/bridge.ts";
import { loadFixtureList, selectFixture } from "../controllers/controllers.service.ts";
import { dmxUniverse } from "./universe.ts";

const loadLevels = async (): Promise<void> => {
  const { fixtures } = await loadFixtureList();
  fixtures.forEach((fixture) => dmxUniverse.receive(fixture.output, fixture.address, fixture.slots));
};

export const startLightSync = async (): Promise<() => void> => {
  const stop = await onKernelEvent((event) => {
    if (event.type === "fixtureChanged") dmxUniverse.receive(event.output, event.address, event.slots);
  });
  loadLevels().catch((cause: unknown) => errorChannel.report(cause));
  return stop;
};

export const followLight = (id: string): void => {
  selectFixture(id).catch((cause: unknown) => errorChannel.report(cause));
};
