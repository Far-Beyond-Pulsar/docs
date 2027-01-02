/**
 * The yellow notice banner shown at the top of the site.
 */
export default function NoticeBanner({
  visible,
  headerHeight,
}: {
  visible?: boolean;
  headerHeight: number;
}) {
  return (
    <div
      data-notice-banner
      className="fixed w-full z-40 bg-yellow-500/10 border-b border-yellow-500/20"
      style={{
        top: `${headerHeight}px`,
        transform: visible ? "translateY(0)" : `translateY(calc(-100% - ${headerHeight}px))`,
        transition: "transform 300ms ease-out",
      }}
    >
      <div className="max-w-7xl mx-auto px-6 py-3">
        <div className="flex items-start gap-3">
          <svg
            className="w-5 h-5 text-yellow-500 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <div className="flex-1">
            <p className="text-sm text-yellow-200">
              <strong className="font-semibold">Documentation Under Active Development:</strong>{" "}
              Many sections of this documentation are being updated to reflect the current state of
              Pulsar Engine. Information may be incomplete or not yet accurate. Thank you for your
              patience as we improve the docs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
