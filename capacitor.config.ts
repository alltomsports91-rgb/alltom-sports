import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAP_SERVER_URL || "http://141.32.216.100:3000";

const config: CapacitorConfig = {
  appId: "com.fanzone.sports",
  appName: "Allt Om Sports",
  webDir: "capacitor-www",
  server: {
    url: serverUrl,
    cleartext: true,
    androidScheme: "http",
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
