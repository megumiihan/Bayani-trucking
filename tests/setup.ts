import { vi } from "vitest";

/**
 * Safety net: every copy of this app shares ONE live database (see CLAUDE.md).
 * Replace the Prisma client in every test so nothing can read or write real
 * data. A test that needs database calls overrides these with its own stubs.
 */
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get(_target, model) {
        throw new Error(
          `Unit tests must not use the real database (tried prisma.${String(model)}). ` +
            "Stub it with vi.mock('@/lib/prisma', ...) in the test file."
        );
      },
    }
  ),
}));
