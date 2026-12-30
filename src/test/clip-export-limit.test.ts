import { describe, expect, it } from "vitest";
import { boundedPacketDuration } from "@/lib/clip-export-limit";

describe("Batas tiga menit mencakup padding encoder", () => {
  it("membatasi durasi paket terakhir tanpa mengubah waktu awalnya", () => {
    expect(boundedPacketDuration(179.99, 1 / 30, 180)).toBeCloseTo(0.01);
    expect(179.99 + boundedPacketDuration(179.99, 1 / 30, 180)).toBe(180);
    expect(boundedPacketDuration(180, 1 / 30, 180)).toBe(0);
    expect(boundedPacketDuration(180.01, 1 / 30, 180)).toBe(0);
  });
  it("mempertahankan seluruh paket yang masih di dalam batas", () => {
    expect(boundedPacketDuration(90, 0.02, 180)).toBe(0.02);
  });
});