const KB = 1024;
const MB = KB * 1024;

/** A file size for people: "800 B", "640 KB", "2.1 MB", "40 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / KB)} KB`;
  return `${(bytes / MB).toFixed(1).replace(/\.0$/, '')} MB`;
}
