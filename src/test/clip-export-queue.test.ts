import { describe, expect, it, vi } from "vitest";
import { createClipExportQueue } from "@/lib/clip-export-queue";

describe("Shared clip download queue", () => {
  it("accepts several requests immediately but runs only one encoder at a time", async () => {
    const enqueue = createClipExportQueue();
    let release: () => void = () => {};
    const firstTask = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    const secondTask = vi.fn(async () => "second clip");
    const thirdTask = vi.fn(async () => "ZIP clip");
    const start = vi.fn();
    const first = enqueue(firstTask);
    const second = enqueue(secondTask, start);
    const third = enqueue(thirdTask);
    await Promise.resolve();
    expect(firstTask).toHaveBeenCalledOnce();
    expect(secondTask).not.toHaveBeenCalled();
    expect(thirdTask).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    release();
    await first;
    expect(await second).toBe("second clip");
    expect(await third).toBe("ZIP clip");
    expect(start).toHaveBeenCalledOnce();
    const secondOrder = secondTask.mock.invocationCallOrder[0];
    const thirdOrder = thirdTask.mock.invocationCallOrder[0];
    if (secondOrder === undefined || thirdOrder === undefined) throw new Error("Missing export");
    expect(secondOrder).toBeLessThan(thirdOrder);
  });

  it("continues to save later clips after an earlier request fails", async () => {
    const enqueue = createClipExportQueue();
    const failed = enqueue(async () => { throw new Error("Decoding error"); });
    const next = enqueue(async () => new Blob(["valid clip"], { type: "video/mp4" }));
    await expect(failed).rejects.toThrow("Decoding error");
    await expect(next).resolves.toHaveProperty("type", "video/mp4");
  });
});