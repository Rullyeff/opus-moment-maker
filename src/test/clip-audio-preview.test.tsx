import { createRef } from "react";
import { act, cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClipAudioPreview } from "@/components/clip-audio-preview";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Replacement audio synchronization", () => {
  it("pauses during buffering, resumes at the video time, and seeks precisely", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const video = document.createElement("video");
    const ref = createRef<HTMLVideoElement>();
    ref.current = video;
    const { container } = render(<ClipAudioPreview src="audio.wav" videoRef={ref} start={45} mode="timeline" />);
    const audio = container.querySelector("audio");
    if (!audio) throw new Error("Missing audio");
    Object.defineProperty(audio, "duration", { value: 100 });
    video.currentTime = 47;
    act(() => video.dispatchEvent(new Event("playing")));
    expect(audio.currentTime).toBe(47);
    expect(play).toHaveBeenCalledOnce();
    act(() => video.dispatchEvent(new Event("waiting")));
    expect(pause).toHaveBeenCalledOnce();
    video.currentTime = 52;
    act(() => video.dispatchEvent(new Event("playing")));
    expect(audio.currentTime).toBe(52);
    video.currentTime = 60;
    act(() => video.dispatchEvent(new Event("seeking")));
    expect(audio.currentTime).toBe(60);
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it("the audio play control starts the video rather than audio independently", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const video = document.createElement("video");
    const ref = createRef<HTMLVideoElement>();
    ref.current = video;
    render(<ClipAudioPreview src="audio.wav" videoRef={ref} />);
    fireEvent.click(screen.getByRole("button", { name: "Putar video dan audio" }));
    expect(play).toHaveBeenCalledOnce();
    expect(play.mock.instances[0]).toBe(video);
  });
});