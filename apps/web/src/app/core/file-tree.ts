import { normalizeNoteFolder } from './vault-items.service';

export interface FileTreeEntry {
  readonly id: string;
  readonly title: string;
  readonly filename: string;
  readonly folder?: string;
  readonly language?: string;
}

export interface FileTreeNode {
  readonly name: string;
  readonly path: string;
  readonly folders: FileTreeNode[];
  readonly files: readonly FileTreeEntry[];
}

interface MutableNode {
  name: string;
  path: string;
  folders: Map<string, MutableNode>;
  files: FileTreeEntry[];
}

function makeNode(name: string, path: string): MutableNode {
  return { name, path, folders: new Map(), files: [] };
}

function ensureFolder(root: MutableNode, path: string): void {
  let current = root;
  for (const segment of normalizeNoteFolder(path)
    .split('/')
    .filter((part) => part.length > 0)) {
    const nextPath = current.path.length > 0 ? `${current.path}/${segment}` : segment;
    let child = current.folders.get(segment);
    if (child === undefined) {
      child = makeNode(segment, nextPath);
      current.folders.set(segment, child);
    }
    current = child;
  }
}

function finalize(node: MutableNode): FileTreeNode {
  const folders = [...node.folders.values()]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map(finalize);
  const files = [...node.files].sort((left, right) =>
    (left.filename ?? '').localeCompare(right.filename ?? ''),
  );
  return { name: node.name, path: node.path, folders, files };
}

export function buildFileTree(
  entries: readonly FileTreeEntry[],
  extraFolders: readonly string[] = [],
): FileTreeNode {
  const root = makeNode('All files', '');
  for (const folder of extraFolders) ensureFolder(root, folder);
  for (const entry of entries) {
    const folder = normalizeNoteFolder(entry.folder);
    ensureFolder(root, folder);
    let current = root;
    for (const segment of folder.split('/').filter((part) => part.length > 0)) {
      const child = current.folders.get(segment);
      if (child !== undefined) current = child;
    }
    current.files.push(entry);
  }
  return finalize(root);
}

export function filterFileTree(
  node: FileTreeNode,
  matches: (entry: FileTreeEntry) => boolean,
): FileTreeNode | null {
  const folders = node.folders
    .map((folder) => filterFileTree(folder, matches))
    .filter((folder): folder is FileTreeNode => folder !== null);
  const files = node.files.filter(matches);
  if (node.path.length > 0 && folders.length === 0 && files.length === 0) return null;
  return { name: node.name, path: node.path, folders, files };
}

export function fileTypeBadge(filename: string): string {
  const trimmed = filename.trim();
  const dot = trimmed.lastIndexOf('.');
  if (dot <= 0 || dot === trimmed.length - 1) return 'TXT';
  return trimmed
    .slice(dot + 1)
    .toUpperCase()
    .slice(0, 5);
}
