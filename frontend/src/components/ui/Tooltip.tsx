import { useRef, useState, type ReactNode } from "react";

interface TooltipProps {
  children: ReactNode;
  label: string;
  enabled?: boolean;
  position?: "right" | "left" | "top" | "bottom";
}

export function Tooltip({
  children,
  label,
  enabled = true,
  position = "right",
}: TooltipProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({});
  const [isVisible, setIsVisible] = useState(false);

  if (!enabled) return <>{children}</>;

  const handleMouseEnter = () => {
    if (!wrapperRef.current) return;

    const rect = wrapperRef.current.getBoundingClientRect();
    let style: React.CSSProperties = {};

    switch (position) {
      case "right":
        style = {
          left: rect.right + 8,
          top: rect.top + rect.height / 2,
          transform: "translateY(-50%)",
        };
        break;
      case "left":
        style = {
          right: window.innerWidth - rect.left + 8,
          top: rect.top + rect.height / 2,
          transform: "translateY(-50%)",
        };
        break;
      case "top":
        style = {
          left: rect.left + rect.width / 2,
          bottom: window.innerHeight - rect.top + 8,
          transform: "translateX(-50%)",
        };
        break;
      case "bottom":
        style = {
          left: rect.left + rect.width / 2,
          top: rect.bottom + 8,
          transform: "translateX(-50%)",
        };
        break;
    }

    setTooltipStyle(style);
    setIsVisible(true);
  };

  const handleMouseLeave = () => {
    setIsVisible(false);
  };

  return (
    <div
      ref={wrapperRef}
      className="tooltip-wrapper"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {children}
      <div
        className={`tooltip-content ${isVisible ? "tooltip-visible" : ""}`}
        style={tooltipStyle}
      >
        {label}
      </div>
    </div>
  );
}
