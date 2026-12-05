import { afterEach, describe, expect, it, vi } from "vitest";
import { pauseOtherVideos } from "@/lib/video-playback";

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

describe("Original and replacement audio preview isolation", () => {
  it("pauses every video when replacement audio is removed", () => {
    const videos = [document.createElement("video"), document.createElement("video")];
    videos.forEach((video) => document.body.append(video));
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    pauseOtherVideos();
    expect(pause).toHaveBeenCalledTimes(2);
  });
  it("keeps only the chosen original-audio video playing", () => {
    const active = document.createElement("video");
    const other = document.createElement("video");
    document.body.append(active, other);
    const activePause = vi.spyOn(active, "pause").mockImplementation(() => undefined);
    const otherPause = vi.spyOn(other, "pause").mockImplementation(() => undefined);
    pauseOtherVideos(active);
    expect(activePause).not.toHaveBeenCalled();
    expect(otherPause).toHaveBeenCalledOnce();
  });
});