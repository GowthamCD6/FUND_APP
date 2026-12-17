import { Platform, NativeModules, findNodeHandle } from 'react-native';

/**
 * Measures a React Native view's exact coordinates on the physical screen (in dp).
 * Uses Android's View.getLocationOnScreen via DeviceIdentity.measureViewOnScreen
 * so coordinates match across Activities, Stack screens, and edge-to-edge Modals.
 */
export const measureOnScreen = (ref) =>
  new Promise((resolve) => {
    const node = ref?.current;
    if (!node) {
      resolve(null);
      return;
    }

    if (Platform.OS === 'android' && NativeModules.DeviceIdentity?.measureViewOnScreen) {
      const tag = findNodeHandle(node);
      if (tag) {
        NativeModules.DeviceIdentity.measureViewOnScreen(tag)
          .then((rect) => {
            if (rect && rect.width > 0 && rect.height > 0) {
              resolve(rect);
            } else {
              node.measureInWindow((x, y, width, height) => {
                resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
              });
            }
          })
          .catch(() => {
            node.measureInWindow((x, y, width, height) => {
              resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
            });
          });
        return;
      }
    }

    node.measureInWindow((x, y, width, height) => {
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });

export default measureOnScreen;
