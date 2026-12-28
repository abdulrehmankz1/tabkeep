const { withAndroidManifest } = require('expo/config-plugins');

const PACKAGES = ['com.whatsapp', 'com.whatsapp.w4b'];

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    manifest.queries = manifest.queries ?? [];
    const declared = manifest.queries.flatMap((q) => q.package ?? []).map((p) => p.$['android:name']);
    const missing = PACKAGES.filter((name) => !declared.includes(name));
    if (missing.length > 0) {
      manifest.queries.push({ package: missing.map((name) => ({ $: { 'android:name': name } })) });
    }
    return mod;
  });
