import { useSyncExternalStore } from "react";
import { BatteryMedium } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { powerSaving, setPowerSaving, watchPowerSaving } from "./adventure-power";

export function AdventurePowerSetting() {
  const enabled = useSyncExternalStore(watchPowerSaving, powerSaving, () => false);
  return (
    <>
      <label className="switch-row">
        <span>
          <BatteryMedium size={15} /> 冒険の省電力モード
        </span>
        <Switch
          checked={enabled}
          onCheckedChange={setPowerSaving}
          aria-label="冒険の省電力モード"
        />
      </label>
      <small>
        このブラウザーで冒険の描画を毎秒30コマまでに抑えます。冒険の進む速さは変わりません。
      </small>
    </>
  );
}
