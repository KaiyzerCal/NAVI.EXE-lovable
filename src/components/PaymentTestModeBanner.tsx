const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;

export function PaymentTestModeBanner() {
  if (!clientToken) {
    return (
      <div className="w-full border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-center text-xs font-mono text-destructive">
        Production checkout is not configured. Complete payment go-live to accept real payments.
      </div>
    );
  }

  if (clientToken.startsWith("pk_test_")) {
    return (
      <div className="w-full border-b border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-center text-xs font-mono text-yellow-300">
        // TEST MODE — Payments made in the preview are test payments.{" "}
        <a
          href="https://docs.lovable.dev/features/payments#test-and-live-environments"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-yellow-200"
        >
          Learn more
        </a>
      </div>
    );
  }

  return null;
}
