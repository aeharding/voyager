import { ThreadiverseClient } from "threadiverse";
import { describe, expect, it, vi } from "vitest";

import { _uploadImage, sanitizeUploadFilename } from "./lemmy";

vi.mock("#/helpers/imageCompress", () => ({
  reduceFileSize: vi.fn((file: File) => Promise.resolve(file)),
}));

describe("sanitizeUploadFilename", () => {
  it("keeps already-safe ASCII filenames unchanged", () => {
    expect(sanitizeUploadFilename("vger-compressed.jpg")).toBe(
      "vger-compressed.jpg",
    );
    expect(sanitizeUploadFilename("IMG_1234.PNG")).toBe("IMG_1234.PNG");
  });

  it("replaces guillemets and other non-ASCII characters", () => {
    expect(sanitizeUploadFilename("Kowalski_«Noted».jpg")).toBe(
      "Kowalski_Noted.jpg",
    );
    expect(sanitizeUploadFilename('my "photo" (1).webp')).toBe(
      "my_photo_1.webp",
    );
  });

  it("falls back to a safe base name when all characters are non-ASCII", () => {
    expect(sanitizeUploadFilename("«».jpg")).toBe("image.jpg");
    expect(sanitizeUploadFilename("写真.png")).toBe("image.png");
    expect(sanitizeUploadFilename("«»")).toBe("image");
  });
});

describe("_uploadImage", () => {
  it("sanitizes unsafe filenames before uploading", async () => {
    const uploadImage = vi
      .fn()
      .mockResolvedValue({ url: "https://example.com/pic.jpg" });
    const client = { uploadImage } as unknown as ThreadiverseClient;
    const file = new File(["abc"], "Kowalski_«Noted».jpg", {
      type: "image/jpeg",
    });

    await _uploadImage("lemmy.world", client, file);

    expect(uploadImage).toHaveBeenCalledOnce();
    const uploaded = uploadImage.mock.calls[0]![0].image as File;
    expect(uploaded.name).toBe("Kowalski_Noted.jpg");
    expect(uploaded.type).toBe("image/jpeg");
  });

  it("passes safe filenames through without re-wrapping", async () => {
    const uploadImage = vi
      .fn()
      .mockResolvedValue({ url: "https://example.com/pic.jpg" });
    const client = { uploadImage } as unknown as ThreadiverseClient;
    const file = new File(["abc"], "safe_name.png", { type: "image/png" });

    await _uploadImage("lemmy.world", client, file);

    expect(uploadImage.mock.calls[0]![0].image).toBe(file);
  });
});
