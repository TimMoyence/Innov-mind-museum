import { router } from 'expo-router';

export const goBack = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};
