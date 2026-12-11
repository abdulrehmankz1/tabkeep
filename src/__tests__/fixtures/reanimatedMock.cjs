const { Text, View } = require('react-native');

const chain = new Proxy(function () {}, { get: () => () => chain });
const pass = (v) => v;

module.exports = {
  __esModule: true,
  default: { View, Text, createAnimatedComponent: (c) => c },
  Easing: { bezier: () => pass, out: () => pass, inOut: () => pass, quad: pass, ease: pass },
  FadeIn: chain,
  FadeInDown: chain,
  FadeInUp: chain,
  FadeOut: chain,
  SlideInDown: chain,
  SlideOutDown: chain,
  LinearTransition: chain,
  useReducedMotion: () => true,
  useSharedValue: (v) => ({ value: v, get: () => v, set: () => undefined }),
  useAnimatedStyle: () => ({}),
  interpolate: pass,
  interpolateColor: (_v, _i, out) => out[0],
  withTiming: pass,
  withSpring: pass,
  withDelay: (_d, v) => v,
  withSequence: (...v) => v[v.length - 1],
  withRepeat: pass,
  cancelAnimation: () => undefined,
};
