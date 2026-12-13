import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('../../../data/exports', () => ({ recordExport: vi.fn(async () => {}) }));
vi.mock('../../../lib/download', () => ({ downloadBlob: vi.fn(), printHtml: vi.fn(() => true) }));
vi.mock('../../../lib/webhooks', () => ({ deliverWebhookEvent: vi.fn() }));
vi.mock('../../../components/ui/Toaster', () => ({ useToast: () => ({ addToast: vi.fn() }) }));

import { useObjectExport } from './useObjectExport';
import { recordExport } from '../../../data/exports';
import { downloadBlob, printHtml } from '../../../lib/download';
import type { ObjectRow } from '../types';

const object = { id: 'o1', title: 'First', content: 'body', summary: null, key_points: [], type: 'note' } as unknown as ObjectRow;
const setup = () => renderHook(() => useObjectExport({
  object, userId: 'u1', objectDomains: [], objectTags: [], outgoingLinks: [], incomingLinks: [], setError: vi.fn(),
}));

describe('useObjectExport', () => {
  beforeEach(() => vi.clearAllMocks());

  it('records the export after a download', async () => {
    const { result } = setup();
    await act(() => result.current.run({ format: 'md' }));
    expect(downloadBlob).toHaveBeenCalledTimes(1);
    expect(recordExport).toHaveBeenCalledWith(['o1'], 'md');
  });

  it('records a pdf export once the print dialog opened', async () => {
    const { result } = setup();
    await act(() => result.current.run({ format: 'pdf' }));
    expect(printHtml).toHaveBeenCalledTimes(1);
    expect(recordExport).toHaveBeenCalledWith(['o1'], 'pdf');
  });

  it('records nothing when the print window is blocked', async () => {
    vi.mocked(printHtml).mockReturnValueOnce(false);
    const { result } = setup();
    await act(() => result.current.run({ format: 'pdf' }));
    expect(recordExport).not.toHaveBeenCalled();
  });
});
