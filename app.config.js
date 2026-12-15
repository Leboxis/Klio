const appJson = require('./app.json');

module.exports = () => {
  const projectId = (process.env.EXPO_PROJECT_ID || '').trim();
  const base = appJson.expo;
  const plugins = Array.isArray(base.plugins) ? [...base.plugins] : [];

  if (!plugins.includes('expo-updates')) {
    plugins.push('expo-updates');
  }

  return {
    ...base,
    plugins,
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: projectId
      ? {
          enabled: true,
          url: `https://u.expo.dev/${projectId}`,
          checkAutomatically: 'ON_LOAD',
          fallbackToCacheTimeout: 0,
          requestHeaders: {
            'expo-channel-name': 'production',
          },
        }
      : {
          enabled: false,
        },
    extra: {
      ...(base.extra || {}),
      ...(projectId
        ? {
            eas: {
              projectId,
            },
          }
        : {}),
    },
  };
};
