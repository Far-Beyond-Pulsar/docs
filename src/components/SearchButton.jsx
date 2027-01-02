"use client";

import { openSearch } from "@/components/SearchDialog";

export default function SearchButton() {
  return (
    <button
      type="button"
      onClick={() => openSearch()}
      className="flex w-full cursor-pointer items-center justify-between border border-divider rounded-md px-3 py-2.5 text-sm text-muted mb-6 hover:text-white"
    >
      Search documentation{" "}
      <kbd className="text-xs" aria-hidden="true">
        Ctrl K
      </kbd>
    </button>
  );
}
