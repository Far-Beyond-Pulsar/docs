import { ArrowUp } from "lucide-react";

export default function BackToTop() {
  return (
    <a
      href="#top"
      className="fixed bottom-4 right-4 z-40 w-12 h-12 flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg transition-colors"
      aria-label="Back to top"
      title="Back to top"
    >
      <ArrowUp className="w-5 h-5" />
    </a>
  );
}
