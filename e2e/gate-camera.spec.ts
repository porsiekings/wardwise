// Stage 6: the gate's camera (FR-5.2). Chrome's fake camera shows a picture of a test card.
import { expect, test } from "@playwright/test";
import { GATE_CAMERA_FILE } from "./global-setup";
import { person, signInAtSchool } from "./helpers";

type GateStudent = { id: string; name: string; token: string };
const cameraStudent = () => (JSON.parse(process.env.E2E_GATE!) as { students: { camera: GateStudent } }).students.camera;

// Chrome's fake camera shows a picture of the camera student's card.
test.use({
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${GATE_CAMERA_FILE}`],
  },
  permissions: ["camera"],
});

test("the phone camera reads a card and checks the student in", async ({ page }) => {
  const s = cameraStudent();
  await signInAtSchool(page, person("north", "gate"));
  await page.getByRole("button", { name: "Camera" }).click();
  await expect(page.getByLabel("Camera view")).toBeVisible();
  await expect(page.locator("#gate-result").getByText(s.name)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#gate-result").getByText("Checked in", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stop camera" }).click();
  await expect(page.getByLabel("Camera view")).toHaveCount(0);
});
