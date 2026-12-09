import { useState, type ReactElement } from 'react';
import { PREFERENCE_LIMITS, updateSettings } from '@/storage/settings-store';
import type { UserSettings } from '@/types/storage';
import { Card } from '@/ui/primitives/Card';
import { Switch } from '@/ui/primitives/Switch';
import { AssistPreferences } from './AssistPreferences';
import { NumberPreference, SelectPreference } from './PreferenceFields';

const THEME_OPTIONS = [
  { value: 'light', label: '清爽浅色' },
  { value: 'warm-paper', label: '护眼暖纸' },
  { value: 'dark', label: '静谧深色' },
  { value: 'system', label: '跟随系统' },
] as const;

const TRIGGER_OPTIONS = [
  { value: 'AUTO', label: '智能自动识别文章' },
  { value: 'MANUAL_ONLY', label: '仅手动开启' },
] as const;

const POSITION_OPTIONS = [
  { value: 'bottom-right', label: '右下角' },
  { value: 'top-right', label: '右上角' },
  { value: 'bottom-left', label: '左下角' },
] as const;

export function PreferencesSection({
  settings,
  ready,
}: {
  settings: Readonly<UserSettings>;
  ready: boolean;
}): ReactElement {
  const [error, setError] = useState('');

  async function save(patch: Partial<UserSettings>): Promise<void> {
    setError('');
    try {
      await updateSettings(patch);
    } catch {
      setError('暂时无法保存阅读偏好，请重试。');
    }
  }

  return (
    <section aria-labelledby="settings-preferences">
      <fieldset className="min-w-0 space-y-4" disabled={!ready}>
        <legend id="settings-preferences" className="mb-3 text-lg font-semibold">
          阅读偏好
        </legend>
        {error && (
          <p role="alert" className="text-sm text-fr-secondary">
            {error}
          </p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card aria-labelledby="appearance-preferences" className="space-y-4 p-5 sm:p-6">
            <h3 id="appearance-preferences" className="font-semibold">
              外观与页面浮条
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectPreference
                label="外观主题"
                value={settings.theme}
                options={THEME_OPTIONS}
                onChange={(theme) => void save({ theme })}
              />
              <SelectPreference
                label="默认触发方式"
                value={settings.defaultTriggerMode}
                options={TRIGGER_OPTIONS}
                onChange={(defaultTriggerMode) => void save({ defaultTriggerMode })}
              />
              <NumberPreference
                label="自动识别最低字数"
                value={settings.minArticleWords}
                minimum={PREFERENCE_LIMITS.minArticleWords[0]}
                maximum={PREFERENCE_LIMITS.minArticleWords[1]}
                unit="字"
                onSave={(minArticleWords) => save({ minArticleWords })}
              />
              <SelectPreference
                label="浮条默认停靠位置"
                value={settings.hudDefaultPosition}
                options={POSITION_OPTIONS}
                onChange={(hudDefaultPosition) => void save({ hudDefaultPosition })}
              />
            </div>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Switch
                label="显示顶部进度条"
                checked={settings.showTopProgressBar}
                onCheckedChange={(showTopProgressBar) => void save({ showTopProgressBar })}
              />
              <Switch
                label="读完提示理解度自评"
                checked={settings.enablePostReadRatingPrompt}
                onCheckedChange={(enablePostReadRatingPrompt) =>
                  void save({ enablePostReadRatingPrompt })
                }
              />
            </div>
          </Card>
          <Card aria-labelledby="training-preferences" className="space-y-4 p-5 sm:p-6">
            <h3 id="training-preferences" className="font-semibold">
              阅读目标与配速
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberPreference
                label="个人基线阅读速度"
                value={settings.baselineWpm}
                minimum={PREFERENCE_LIMITS.baselineWpm[0]}
                unit="字/分"
                onSave={(baselineWpm) => save({ baselineWpm })}
              />
              <NumberPreference
                label="每日专注阅读目标"
                value={settings.dailyFocusGoalMinutes}
                minimum={PREFERENCE_LIMITS.dailyFocusGoalMinutes[0]}
                maximum={PREFERENCE_LIMITS.dailyFocusGoalMinutes[1]}
                unit="分钟"
                onSave={(dailyFocusGoalMinutes) => save({ dailyFocusGoalMinutes })}
              />
              <NumberPreference
                label="Pacer 默认提速幅度"
                value={Math.round(settings.pacerStepIncrementRatio * 100)}
                minimum={PREFERENCE_LIMITS.pacerStepIncrementRatio[0] * 100}
                maximum={PREFERENCE_LIMITS.pacerStepIncrementRatio[1] * 100}
                unit="%"
                onSave={(percent) => save({ pacerStepIncrementRatio: percent / 100 })}
              />
              <div className="self-end">
                <Switch
                  label="Pacer 自动平滑滚屏"
                  checked={settings.pacerAutoScroll}
                  onCheckedChange={(pacerAutoScroll) => void save({ pacerAutoScroll })}
                />
              </div>
            </div>
            <Switch
              label="根据近期阅读自动更新基线"
              checked={settings.autoAdaptBaseline}
              onCheckedChange={(autoAdaptBaseline) => void save({ autoAdaptBaseline })}
            />
          </Card>
        </div>
        <AssistPreferences settings={settings} save={save} />
      </fieldset>
    </section>
  );
}
