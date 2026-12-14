import { useMutation } from '@apollo/client/react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createStore, Provider as JotaiProvider } from 'jotai';
import { type ReactNode } from 'react';

import { useAuth } from '@/auth/hooks/useAuth';
import { useMarkSessionActive } from '@/auth/hooks/useMarkSessionActive';
import { useImpersonationSession } from '@/auth/hooks/useImpersonationSession';
import { isCookieAuthActiveState } from '@/auth/states/isCookieAuthActiveState';
import { clearMetadataStoreStorage } from '@/metadata-store/storage/metadataStoreStorage';

jest.mock('@apollo/client/react', () => ({
  useMutation: jest.fn(),
}));

jest.mock('@/auth/hooks/useAuth', () => ({
  useAuth: jest.fn(),
}));

jest.mock('@/auth/hooks/useMarkSessionActive', () => ({
  useMarkSessionActive: jest.fn(),
}));

jest.mock('@/metadata-store/storage/metadataStoreStorage', () => ({
  clearMetadataStoreStorage: jest.fn(),
}));

const mockGetAuthTokensFromLoginToken = jest.fn();
const mockSignOut = jest.fn();
const mockMarkSessionActive = jest.fn();
const mockStopImpersonation = jest.fn();

const renderSessionHook = (store = createStore()) =>
  renderHook(() => useImpersonationSession(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <JotaiProvider store={store}>{children}</JotaiProvider>
    ),
  });

describe('useImpersonationSession', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');

    jest.mocked(useAuth).mockReturnValue({
      getAuthTokensFromLoginToken: mockGetAuthTokensFromLoginToken,
      signOut: mockSignOut,
    } as unknown as ReturnType<typeof useAuth>);
    jest.mocked(useMarkSessionActive).mockReturnValue(mockMarkSessionActive);
    jest.mocked(useMutation).mockReturnValue([mockStopImpersonation] as never);
    jest.mocked(clearMetadataStoreStorage).mockResolvedValue(undefined);
    mockGetAuthTokensFromLoginToken.mockResolvedValue(undefined);
  });

  it('clears persisted metadata before entering an impersonated session', async () => {
    let resolveMetadataClear: (() => void) | undefined;
    const metadataClearPromise = new Promise<void>((resolve) => {
      resolveMetadataClear = resolve;
    });
    jest
      .mocked(clearMetadataStoreStorage)
      .mockReturnValue(metadataClearPromise);

    const store = createStore();
    store.set(isCookieAuthActiveState.atom, true);
    const { result } = renderSessionHook(store);
    let transitionPromise: Promise<void>;

    act(() => {
      transitionPromise = result.current.startImpersonating(
        'login-token',
        '#impersonated',
      );
    });

    await waitFor(() => {
      expect(clearMetadataStoreStorage).toHaveBeenCalledTimes(1);
    });
    expect(window.location.hash).toBe('');

    await act(async () => {
      resolveMetadataClear?.();
      await transitionPromise;
    });

    expect(window.location.hash).toBe('#impersonated');
    expect(mockGetAuthTokensFromLoginToken).toHaveBeenCalledWith('login-token');
  });

  it('clears persisted metadata before restoring the original session', async () => {
    let resolveMetadataClear: (() => void) | undefined;
    const metadataClearPromise = new Promise<void>((resolve) => {
      resolveMetadataClear = resolve;
    });
    jest
      .mocked(clearMetadataStoreStorage)
      .mockReturnValue(metadataClearPromise);
    mockStopImpersonation.mockResolvedValue({
      data: {
        stopImpersonation: { canRestoreImpersonatorSession: true },
      },
    });
    sessionStorage.setItem(
      'impersonation_original_session',
      JSON.stringify({ returnPath: '#restored' }),
    );

    const { result } = renderSessionHook();
    let transitionPromise: Promise<void>;

    act(() => {
      transitionPromise = result.current.stopImpersonating();
    });

    await waitFor(() => {
      expect(clearMetadataStoreStorage).toHaveBeenCalledTimes(1);
    });
    expect(window.location.hash).toBe('');

    await act(async () => {
      resolveMetadataClear?.();
      await transitionPromise;
    });

    expect(window.location.hash).toBe('#restored');
    expect(mockMarkSessionActive).toHaveBeenCalled();
  });
});
