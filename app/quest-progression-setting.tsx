"use client";
import { Switch } from "@/components/ui/switch";

export function QuestProgressionSetting({
  checked,
  onChange,
  disabled,
  compact = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
  compact?: boolean;
}) {
  const label = compact ? "クリア後、自動で次へ" : "自動で次へ";
  return (
    <div className="quest-progression-setting">
      <label className="switch-row">
        <span>{label}</span>
        <Switch
          checked={checked}
          onCheckedChange={onChange}
          disabled={disabled}
          aria-label={label}
        />
      </label>
      {!compact && <small>クリア後、次のステージへ自動で出発します。</small>}
    </div>
  );
}
