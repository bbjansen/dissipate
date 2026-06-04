import { apiClient, ApiError } from './api.client';

describe('apiClient', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });

  it('returns parsed JSON on 2xx', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ id: '1', name: 'Test' }),
      text: async () => JSON.stringify({ id: '1', name: 'Test' }),
    });
    const result = await apiClient<{ id: string; name: string }>('/campaigns');
    expect(result).toEqual({ id: '1', name: 'Test' });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/campaigns'),
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('throws ApiError with status on non-2xx', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' }),
    });
    await expect(apiClient('/me')).rejects.toThrow(ApiError);
    await expect(apiClient('/me')).rejects.toMatchObject({ status: 401 });
  });

  it('includes JSON body and Content-Type on POST', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({}),
      text: async () => '{}',
    });
    await apiClient('/campaigns/abc/confirm', {
      method: 'POST',
      body: { confidence_annotation: 0.9 },
    });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ confidence_annotation: 0.9 }),
      })
    );
  });
});
