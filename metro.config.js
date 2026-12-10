const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// react-native-svg's fetchData.ts imports Node's `buffer`, which does not
// exist in the React Native runtime. We only use inline SVGs, so a minimal
// shim is sufficient.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  buffer: path.resolve(__dirname, 'src/shims/buffer.js'),
};

module.exports = config;
