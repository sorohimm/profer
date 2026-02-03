import { useState, useCallback } from "react";
import { Modal, ModalFooter } from "./Modal";

interface TokenRevealModalProps {
  token: string;
  isOpen: boolean;
  onClose: () => void;
}

export function TokenRevealModal({
  token,
  isOpen,
  onClose,
}: TokenRevealModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [token]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" closeOnBackdrop={false}>
      <div className="p-6 pb-0">
        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-lg bg-green-500/10 flex items-center justify-center mb-4">
            <svg
              className="w-6 h-6 text-green-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h3 className="text-base font-medium text-text-primary mb-4">
            Token Created Successfully
          </h3>
        </div>

        <div className="mb-4">
          <div className="flex items-center gap-2 p-3 rounded-lg bg-surface border border-border">
            <code className="flex-1 text-xs text-text-primary font-mono break-all select-all">
              {token}
            </code>
            <button
              onClick={handleCopy}
              className="btn btn-secondary btn-sm shrink-0"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 mb-2">
          <svg
            className="w-4 h-4 text-amber-500 shrink-0 mt-0.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
            />
          </svg>
          <span className="text-xs text-amber-500">
            Make sure to copy your token now. You won't be able to see it again!
          </span>
        </div>
      </div>

      <ModalFooter>
        <button onClick={onClose} className="btn btn-primary w-full">
          Done
        </button>
      </ModalFooter>
    </Modal>
  );
}
