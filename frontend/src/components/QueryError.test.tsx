import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { onlineManager } from '@tanstack/react-query';
import QueryError from './QueryError';

afterEach(() => { onlineManager.setOnline(true); });

describe('QueryError', () => {
  it('shows a plain message and retries', () => {
    const onRetry = vi.fn();
    render(<QueryError error={{ code: 'PGRST000', message: 'connection refused' }} onRetry={onRetry} what="tags" />);
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load tags. Something went wrong on our side.");
    expect(screen.getByRole('alert')).not.toHaveTextContent('connection refused');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows the permission state with Go back', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<QueryError kind="permission" error={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access');
    expect(screen.getByRole('alert')).toHaveTextContent('Ask the owner to share it with you.');
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('shows the offline state when the browser is offline', () => {
    onlineManager.setOnline(false);
    render(<QueryError error={null} onRetry={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('You’re offline');
    expect(screen.getByRole('alert')).toHaveTextContent('Showing what’s saved on this device.');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('uses Reload for a conflict', () => {
    const onRetry = vi.fn();
    render(<QueryError kind="conflict" error={null} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Changed somewhere else');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
