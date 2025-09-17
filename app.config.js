const env = process.env.EXPO_PUBLIC_ENV;

export default ({ config }) => {
  const isDev = env === "dev";

  return {
    ...config,
    name: isDev ? "SG BusNow (Dev)" : "SG BusNow",
    slug: "snack-c757a76c-92a2-420e-8cd3-7f22261b55a4",
    version: "1.0.0",
    orientation: "portrait",
    icon: isDev ? "./assets/icon-dev.png" : "./assets/icon2.png",
    userInterfaceStyle: "light",
    newArchEnabled: true,
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#ffffff"
    },
    ios: {
      supportsTablet: true
    },
 android: {
  package: isDev
    ? "com.jesmond23.devbusapp"
    : "com.jesmond23.sgbusnow",
  adaptiveIcon: {
    foregroundImage: isDev ? "./assets/icon-dev.png" : "./assets/icon2.png",
    backgroundColor: "#ffffff"
  },
  googleServicesFile: isDev
    ? "./google-services-dev.json"
    : "./google-services-prod.json",
  edgeToEdgeEnabled: true,
  permissions: [
    "RECEIVE_BOOT_COMPLETED",
    "VIBRATE",
    "WAKE_LOCK",
    "POST_NOTIFICATIONS",
+   "SCHEDULE_EXACT_ALARM"
  ]
},
    web: {
      favicon: "./assets/favicon.png"
    },
    plugins: [
      [
        "expo-notifications",
        {
          icon: isDev ? "./assets/icon-dev.png" : "./assets/icon2.png",
          color: "#ffffff",
        }
      ]
    ],
    extra: {
      eas: {
        projectId: "61ef0dfa-54ef-45a3-9920-7ecffac2873e"
      }
    }
  };
};
