import { Redirect } from 'expo-router';

import { HOME_ROUTE } from '@/features/auth/routes';

export default function TabsIndex() {
  return <Redirect href={HOME_ROUTE} />;
}
