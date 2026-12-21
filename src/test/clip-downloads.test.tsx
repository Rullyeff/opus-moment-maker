import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ exportClip: vi.fn(), deliverFile: vi.fn() }));
vi.mock("@/lib/clip-export", () => ({ exportClip: mocks.exportClip }));
vi.mock("@/lib/clip-batch", async (original) => ({ ...await original<object>(), deliverFile: mocks.deliverFile }));

import { ClipCard } from "@/routes/dashboard";
import { createClipExportQueue } from "@/lib/clip-export-queue";
import { releaseClipPreviews } from "@/lib/video-playback";

describe("Individual clip download requests", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("tidak membaca video kartu sebelum diputar dan melepas pemutar lain", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
    const props = { src: "blob:video", blob: null, onBlob: vi.fn(), audioSrc: null, audioMode: "loop" as const, downloadBlocked: false, onBusy: vi.fn() };
    render(<>{[0, 1].map((index) => <ClipCard key={index} {...props} index={index} clip={{ title: `Klip ${index}`, score: 90, start: 0, end: 30, topic: "Video" }} />)}</>);
    const cards = screen.getAllByRole("article");
    const first = cards[0]; const second = cards[1];
    if (!first || !second) throw new Error("Missing clip cards");
    expect(document.querySelectorAll("video")).toHaveLength(0);
    fireEvent.click(within(first).getByRole("button", { name: "Putar" }));
    expect(first.querySelector("video")).not.toBeNull();
    fireEvent.click(within(second).getByRole("button", { name: "Putar" }));
    expect(first.querySelector("video")).toBeNull();
    expect(document.querySelectorAll("video")).toHaveLength(1);
    act(() => releaseClipPreviews());
    expect(document.querySelectorAll("video")).toHaveLength(0);
  });

  it("accepts clicks on other clips while busy, prevents duplicate clicks, and saves each result automatically", async () => {
    const enqueue = createClipExportQueue();
    const finishes: (() => void)[] = [];
    const file = new Blob(["clip"], { type: "video/mp4" });
    mocks.exportClip.mockImplementation((_src, _start, _end, _progress, _audio, _mode, onStart: () => void) =>
      enqueue(() => new Promise((resolve) => { finishes.push(() => resolve({ blob: file, audioDropped: false })); }), onStart));
    const onBusy = vi.fn();
    const titles = ["Tips yang jarang diketahui", "Momen paling mengejutkan"];
    const props = { src: "blob:video", blob: null, onBlob: vi.fn(), audioSrc: null, audioMode: "loop" as const, downloadBlocked: false, onBusy };
    render(<>{[0, 1].map((index) => <ClipCard key={index} {...props} index={index} clip={{ title: titles[index] ?? `Klip ${index}`, score: 90, start: index * 30, end: (index + 1) * 30, topic: "Video" }} />)}</>);
    const cards = screen.getAllByRole("article");
    const first = cards[0];
    const second = cards[1];
    if (!first || !second) throw new Error("Missing clip cards");
    const firstDownload = within(first).getByRole("button", { name: "Unduh klip" });
    fireEvent.click(firstDownload);
    fireEvent.click(firstDownload);
    fireEvent.click(within(second).getByRole("button", { name: "Unduh klip" }));
    expect(mocks.exportClip).toHaveBeenCalledTimes(2);
    await act(async () => { await Promise.resolve(); });
    expect(finishes).toHaveLength(1);
    expect(mocks.deliverFile).not.toHaveBeenCalled();
    await act(async () => { finishes[0]?.(); });
    expect(mocks.deliverFile).toHaveBeenCalledWith(file, "Tips yang jarang diketahui.mp4");
    expect(finishes).toHaveLength(2);
    await act(async () => { finishes[1]?.(); });
    expect(mocks.deliverFile).toHaveBeenCalledWith(file, "Momen paling mengejutkan.mp4");
    expect(mocks.deliverFile).toHaveBeenCalledTimes(2);
    expect(onBusy.mock.calls).toEqual([[true], [true], [false], [false]]);
  });

  it("shows each clip's own duration on the card", () => {
    const props = { src: "blob:video", blob: null, onBlob: vi.fn(), audioSrc: null, audioMode: "loop" as const, downloadBlocked: false, onBusy: vi.fn() };
    render(
      <>
        <ClipCard key={0} {...props} index={0} clip={{ title: "Klip satu", score: 90, start: 0, end: 45, topic: "Video" }} />
        <ClipCard key={1} {...props} index={1} clip={{ title: "Klip dua", score: 90, start: 45, end: 105, topic: "Video" }} />
      </>,
    );
    const cards = screen.getAllByRole("article");
    const first = cards[0];
    const second = cards[1];
    if (!first || !second) throw new Error("Missing clip cards");
    expect(within(first).getByText("Durasi 0:45")).toBeInTheDocument();
    expect(within(second).getByText("Durasi 1:00")).toBeInTheDocument();
    expect(within(first).getByText(/0:00\s*–\s*0:45/)).toBeInTheDocument();
    expect(within(second).getByText(/0:45\s*–\s*1:45/)).toBeInTheDocument();
  });
});