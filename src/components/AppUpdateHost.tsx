import { useAppUpdate } from '../hooks/useAppUpdate';
import { AppUpdateModal } from './AppUpdateModal';

export function AppUpdateHost() {
  const { installed, latestRelease, shouldShowPrompt, dismissPrompt } = useAppUpdate({
    autoCheck: true,
  });

  if (!shouldShowPrompt || !latestRelease) {
    return null;
  }

  return (
    <AppUpdateModal
      open={shouldShowPrompt}
      installed={installed}
      release={latestRelease}
      onDismiss={dismissPrompt}
    />
  );
}
