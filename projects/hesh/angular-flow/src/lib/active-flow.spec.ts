import { TestBed } from '@angular/core/testing';

import { ActiveFlowRegistry } from './active-flow';

describe('ActiveFlowRegistry', () => {
  const create = () => TestBed.inject(ActiveFlowRegistry);
  afterEach(() => TestBed.resetTestingModule());

  it('treats the only registered flow as active', () => {
    const r = create();
    r.register('a');
    expect(r.isActive('a')).toBe(true);
  });

  it('has no active flow when several are registered and none activated', () => {
    const r = create();
    r.register('a');
    r.register('b');
    expect(r.isActive('a')).toBe(false);
    expect(r.isActive('b')).toBe(false);
  });

  it('the last activated flow wins', () => {
    const r = create();
    r.register('a');
    r.register('b');
    r.activate('a');
    r.activate('b');
    expect(r.isActive('a')).toBe(false);
    expect(r.isActive('b')).toBe(true);
  });

  it('unregistering the active flow clears it', () => {
    const r = create();
    r.register('a');
    r.register('b');
    r.activate('a');
    r.unregister('a');
    expect(r.isActive('a')).toBe(false);
    expect(r.isActive('b')).toBe(true);
  });
});
