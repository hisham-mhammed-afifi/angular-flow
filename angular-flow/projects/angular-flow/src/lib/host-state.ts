import { RendererStyleFlags2, type Renderer2 } from '@angular/core';

/**
 * The attributes, classes and styles of a wrapper's host element.
 *
 * Host bindings of a component run whenever the view that contains the component is checked. The node and edge
 * wrappers sit in a `@for`, so with one moving node every wrapper's host bindings would run on every frame. Applying
 * the host state from an effect instead means only the wrappers whose state changed touch the DOM.
 */
export interface HostState {
  className: string;
  /** `null` removes the attribute. */
  attrs: Record<string, string | null>;
  /** `null` removes the style. */
  styles: Record<string, string | null>;
}

/** Writes what differs between `prev` and `next` to the element. */
export function applyHostState(renderer: Renderer2, element: unknown, prev: HostState | null, next: HostState): void {
  if (!prev || prev.className !== next.className) renderer.setAttribute(element, 'class', next.className);

  for (const [name, value] of Object.entries(next.attrs)) {
    if (prev && prev.attrs[name] === value) continue;
    if (value === null) {
      if (prev && prev.attrs[name] !== undefined && prev.attrs[name] !== null) renderer.removeAttribute(element, name);
    } else {
      renderer.setAttribute(element, name, value);
    }
  }
  if (prev) {
    for (const name of Object.keys(prev.attrs)) {
      if (!(name in next.attrs) && prev.attrs[name] !== null) renderer.removeAttribute(element, name);
    }
  }

  for (const [name, value] of Object.entries(next.styles)) {
    if (prev && prev.styles[name] === value) continue;
    if (value === null) {
      if (prev && prev.styles[name] !== undefined && prev.styles[name] !== null) removeStyle(renderer, element, name);
    } else {
      renderer.setStyle(element, name, value, styleFlags(name));
    }
  }
  if (prev) {
    for (const name of Object.keys(prev.styles)) {
      if (!(name in next.styles) && prev.styles[name] !== null) removeStyle(renderer, element, name);
    }
  }
}

function styleFlags(name: string): RendererStyleFlags2 | undefined {
  return name.includes('-') ? RendererStyleFlags2.DashCase : undefined;
}

function removeStyle(renderer: Renderer2, element: unknown, name: string): void {
  renderer.removeStyle(element, name, styleFlags(name));
}

/** The entries of a node or edge `style` object as host styles. Numbers are used as they are, e.g. `opacity: 0.5`. */
export function styleEntries(style: Record<string, string | number> | undefined | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!style) return result;
  for (const [name, value] of Object.entries(style)) {
    if (value === null || value === undefined || value === '') continue;
    result[name] = String(value);
  }
  return result;
}
