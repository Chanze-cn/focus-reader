// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlertBanner } from '@/ui/primitives/AlertBanner';
import { ConfirmDialog } from '@/ui/primitives/ConfirmDialog';
import { SegmentedControl } from '@/ui/primitives/SegmentedControl';
import { Select } from '@/ui/primitives/Select';
import { Slider } from '@/ui/primitives/Slider';
import { Switch } from '@/ui/primitives/Switch';

afterEach(cleanup);

const SITES = [
  { value: '', label: '全部站点' },
  { value: 'a.example', label: 'a.example' },
  { value: 'b.example', label: 'b.example' },
] as const;

function ControlledSelect({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <Select
      label="站点"
      value={value}
      options={SITES}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('SegmentedControl', () => {
  it('should expose radio semantics and move selection with arrow keys', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="阅读完成度"
        value="all"
        options={[
          { value: 'all', label: '全部' },
          { value: 'finished', label: '已读完' },
          { value: 'unfinished', label: '未读完' },
        ]}
        onChange={onChange}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: '阅读完成度' });
    const current = screen.getByRole('radio', { name: '全部' });
    expect(group).toBeDefined();
    expect(current.getAttribute('aria-checked')).toBe('true');
    expect(current.tabIndex).toBe(0);
    expect(screen.getByRole('radio', { name: '已读完' }).tabIndex).toBe(-1);

    fireEvent.keyDown(current, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('unfinished');
    fireEvent.click(screen.getByRole('radio', { name: '已读完' }));
    expect(onChange).toHaveBeenLastCalledWith('finished');
  });
});

describe('Select', () => {
  it('should open with arrow keys, navigate options, and choose with Enter', () => {
    const onChange = vi.fn();
    render(<ControlledSelect onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: '站点' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(onChange).toHaveBeenLastCalledWith('b.example');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger.textContent).toContain('b.example');
  });

  it('should close on Escape and outside pointer without changing the value', () => {
    const onChange = vi.fn();
    render(<ControlledSelect onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: '站点' });

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeDefined();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('should choose an option by pointer and mark the selected option', () => {
    const onChange = vi.fn();
    render(<ControlledSelect onChange={onChange} />);
    fireEvent.click(screen.getByRole('combobox', { name: '站点' }));
    fireEvent.click(screen.getByRole('option', { name: 'a.example' }));
    expect(onChange).toHaveBeenLastCalledWith('a.example');

    fireEvent.click(screen.getByRole('combobox', { name: '站点' }));
    expect(screen.getByRole('option', { name: 'a.example' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});

describe('Slider', () => {
  it('should preview while dragging and commit once on release', () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    render(
      <Slider
        label="高亮尺高度"
        value={48}
        min={24}
        max={96}
        unit="px"
        onValueChange={onValueChange}
        onValueCommit={onValueCommit}
      />,
    );
    const slider = screen.getByRole('slider', { name: '高亮尺高度' });
    expect(slider.getAttribute('aria-valuetext')).toBe('48px');
    expect(screen.getAllByText('48px').length).toBeGreaterThan(0);

    fireEvent.change(slider, { target: { value: '60' } });
    fireEvent.change(slider, { target: { value: '64' } });
    expect(onValueChange).toHaveBeenLastCalledWith(64);
    expect(onValueCommit).not.toHaveBeenCalled();

    fireEvent.pointerUp(slider);
    fireEvent.blur(slider);
    expect(onValueCommit).toHaveBeenCalledTimes(1);
    expect(onValueCommit).toHaveBeenCalledWith(64);
  });

  it('should skip commit when nothing changed', () => {
    const onValueCommit = vi.fn();
    render(
      <Slider label="字距" value={0} min={0} max={0.08} step={0.01} onValueChange={vi.fn()} onValueCommit={onValueCommit} />,
    );
    fireEvent.keyUp(screen.getByRole('slider', { name: '字距' }), { key: 'Tab' });
    expect(onValueCommit).not.toHaveBeenCalled();
  });
});

describe('ConfirmDialog', () => {
  it('should focus the cancel action and support confirm, cancel and Escape', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open
        title="清空阅读历史"
        description="将删除全部阅读历史。"
        confirmLabel="确认清空"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: '清空阅读历史' });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '取消' }));

    fireEvent.click(screen.getByRole('button', { name: '确认清空' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(onCancel).toHaveBeenCalledTimes(2);

    rerender(
      <ConfirmDialog
        open={false}
        title="清空阅读历史"
        description="将删除全部阅读历史。"
        confirmLabel="确认清空"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('should ignore cancellation while busy', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        busy
        title="全量覆盖"
        description="备份将替换本机数据。"
        confirmLabel="确认覆盖"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(onCancel).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: '确认覆盖' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe('AlertBanner and Switch', () => {
  it('should map tones to status or alert roles', () => {
    render(
      <>
        <AlertBanner tone="success">已保存</AlertBanner>
        <AlertBanner tone="warning">无法保存</AlertBanner>
      </>,
    );
    expect(screen.getByRole('status').textContent).toContain('已保存');
    expect(screen.getByRole('alert').textContent).toContain('无法保存');
  });

  it('should toggle a switch and slide its knob', () => {
    const onCheckedChange = vi.fn();
    render(<Switch label="默认开启高亮尺" checked onCheckedChange={onCheckedChange} />);
    const control = screen.getByRole('switch', { name: '默认开启高亮尺' });
    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(control.innerHTML).toContain('translate-x-4');
    fireEvent.click(control);
    expect(onCheckedChange).toHaveBeenCalledWith(false);
  });
});
