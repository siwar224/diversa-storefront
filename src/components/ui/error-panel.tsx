import { RetryButton } from "./retry-button";

export function ErrorPanel({
  title,
  message,
  retryLabel,
  showRetry = true,
}: {
  title: string;
  message: string;
  retryLabel?: string;
  showRetry?: boolean;
}) {
  return (
    <section
      role="alert"
      className="rounded-3xl border border-line bg-cream p-6 sm:p-8"
    >
      <h2 className="font-display text-2xl">{title}</h2>
      <p className="mt-3 leading-relaxed text-muted">{message}</p>
      {showRetry && (
        <div className="mt-5">
          <RetryButton label={retryLabel} />
        </div>
      )}
    </section>
  );
}
