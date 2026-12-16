import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FlowComponent } from './flow.component';
import { resolveColorMode } from './color-mode';
import type { ColorMode } from './types';

class FakeMediaQuery {
  listeners = new Set<(e: { matches: boolean }) => void>();
  constructor(public matches: boolean) {}
  addEventListener = vi.fn((_: string, l: (e: { matches: boolean }) => void) => this.listeners.add(l));
  removeEventListener = vi.fn((_: string, l: (e: { matches: boolean }) => void) => this.listeners.delete(l));
  emit(matches: boolean) {
    this.matches = matches;
    this.listeners.forEach((l) => l({ matches }));
  }
}

@Component({
  imports: [FlowComponent],
  template: `<ng-flow [nodes]="[]" [edges]="[]" [colorMode]="mode()" />`,
})
class Host {
  mode = signal<ColorMode>('system');
}

describe('resolveColorMode', () => {
  it('passes light and dark through', () => {
    expect(resolveColorMode('light', true)).toBe('light');
    expect(resolveColorMode('dark', false)).toBe('dark');
    expect(resolveColorMode('dark', null)).toBe('dark');
  });
  it('resolves system from the preference, and to null when unknown', () => {
    expect(resolveColorMode('system', true)).toBe('dark');
    expect(resolveColorMode('system', false)).toBe('light');
    expect(resolveColorMode('system', null)).toBeNull();
  });
});

describe('<ng-flow> colorMode', () => {
  let mq: FakeMediaQuery;
  let matchMedia: ReturnType<typeof vi.fn>;
  const original = window.matchMedia;

  const mount = (mode: ColorMode, prefersDark: boolean) => {
    mq = new FakeMediaQuery(prefersDark);
    matchMedia = vi.fn(() => mq);
    window.matchMedia = matchMedia as unknown as typeof window.matchMedia;
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.mode.set(mode);
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('ng-flow') as HTMLElement;
    return { fixture, el };
  };

  afterEach(() => {
    window.matchMedia = original;
    TestBed.resetTestingModule();
  });

  it('light and dark set the class and never touch matchMedia', async () => {
    const { fixture, el } = mount('dark', false);
    await fixture.whenStable();
    expect(el.classList.contains('dark')).toBe(true);
    expect(matchMedia).not.toHaveBeenCalled();
  });

  it('system follows the OS preference live', async () => {
    const { fixture, el } = mount('system', true);
    await fixture.whenStable();
    expect(el.classList.contains('dark')).toBe(true);
    mq.emit(false);
    await fixture.whenStable();
    expect(el.classList.contains('light')).toBe(true);
    expect(el.classList.contains('dark')).toBe(false);
  });

  it('switching away from system keeps the explicit mode', async () => {
    const { fixture, el } = mount('system', false);
    await fixture.whenStable();
    expect(el.classList.contains('light')).toBe(true);
    fixture.componentInstance.mode.set('dark');
    await fixture.whenStable();
    expect(el.classList.contains('dark')).toBe(true);
  });

  it('removes its listener on destroy', async () => {
    const { fixture } = mount('system', false);
    await fixture.whenStable();
    expect(mq.listeners.size).toBe(1);
    fixture.destroy();
    expect(mq.removeEventListener).toHaveBeenCalled();
    expect(mq.listeners.size).toBe(0);
  });
});
