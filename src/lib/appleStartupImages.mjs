// Screen dimensions in portrait points, followed by the device pixel ratio.
const iphoneScreens = [
  [440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3],
  [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3],
  [360, 780, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3],
  [375, 667, 2], [320, 568, 2],
];

export const startupIconSize = 88;

export const appleStartupImages = iphoneScreens.flatMap(([deviceWidth, deviceHeight, scale]) =>
  ['portrait', 'landscape'].map((orientation) => {
    const [width, height] = (orientation === 'portrait' ? [deviceWidth, deviceHeight] : [deviceHeight, deviceWidth])
      .map((dimension) => dimension * scale);
    return {
      url: `/startup/${width}x${height}.png`,
      media: `(device-width: ${deviceWidth}px) and (device-height: ${deviceHeight}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${orientation})`,
      width,
      height,
      scale,
    };
  }),
);
