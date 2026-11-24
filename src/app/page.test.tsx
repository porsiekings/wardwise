import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { AREAS, SCHOOL_DAY, STATUS_LABEL, demoSchoolUrl, whatsappLink } from "./front/content";

// next/font only works inside Next's build; the test needs just the class names.
vi.mock("@/lib/brand-fonts", () => ({ unbounded: { variable: "u" }, caveat: { variable: "c" } }));
// Photos are only file paths in tests (Next makes the sizes at build time); a plain picture will do.
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));
const { FrontPage } = await import("./front/front-page");
afterEach(cleanup);

test("the front page says what Wardwise is", () => {
  render(<FrontPage whatsapp={whatsappLink("2348000000000")} demoUrl="http://samdeb.localhost:3002" />);
  expect(screen.getByRole("heading", { level: 1, name: "From the school gate to the report card." })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "A day at school with Wardwise" })).toBeDefined();
});

test("every part of the school day and every area is labelled ready or coming", () => {
  render(<FrontPage demoUrl="http://samdeb.localhost:3002" />);
  const day = screen.getByRole("heading", { name: "A day at school with Wardwise" }).closest("section")!;
  const moments = within(day).getAllByRole("listitem");
  expect(moments).toHaveLength(SCHOOL_DAY.length);
  for (const m of moments) expect(within(m).getAllByText(/^(Available now|Coming soon)$/)).toHaveLength(1);
  // The areas sit under two headings, "Available now" and "Coming soon", each in the right one.
  const areas = screen.getByRole("heading", { name: /Everything your school runs/ }).closest("section")!;
  for (const a of AREAS) {
    const group = within(areas).getByRole("heading", { level: 4, name: a.title }).closest("ul")!.parentElement!;
    expect(within(group).getByRole("heading", { level: 3 }).textContent).toBe(STATUS_LABEL[a.status]);
  }
});

test("the WhatsApp button opens a chat with a ready message, and only when a number is set", () => {
  const link = whatsappLink("+234 800 000 0000");
  expect(link).toBe(
    "https://wa.me/2348000000000?text=Hello%2C%20I'd%20like%20to%20know%20more%20about%20Wardwise%20for%20my%20school.",
  );
  expect(whatsappLink(undefined)).toBeUndefined();
  expect(whatsappLink("08000000000")).toBeUndefined();

  const { unmount } = render(<FrontPage whatsapp={link} demoUrl="x" />);
  expect(screen.getAllByRole("link", { name: "Chat with us on WhatsApp" })[0].getAttribute("href")).toBe(link);
  unmount();
  render(<FrontPage demoUrl="x" />);
  expect(screen.queryByRole("link", { name: "Chat with us on WhatsApp" })).toBeNull();
});

test("the demo school link follows the settings", () => {
  expect(demoSchoolUrl(undefined, "localhost")).toBe("http://samdeb.localhost:3002");
  expect(demoSchoolUrl(undefined, "wardwise.ng,localhost")).toBe("https://samdeb.wardwise.ng");
  expect(demoSchoolUrl("https://samdeb-wardwise.vercel.app", "localhost")).toBe("https://samdeb-wardwise.vercel.app");
  expect(demoSchoolUrl(undefined, "wardwise-ten.vercel.app", "console=c.vercel.app, samdeb=samdeb-x.vercel.app")).toBe(
    "https://samdeb-x.vercel.app",
  );
});
