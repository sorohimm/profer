import FormSection from "@/components/ui/FormSection";
import { Checkbox } from "@/components/ui/Checkbox";
import { ShieldIcon } from "@/components/ui/icons";

interface SecuritySectionProps {
  headersJson: string;
  headersError: string | null;
  insecureSkipVerify: boolean;
  onHeadersJsonChange: (v: string) => void;
  onInsecureSkipVerifyChange: (v: boolean) => void;
}

export default function SecuritySection({
  headersJson,
  headersError,
  insecureSkipVerify,
  onHeadersJsonChange,
  onInsecureSkipVerifyChange,
}: SecuritySectionProps) {
  return (
    <FormSection
      icon={<ShieldIcon size={16} />}
      iconColor="bg-rose-500/10 text-rose-400"
      title="Security"
    >
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1.5">
            Custom Headers (JSON)
          </label>
          <textarea
            value={headersJson}
            onChange={(e) => onHeadersJsonChange(e.target.value)}
            rows={3}
            placeholder={`{"Authorization": "Bearer token"}`}
            className={`w-full px-3 py-2 rounded-lg bg-[#0d1210] border text-xs text-white font-mono placeholder-neutral-600 outline-none resize-none transition-colors ${
              headersError
                ? "border-red-500/50"
                : "border-white/[0.08] focus:border-emerald-500/50"
            }`}
          />
          {headersError && (
            <p className="text-xs text-red-400 mt-1">{headersError}</p>
          )}
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => onInsecureSkipVerifyChange(!insecureSkipVerify)}
          onKeyDown={(e) =>
            e.key === "Enter" && onInsecureSkipVerifyChange(!insecureSkipVerify)
          }
          className="flex items-center gap-3 p-3 rounded-lg bg-[#0d1210] border border-white/[0.06] cursor-pointer hover:border-white/[0.1] transition-colors"
        >
          <Checkbox
            checked={insecureSkipVerify}
            onChange={onInsecureSkipVerifyChange}
          />
          <div>
            <span className="text-sm text-white">Skip TLS Verification</span>
            <p className="text-xs text-neutral-500">
              Allow self-signed certificates
            </p>
          </div>
        </div>
      </div>
    </FormSection>
  );
}
