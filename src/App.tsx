import React, { useEffect, useState } from 'react';
import { LaunchMinecraftConfig } from './components/MinecraftModeModal';
import { ShahadPlatformLobby } from './components/ShahadPlatformLobby';
import { MinecraftGame } from './games/minecraft/MinecraftGame';
import {
  initTelegramPlayerProfile,
  parseInitialDeepLink,
  TelegramPlayerProfile,
} from './platform/telegramIntegration';

export function App() {
  const [player] = useState<TelegramPlayerProfile>(() => initTelegramPlayerProfile());
  const [deepLink] = useState(() => parseInitialDeepLink());
  const [activeMinecraftConfig, setActiveMinecraftConfig] =
    useState<LaunchMinecraftConfig | null>(null);

  useEffect(() => {
    if (activeMinecraftConfig) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [activeMinecraftConfig]);

  if (activeMinecraftConfig) {
    return (
      <MinecraftGame
        config={activeMinecraftConfig}
        player={player}
        onExitToLibrary={() => setActiveMinecraftConfig(null)}
      />
    );
  }

  return (
    <ShahadPlatformLobby
      player={player}
      initialRoomCode={deepLink.roomCode}
      onLaunchMinecraft={(cfg) => setActiveMinecraftConfig(cfg)}
    />
  );
}

export default App;
