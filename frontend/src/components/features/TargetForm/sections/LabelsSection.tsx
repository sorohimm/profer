import type { LabelEntry } from "@/types/targetForm";
import FormSection from "@/components/ui/FormSection";
import LabelEditor from "@/components/ui/LabelEditor";
import { TagIcon } from "@/components/ui/icons";

interface LabelsSectionProps {
  entries: LabelEntry[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, field: "key" | "value", value: string) => void;
}

export default function LabelsSection({
  entries,
  onAdd,
  onRemove,
  onUpdate,
}: LabelsSectionProps) {
  return (
    <FormSection
      icon={<TagIcon size={16} />}
      iconColor="bg-purple-500/10 text-purple-400"
      title="Labels"
    >
      <LabelEditor
        entries={entries}
        onAdd={onAdd}
        onRemove={onRemove}
        onUpdate={onUpdate}
      />
    </FormSection>
  );
}
