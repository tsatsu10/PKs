import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { axeViolations } from '../../test/axe';
import Editor from './Editor';
import ContentView from './ContentView';

// Real BlockNote (not mocked): TipTap gives its contenteditable role="textbox", which strict axe
// (aria-input-field-name) fails unless it has a name.
const JSON_DOC = [{ type: 'paragraph', content: [{ type: 'text', text: 'Body text', styles: {} }], children: [] }];

const inputNameViolations = (container: Element) => axeViolations(container, ['aria-input-field-name']);

describe('object content is named for assistive tech', () => {
  it('the editor is a textbox named Content', async () => {
    const { container } = render(<Editor initialJson={JSON_DOC} initialMarkdown="" onChange={() => {}} />);
    await act(async () => {});
    expect(await screen.findByRole('textbox', { name: 'Content' })).toBeInTheDocument();
    expect(await inputNameViolations(container)).toEqual([]);
  });

  it('the read-only view from JSON is named Content', async () => {
    const { container } = render(<ContentView json={JSON_DOC} markdown="" />);
    expect(screen.getByRole('textbox', { name: 'Content' })).toBeInTheDocument();
    expect(await inputNameViolations(container)).toEqual([]);
  });

  it('the read-only view from Markdown is named Content', async () => {
    const { container } = render(<ContentView json={null} markdown="Some **markdown**" />);
    await act(async () => {});
    expect(await screen.findByRole('textbox', { name: 'Content' })).toBeInTheDocument();
    expect(await inputNameViolations(container)).toEqual([]);
  });
});
