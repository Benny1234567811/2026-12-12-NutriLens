const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Enable package.json exports resolution (needed by @supabase/supabase-js subpaths)
config.resolver.unstable_enablePackageExports = true;

config.symbolicator = {
  customizeFrame: (frame) => {
    const file = frame?.file ?? '';
    if (file.includes('InternalBytecode')) {
      return { ...frame, collapse: true };
    }
    return frame;
  },
};

module.exports = withNativeWind(config, { input: './global.css' });
