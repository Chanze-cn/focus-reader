import { useState, type ReactElement } from 'react';
import { PREFERENCE_LIMITS } from '@/storage/settings-store';
import type { UserSettings } from '@/types/storage';
import { Card } from '@/ui/primitives/Card';
import { Switch } from '@/ui/primitives/Switch';
import { NumberPreference } from './PreferenceFields';

export function AssistPreferences({
  settings,
  save,
}: {
  settings: Readonly<UserSettings>;
  save: (patch: Partial<UserSettings>) => Promise<void>;
}): ReactElement {
  const [lineHeight, setLineHeight] = useState<number | null>(null);
  const [letterSpacing, setLetterSpacing] = useState<number | null>(null);

  return (
    <Card aria-labelledby="assist-preferences" className="space-y-4 p-5 sm:p-6">
      <h3 id="assist-preferences" className="font-semibold">
        视觉减负
      </h3>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Switch
          label="默认开启高亮尺"
          checked={settings.rulerDefaultEnabled}
          onCheckedChange={(rulerDefaultEnabled) => void save({ rulerDefaultEnabled })}
        />
        <Switch
          label="默认开启排版净化"
          checked={settings.cleanTypographyDefaultEnabled}
          onCheckedChange={(cleanTypographyDefaultEnabled) =>
            void save({ cleanTypographyDefaultEnabled })
          }
        />
        <NumberPreference
          label="高亮尺高度"
          value={settings.rulerHeightPx}
          minimum={PREFERENCE_LIMITS.rulerHeightPx[0]}
          maximum={PREFERENCE_LIMITS.rulerHeightPx[1]}
          unit="px"
          onSave={(rulerHeightPx) => save({ rulerHeightPx })}
        />
        <NumberPreference
          label="遮罩浓度"
          value={Math.round(settings.rulerDimOpacity * 100)}
          minimum={PREFERENCE_LIMITS.rulerDimOpacity[0] * 100}
          maximum={PREFERENCE_LIMITS.rulerDimOpacity[1] * 100}
          unit="%"
          onSave={(percent) => save({ rulerDimOpacity: percent / 100 })}
        />
        <NumberPreference
          label="排版净化行高"
          value={settings.cleanLineHeight}
          minimum={PREFERENCE_LIMITS.cleanLineHeight[0]}
          maximum={PREFERENCE_LIMITS.cleanLineHeight[1]}
          step={0.05}
          onSave={(cleanLineHeight) => save({ cleanLineHeight })}
          onPreview={setLineHeight}
        />
        <NumberPreference
          label="排版净化字距"
          value={settings.cleanLetterSpacingEm}
          minimum={PREFERENCE_LIMITS.cleanLetterSpacingEm[0]}
          maximum={PREFERENCE_LIMITS.cleanLetterSpacingEm[1]}
          step={0.005}
          unit="em"
          onSave={(cleanLetterSpacingEm) => save({ cleanLetterSpacingEm })}
          onPreview={setLetterSpacing}
        />
      </div>
      <div className="rounded-md border border-fr-border bg-fr-subtle p-4">
        <p className="mb-2 text-xs font-medium text-fr-secondary">实时排版预览</p>
        <p
          className="max-w-[65ch] text-left text-sm"
          style={{
            lineHeight: lineHeight ?? settings.cleanLineHeight,
            letterSpacing: `${letterSpacing ?? settings.cleanLetterSpacingEm}em`,
          }}
        >
          沿着河边的小路慢慢往前，远处的树叶在风里轻轻晃动。读到一处想停下来的句子，可以稍作停顿，再沿着下一行继续。
        </p>
      </div>
    </Card>
  );
}
