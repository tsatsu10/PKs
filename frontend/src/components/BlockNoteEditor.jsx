import { useRef, useEffect, useCallback, useMemo, memo, useState } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import BlockNoteMantineProvider from './BlockNoteMantineProvider';
import { useTheme } from '../context/ThemeContext';
import './BlockNoteEditor.css';
import { createPasteHandler } from './blockNotePaste';

/**
 * Block-based editor (Notion-style) with slash commands.
 * Accepts value (markdown) for initial load and onChange(markdown) on content change.
 * Loads from value only on mount; does not overwrite while user types.
 * @param {{ value?: string, initialValue?: string, onChange: (markdown: string) => void, minHeight?: number, id?: string, 'aria-label'?: string }} props
 */
function BlockNoteEditor({
  value,
  initialValue,
  onChange,
  minHeight = 200,
  id,
  'aria-label': ariaLabel,
}) {
  const contentForLoad = initialValue !== undefined ? initialValue : (value ?? '');
  const initialValueRef = useRef(contentForLoad);
  const isInitializingRef = useRef(true);
  const editorOptions = useMemo(() => ({ pasteHandler: createPasteHandler() }), []);

  const editor = useCreateBlockNote(editorOptions);
  const { resolvedTheme } = useTheme();
  const onChangeRef = useRef(onChange);
  const [initialContentReady, setInitialContentReady] = useState(false);

  useEffect(() => {
    initialValueRef.current = contentForLoad;
  }, [contentForLoad]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      const md = (initialValueRef.current ?? '').trim();
      try {
        const blocks = md
          ? await editor.tryParseMarkdownToBlocks(md)
          : [{ type: 'paragraph', content: [] }];
        if (mounted) {
          editor.replaceBlocks(editor.document, blocks);
        }
      } catch {
        // Keep the raw text visible rather than an empty editor, so an edit can't wipe it.
        if (mounted) {
          editor.replaceBlocks(editor.document, [{ type: 'paragraph', content: md }]);
        }
      }
      if (mounted) {
        isInitializingRef.current = false;
        setInitialContentReady(true);
      }
    }
    load();
    return () => { mounted = false; };
  }, [editor]);

  const handleChange = useCallback(async () => {
    if (isInitializingRef.current) return;
    try {
      const md = await editor.blocksToMarkdownLossy(editor.document);
      const trimmed = (md ?? '').trim();
      onChangeRef.current?.(trimmed === '' ? '' : md);
    } catch {
      // Conversion failed: leave the last good value in place instead of reporting empty content.
    }
  }, [editor]);

  return (
    <BlockNoteMantineProvider>
    <div
      className="blocknote-editor-wrapper"
      data-mantine-color-scheme={resolvedTheme}
      data-color-scheme={resolvedTheme}
      style={{ minHeight: `${minHeight}px` }}
      aria-label={ariaLabel}
    >
      {initialContentReady ? (
        <BlockNoteView
          id={id}
          editor={editor}
          onChange={handleChange}
          theme={resolvedTheme}
          formattingToolbar={true}
          slashMenu={true}
        />
      ) : (
        <div style={{ minHeight: `${minHeight}px` }} className="blocknote-editor-placeholder" aria-hidden="true" />
      )}
    </div>
    </BlockNoteMantineProvider>
  );
}

export default memo(BlockNoteEditor);
