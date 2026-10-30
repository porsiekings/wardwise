export default function SchoolNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-8">
      <section className="w-full max-w-md rounded-[12px] bg-surface p-6 shadow-sm">
        <h1 className="text-[26px] leading-tight sm:text-[30px]">School not found</h1>
        <p className="mt-3 text-body text-ink-muted">
          There is no school at this web address. Check the address and try again.
        </p>
      </section>
    </main>
  );
}
