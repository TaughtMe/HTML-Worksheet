import { parse, parseFragment, serialize } from 'parse5';
import { FILE_LIMIT } from '../../security-lab/src/import.ts';
import { interactiveManifest } from './interactive-state.ts';

export function normalizeInteractive(source: string, original = new TextEncoder().encode(source), nonce = 'import', bootstrap = '') {
  if (original.length > FILE_LIMIT) throw Error('FILE_SIZE');
  const ast: any = parse(source);
  let count = 0, fontsRemoved = false;
  function walk(node: any, depth: number) {
    if (++count > 20000 || depth > 64 || (node.attrs?.length ?? 0) > 64) throw Error('AST_LIMIT');
    const tag = node.tagName;
    if (tag) {
      if (['base', 'iframe', 'frame', 'frameset', 'object', 'embed'].includes(tag)) throw Error('INTERACTIVE_EMBED');
      const attr = (name: string) => node.attrs.find((item: any) => item.name === name)?.value;
      if (tag === 'meta' && attr('http-equiv') !== undefined) throw Error('INTERACTIVE_POLICY');
      if (tag === 'link') {
        const href = attr('href') ?? '';
        if (/^https:\/\/fonts\.(googleapis|gstatic)\.com(?:\/|$)/.test(href)
          && ['stylesheet', 'preconnect'].includes(attr('rel'))) {
          fontsRemoved = true;
          node.parentNode.childNodes = node.parentNode.childNodes.filter((child: any) => child !== node);
          return;
        }
        throw Error('INTERACTIVE_EXTERNAL');
      }
      for (const item of node.attrs) {
        if (item.name === 'nonce' || item.name === 'srcdoc' || /^on/i.test(item.name)) throw Error('INTERACTIVE_ATTRIBUTE');
        if (['src', 'href', 'data', 'action', 'formaction', 'poster', 'background', 'srcset', 'ping'].includes(item.name)) {
          const value = item.value.trim();
          const fragment = item.name === 'href' && value.startsWith('#');
          const image = tag === 'img' && item.name === 'src' && /^data:image\/(png|jpeg|gif|webp);base64,[a-zA-Z0-9+/=]+$/.test(value);
          if (!fragment && !image) throw Error('INTERACTIVE_EXTERNAL');
        }
        if (item.name === 'style') {
          if (/url\s*\(|@import/i.test(item.value)) throw Error('INTERACTIVE_EXTERNAL');
          item.name = 'data-worksheet-style';
        }
      }
      if (tag === 'script') {
        if (/<\/script/i.test(node.childNodes.map((child: any) => child.value ?? '').join(''))) throw Error('INTERACTIVE_ATTRIBUTE');
        if (attr('type') && !['text/javascript', 'application/javascript', 'application/json'].includes(attr('type'))) throw Error('INTERACTIVE_MODULE');
        node.attrs.push({ name: 'nonce', value: nonce });
      }
      if (tag === 'style') {
        const css = node.childNodes.map((child: any) => child.value ?? '').join('');
        if (/url\s*\(|@import/i.test(css)) throw Error('INTERACTIVE_EXTERNAL');
        node.attrs.push({ name: 'nonce', value: nonce });
      }
    }
    for (const child of [...(node.childNodes ?? [])]) walk(child, depth + 1);
    if (node.content) walk(node.content, depth + 1);
  }
  walk(ast, 1);
  const html = ast.childNodes.find((node: any) => node.tagName === 'html');
  const head = html.childNodes.find((node: any) => node.tagName === 'head');
  // Insert into the parsed head, so source comments/attributes cannot impersonate the insertion point.
  head.childNodes.unshift(...parseFragment(bootstrap).childNodes);
  const content = serialize(ast);
  return { mode: 'interactive-v1' as const, sourceBytes: original.slice(), content,
    manifest: interactiveManifest, fontsRemoved };
}
