import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { axeViolations, axeWcagViolations } from '../test/axe';
import BlockNoteEditor from './BlockNoteEditor';

// Real BlockNote: TipTap gives the contenteditable role="textbox", so the name must sit on it,
// not on a role-less wrapper (where aria-label is prohibited).
const RULES = ['aria-input-field-name', 'aria-prohibited-attr', 'aria-allowed-attr', 'aria-valid-attr-value'];

describe('BlockNoteEditor accessible name', () => {
  it.each(['Content', 'Summary'])('names the textbox %s with no prohibited attributes', async (label) => {
    const { container } = render(<BlockNoteEditor value="Hello" onChange={() => {}} aria-label={label} />);
    await act(async () => {});
    expect(await screen.findByRole('textbox', { name: label })).toBeInTheDocument();
    expect(await axeViolations(container, RULES)).toEqual([]);
    expect(await axeWcagViolations(container)).toEqual([]);
  });
});
