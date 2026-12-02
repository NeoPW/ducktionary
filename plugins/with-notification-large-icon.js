/**
 * Android: the picture shown on the right of local notifications (the "large icon"). expo-notifications reads
 * it from the `expo.modules.notifications.large_notification_icon` manifest entry, but its own config plugin
 * can't set that yet — so this one copies the image into the app's resources and adds the entry.
 *
 * Usage in app.json: ["./plugins/with-notification-large-icon", { "image": "./assets/images/x.png" }]
 * (a PNG, ~256 px: notification bitmaps travel between processes and must stay small).
 */
const fs = require("node:fs");
const path = require("node:path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const META_KEY = "expo.modules.notifications.large_notification_icon";
const RESOURCE = "notification_large_icon";

module.exports = function withNotificationLargeIcon(config, { image } = {}) {
  if (!image) throw new Error("with-notification-large-icon: the `image` option is required.");

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const source = path.resolve(cfg.modRequest.projectRoot, image);
      const dir = path.join(cfg.modRequest.platformProjectRoot, "app/src/main/res/drawable-nodpi");
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(source, path.join(dir, `${RESOURCE}.png`));
      return cfg;
    },
  ]);

  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, META_KEY, `@drawable/${RESOURCE}`, "resource");
    return cfg;
  });
};
