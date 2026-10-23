"use client";

// Last resort, used only if the whole app frame fails. Kept self-contained on purpose.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#F1F4F7",
          color: "#13202F",
          fontFamily: "Roboto, system-ui, sans-serif",
          fontSize: 17,
          lineHeight: "24px",
          padding: 16,
        }}
      >
        <main role="alert" style={{ maxWidth: 420, background: "#FFFFFF", borderRadius: 12, padding: 24 }}>
          <h1 style={{ fontSize: 22, lineHeight: "28px", margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#4B5866" }}>
            Wardwise couldn&apos;t load. Check your internet connection, then try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 48,
              width: "100%",
              border: 0,
              borderRadius: 6,
              background: "#13202F",
              color: "#FFFFFF",
              fontSize: 17,
              fontWeight: 700,
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
