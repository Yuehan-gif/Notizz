import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.notizz.local',
  appName: 'Notizz',
  webDir: 'out',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_notizz',
      iconColor: '#8b5cf6',
    },
  },
};

export default config;
