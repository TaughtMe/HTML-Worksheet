import type { ContainerView, SectionSnapshot } from '../types.ts';

export function chronological(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) {
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

// Old folders and newly appended chapters follow the explicitly ordered prefix.
export function chapterOrder(a: ContainerView, b: ContainerView) {
  return (a.chapterOrder ?? 256) - (b.chapterOrder ?? 256) || chronological(a, b);
}

export function notebookOf(items: ContainerView[], id: string | null) {
  let current = items.find(item => item.id === id);
  while (current && current.kind !== 'notebook') {
    const parent = current.parentId;
    current = items.find(item => item.id === parent);
  }
  return current;
}

// A split is tied to the exact visible membership, including concurrent additions.
export function sectionSignature(data: SectionSnapshot, section: string) {
  const source = data.containers.find(item => item.id === section);
  if (!source) return null;
  const parent = source.kind === 'notebook' ? source.id : source.parentId;
  return JSON.stringify([
    notebookOf(data.containers, section)?.id, parent,
    data.containers.filter(c => c.id === parent || c.parentId === parent)
      .sort(chapterOrder).map(c => [c.id, c.metadataRevision, c.chapterOrder]),
    data.worksheets.filter(w => w.containerId === section)
      .sort(chronological).map(w => [w.id, w.metadataRevision, w.headRevision])
  ]);
}
