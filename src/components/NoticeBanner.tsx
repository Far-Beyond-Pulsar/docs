import { TriangleAlert } from "lucide-react";

export default function NoticeBanner() {
  return (
    <div
      data-notice-banner
      className="relative w-full shrink-0 z-40 bg-yellow-500/10 border-b border-yellow-500/20"
    >
      <div className="max-w-7xl mx-auto px-6 py-3">
        <div className="flex items-start gap-3">
          <TriangleAlert className="w-5 h-5 text-yellow-500 shrink-0" aria-hidden="true" />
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
