import { renderHook, act } from '@testing-library/react-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { useImagePicker } from '@/features/chat/application/useImagePicker';

const mockOptimizeImageAdaptive = jest.fn<Promise<{ uploadUri: string }>, [string, unknown]>();
const mockRequestMediaLibraryPermissionsAsync = jest.fn<Promise<{ status: string }>, []>();
const mockLaunchImageLibraryAsync = jest.fn<
  Promise<{ canceled: boolean; assets: { uri: string }[] | null }>,
  []
>();
const mockRequestCameraPermissionsAsync = jest.fn<Promise<{ status: string }>, []>();
const mockLaunchCameraAsync = jest.fn<
  Promise<{ canceled: boolean; assets: { uri: string }[] | null }>,
  []
>();

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: (...args: unknown[]) =>
    mockRequestMediaLibraryPermissionsAsync(),
  launchImageLibraryAsync: (...args: unknown[]) => mockLaunchImageLibraryAsync(),
  requestCameraPermissionsAsync: (...args: unknown[]) => mockRequestCameraPermissionsAsync(),
  launchCameraAsync: (...args: unknown[]) => mockLaunchCameraAsync(),
}));

jest.mock('@/features/chat/application/imageUploadOptimization', () => ({
  optimizeImageAdaptive: (...args: unknown[]) =>
    mockOptimizeImageAdaptive(args[0] as string, args[1]),
}));

describe('useImagePicker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOptimizeImageAdaptive.mockImplementation((uri: string) =>
      Promise.resolve({ uploadUri: uri }),
    );
  });

  it('initialises with null selectedImage', () => {
    const { result } = renderHook(() => useImagePicker());
    expect(result.current.selectedImage).toBeNull();
  });

  it('APP-PHOTO-1 · onPickImage() opens the gallery without asking for access', async () => {
    mockRequestMediaLibraryPermissionsAsync.mockResolvedValue({ status: 'denied' });
    mockLaunchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://photo.jpg' }],
    });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onPickImage();
    });

    expect(mockRequestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
    expect(mockLaunchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(mockOptimizeImageAdaptive).toHaveBeenCalledWith(
      'file://photo.jpg',
      expect.objectContaining({ upload: expect.any(Object) }),
    );
    expect(result.current.selectedImage).toBe('file://photo.jpg');
  });

  it('APP-PHOTO-1 · closing the gallery keeps the photo already chosen', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://photo-a.jpg' }],
    });
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({ canceled: true, assets: null });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onPickImage();
      await result.current.onPickImage();
    });

    expect(mockLaunchImageLibraryAsync).toHaveBeenCalledTimes(2);
    expect(result.current.selectedImage).toBe('file://photo-a.jpg');
  });

  it('onTakePicture() launches native camera and sets selectedImage on capture', async () => {
    mockRequestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockLaunchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://camera-photo.jpg' }],
    });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onTakePicture();
    });

    expect(mockRequestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockLaunchCameraAsync).toHaveBeenCalledTimes(1);
    expect(mockOptimizeImageAdaptive).toHaveBeenCalledWith(
      'file://camera-photo.jpg',
      expect.objectContaining({ upload: expect.any(Object) }),
    );
    expect(result.current.selectedImage).toBe('file://camera-photo.jpg');
  });

  it('falls back to original image URI when optimization fails', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://original.jpg' }],
    });
    mockOptimizeImageAdaptive.mockRejectedValue(new Error('optimize failed'));

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onPickImage();
    });

    expect(result.current.selectedImage).toBe('file://original.jpg');
  });

  it('onTakePicture() does nothing when camera permission denied', async () => {
    mockRequestCameraPermissionsAsync.mockResolvedValue({ status: 'denied' });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onTakePicture();
    });

    expect(mockLaunchCameraAsync).not.toHaveBeenCalled();
    expect(result.current.selectedImage).toBeNull();
  });

  it('closing the camera keeps the photo already chosen', async () => {
    mockRequestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockLaunchCameraAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file://photo-a.jpg' }],
    });
    mockLaunchCameraAsync.mockResolvedValueOnce({ canceled: true, assets: null });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onTakePicture();
      await result.current.onTakePicture();
    });

    expect(mockLaunchCameraAsync).toHaveBeenCalledTimes(2);
    expect(result.current.selectedImage).toBe('file://photo-a.jpg');
  });

  it('onTakePicture() handles camera launch failure gracefully', async () => {
    mockRequestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockLaunchCameraAsync.mockRejectedValue(new Error('Camera unavailable'));

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onTakePicture();
    });

    expect(result.current.selectedImage).toBeNull();
  });

  it('onPickImage() handles gallery launch failure gracefully', async () => {
    mockLaunchImageLibraryAsync.mockRejectedValue(new Error('Gallery unavailable'));

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onPickImage();
    });

    expect(result.current.selectedImage).toBeNull();
  });

  it('clearSelectedImage() resets selectedImage to null', async () => {
    mockRequestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockLaunchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://to-clear.jpg' }],
    });

    const { result } = renderHook(() => useImagePicker());

    await act(async () => {
      await result.current.onTakePicture();
    });
    expect(result.current.selectedImage).toBe('file://to-clear.jpg');

    act(() => {
      result.current.clearSelectedImage();
    });

    expect(result.current.selectedImage).toBeNull();
  });
});
