import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "./page";

test("home page shows the Wardwise heading", () => {
  render(<Home />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Wardwise: coming soon" }),
  ).toBeDefined();
});
