import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.cesa028.skyplan',
  appName: 'Skyplan',
  webDir: 'dist',
  backgroundColor: '#121214',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_skyplan',
      iconColor: '#38bdf8',
    },
  },
}

export default config
