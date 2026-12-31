import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { useAuth } from '@/features/auth/application/AuthContext';
import { HOME_ROUTE } from '@/features/auth/routes';

export default function Index() {
  const { isLoading } = useAuth();

  if (isLoading) {
    return <View />;
  }

  return <Redirect href={HOME_ROUTE} />;
}
