"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";

const FilePreviewModal = dynamic(() => import("./FilePreviewModal"), { ssr: false });

export default function DirTreeShell({ children }) {
  const [previews, setPreviews] = useState([]);
  const zIndex = useRef(10000);

  const handleClick = (event) => {
    const target = event.target.closest("[data-file-url]");
    if (!target) return;
    const fileUrl = target.dataset.fileUrl;
    const fileName = target.dataset.fileName;
    const z = zIndex.current++;
    const offset = z - 10000;
    setPreviews((previous) => [
      ...previous,
      {
        id: z,
        url: fileUrl,
        name: fileName,
        zIndex: z,
        initialPosition: {
          x: typeof window !== "undefined" ? window.innerWidth / 2 - 400 + offset * 30 : 100,
          y: typeof window !== "undefined" ? window.innerHeight / 2 - 300 + offset * 30 : 100,
        },
      },
    ]);
  };

  const close = (id) => {
    setPreviews((previous) => previous.filter((file) => file.id !== id));
  };

  const bringToFront = (id) => {
    const z = zIndex.current++;
    setPreviews((previous) =>
      previous.map((file) => (file.id === id ? { ...file, zIndex: z } : file)),
    );
  };

  return (
    <>
      <div className="dirtree" onClick={handleClick}>
        {children}
      </div>
      {typeof document !== "undefined" &&
        previews.map((file) =>
          createPortal(
            <FilePreviewModal
              key={file.id}
              fileUrl={file.url}
              fileName={file.name}
              zIndex={file.zIndex}
              initialPosition={file.initialPosition}
              onClose={() => close(file.id)}
              onBringToFront={() => bringToFront(file.id)}
            />,
            document.body,
          ),
        )}
    </>
  );
}
