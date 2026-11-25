import { expect, test } from "vitest";
import { PHOTO_MAX_BYTES, photoProblem, staffPhotoPath } from "./photo-file";

const photo = (type: string, bytes: number) => new File([new Uint8Array(bytes)], "photo", { type });

test("a staff photo must be a real, small photo", () => {
  expect(photoProblem(null)).toBe("Choose a photo first.");
  expect(photoProblem(photo("image/webp", 0))).toBe("Choose a photo first.");
  expect(photoProblem(photo("image/svg+xml", 100))).toBe("Use a photo (JPG, PNG or WebP).");
  expect(photoProblem(photo("application/pdf", 100))).toBe("Use a photo (JPG, PNG or WebP).");
  expect(photoProblem(photo("image/jpeg", PHOTO_MAX_BYTES + 1))).toBe("That photo is too big. Try a smaller one.");
  for (const type of ["image/webp", "image/jpeg", "image/png"]) expect(photoProblem(photo(type, 5000))).toBeNull();
});

test("each photo is stored in the school's and the person's own folder, under a random name", () => {
  const a = staffPhotoPath("school-1", "person-1", "image/webp");
  const b = staffPhotoPath("school-1", "person-1", "image/webp");
  expect(a).toMatch(/^school-1\/person-1\/[0-9a-f-]{36}\.webp$/);
  expect(a).not.toBe(b);
  expect(staffPhotoPath("s", "p", "image/jpeg")).toMatch(/\.jpg$/);
});
