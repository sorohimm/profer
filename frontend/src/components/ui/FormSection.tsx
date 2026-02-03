import type { ReactNode } from "react";

interface FormSectionProps {
  icon: ReactNode;
  iconColor: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}

export default function FormSection({
  icon,
  iconColor,
  title,
  subtitle,
  children,
  className = "",
}: FormSectionProps) {
  return (
    <section
      className={`p-5 rounded-xl bg-[#111916] border border-white/[0.06] ${className}`}
    >
      <div className="flex items-center gap-3 mb-4">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconColor}`}
        >
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          {subtitle && (
            <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
