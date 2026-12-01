import { useEffect } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import BlockNoteMantineProvider from './BlockNoteMantineProvider';
import { useTheme } from '../context/ThemeContext';
import './BlockNoteEditor.css';
import { sanitizeBlocks } from '../lib/safeBlocks';
import { CONTENT_NAME } from './blockNoteName';

/**
 * Read-only BlockNote view for rendering markdown as blocks.
 * Matches the editor's block rendering (todos, callouts, etc.).
 */
export default function BlockNoteViewer({ content, className = '' }) {
  const editor = useCreateBlockNote({ domAttributes: CONTENT_NAME });
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    let mounted = true;
    const md = (content ?? '').trim();
    if (!md) return;
    async function load() {
      try {
        const blocks = await editor.tryParseMarkdownToBlocks(md);
        if (mounted) {
          // Stored Markdown can carry ![x](javascript:…) too.
          editor.replaceBlocks(editor.document, sanitizeBlocks(blocks));
        }
      } catch {
        if (mounted) {
          editor.replaceBlocks(editor.document, [{ type: 'paragraph', content: md }]);
        }
      }
    }
    load();
    return () => { mounted = false; };
  }, [editor, content]);

  if (!content || content.trim() === '') return null;

  return (
    <BlockNoteMantineProvider>
    <div
      className={`blocknote-viewer-wrapper ${className}`.trim()}
      data-mantine-color-scheme={resolvedTheme}
      data-color-scheme={resolvedTheme}
    >
      <BlockNoteView
        editor={editor}
        editable={false}
        theme={resolvedTheme}
        formattingToolbar={false}
        slashMenu={false}
      />
    </div>
    </BlockNoteMantineProvider>
  );
}
