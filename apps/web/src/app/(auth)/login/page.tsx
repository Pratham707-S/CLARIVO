import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Login",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <section className="glass-surface w-full max-w-md rounded-2xl p-8">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--color-brand-accent)]">
          Authentication Foundation
        </p>
        <h1 className="mt-2 text-2xl font-semibold">Sign in to CLARIVO</h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          Placeholder route for backend session authentication (
          <code className="font-mono">POST /api/v1/auth/login</code>
          ). UI and form logic will be implemented in a dedicated phase.
        </p>
      </section>
    </main>
  );
}
