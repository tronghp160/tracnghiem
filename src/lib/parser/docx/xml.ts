// Small helpers over @xmldom/xmldom (works in Node and inside Web Workers, unlike window.DOMParser).
import { DOMParser } from '@xmldom/xmldom';

export type XEl = Element;

export function parseXml(xml: string): Document {
  // xmldom logs recoverable problems to console; silence them (Word files are well-formed anyway).
  const parser = new DOMParser({
    onError: () => undefined,
  });
  return parser.parseFromString(xml, 'text/xml') as unknown as Document;
}

function localNameOf(node: Node): string {
  const el = node as Element;
  return el.localName ?? node.nodeName.split(':').pop() ?? node.nodeName;
}

function stripPrefix(name: string): string {
  const i = name.indexOf(':');
  return i >= 0 ? name.slice(i + 1) : name;
}

/** Direct child elements, optionally filtered by local name ('w:p' and 'p' are equivalent). */
export function children(el: Node | null | undefined, name?: string): XEl[] {
  const out: XEl[] = [];
  if (!el) return out;
  const want = name ? stripPrefix(name) : null;
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType !== 1) continue;
    if (want === null || localNameOf(n) === want) out.push(n as XEl);
  }
  return out;
}

export function first(el: Node | null | undefined, name: string): XEl | null {
  if (!el) return null;
  const want = stripPrefix(name);
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && localNameOf(n) === want) return n as XEl;
  }
  return null;
}

/** Attribute by local name ('w:val' and 'val' are equivalent). */
export function attr(el: XEl | null | undefined, name: string): string | undefined {
  if (!el || !el.attributes) return undefined;
  const want = stripPrefix(name);
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes.item(i);
    if (a && stripPrefix(a.name) === want) return a.value;
  }
  return undefined;
}

export function localName(el: Node): string {
  return localNameOf(el);
}

/** Concatenated text of all descendant text nodes. */
export function textContent(el: Node): string {
  return el.textContent ?? '';
}
