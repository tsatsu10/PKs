import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import Highlight from './Highlight';

describe('Highlight', () => {
  it('turns <b> tokens into one mark', () => {
    const { container } = render(<Highlight text="a <b>rank</b> b" />);
    const marks = container.querySelectorAll('mark');
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe('rank');
    expect(container.textContent).toBe('a rank b');
  });

  it('keeps other markup as literal text', () => {
    const { container } = render(<Highlight text="<script>x</script>" />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toBe('<script>x</script>');
  });

  it('keeps an unclosed <b> as text', () => {
    const { container } = render(<Highlight text="<b>unclosed" />);
    expect(container.querySelector('mark')).toBeNull();
    expect(container.textContent).toBe('<b>unclosed');
  });
});
