import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const androidRoot = join(appRoot, "android");
const manifestPath = join(androidRoot, "app/src/main/AndroidManifest.xml");
const mainActivityPath = join(androidRoot, "app/src/main/java/app/detrio/MainActivity.java");
const builtApkPath = join(androidRoot, "app/build/outputs/apk/debug/app-debug.apk");
const outputDirectory = join(appRoot, "build-android");
const outputApkPath = join(outputDirectory, "hearby-debug.apk");
const requiredPermissions = ["android.permission.CAMERA", "android.permission.RECORD_AUDIO", "android.permission.MODIFY_AUDIO_SETTINGS"];
const androidStudioJava = "/Applications/Android Studio.app/Contents/jbr/Contents/Home";
const defaultSdkPath = join(homedir(), "Library/Android/sdk");
const wrapperPropertiesPath = join(androidRoot, "gradle/wrapper/gradle-wrapper.properties");
const gradleDistributionUrl = "https\\://services.gradle.org/distributions/gradle-9.2.0-bin.zip";
const resourcesRoot = join(androidRoot, "app/src/main/res");
const logoPath = join(appRoot, "src-tauri/icons/icon.png");
const logoBackground = "1D1D11";
const launcherSizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptiveIconScale = 2.25;
const logoShareOfAdaptiveIcon = 0.72;

const run = (command, args, options = {}) => execFileSync(command, args, { cwd: appRoot, stdio: "inherit", ...options });

function addPermissions(manifest) {
  const missing = requiredPermissions.filter((permission) => !manifest.includes(`"${permission}"`));
  const lines = missing.map((permission) => `    <uses-permission android:name="${permission}" />`).join("\n");
  return missing.length ? manifest.replace("</manifest>", `${lines}\n</manifest>`) : manifest;
}

function lockLandscape(manifest) {
  if (manifest.includes("android:screenOrientation")) return manifest;
  return manifest.replace("<activity", '<activity\n            android:screenOrientation="sensorLandscape"');
}

function useGradleThatRunsOnJava25() {
  const properties = readFileSync(wrapperPropertiesPath, "utf8");
  writeFileSync(wrapperPropertiesPath, properties.replace(/^distributionUrl=.*$/m, `distributionUrl=${gradleDistributionUrl}`));
}

function useAppName() {
  const { appName } = JSON.parse(readFileSync(join(appRoot, "capacitor.config.json"), "utf8"));
  const stringsPath = join(resourcesRoot, "values/strings.xml");
  const strings = readFileSync(stringsPath, "utf8")
    .replace(/(<string name="app_name">)[^<]*/, `$1${appName}`)
    .replace(/(<string name="title_activity_main">)[^<]*/, `$1${appName}`);
  writeFileSync(stringsPath, strings);
}

function resizeLogo(size, outputPath, canvasSize = size) {
  run("sips", ["-z", String(size), String(size), logoPath, "--out", outputPath], { stdio: "ignore" });
  if (canvasSize > size) {
    run("sips", ["--padToHeightWidth", String(canvasSize), String(canvasSize), "--padColor", logoBackground, outputPath], { stdio: "ignore" });
  }
}

function useLogoAsLauncherIcon() {
  for (const [density, size] of Object.entries(launcherSizes)) {
    const folder = join(resourcesRoot, `mipmap-${density}`);
    mkdirSync(folder, { recursive: true });
    resizeLogo(size, join(folder, "ic_launcher.png"));
    resizeLogo(size, join(folder, "ic_launcher_round.png"));
    const adaptiveSize = Math.round(size * adaptiveIconScale);
    resizeLogo(Math.round(adaptiveSize * logoShareOfAdaptiveIcon), join(folder, "ic_launcher_foreground.png"), adaptiveSize);
  }
  writeFileSync(
    join(resourcesRoot, "values/ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#${logoBackground}</color>\n</resources>\n`,
  );
}

function pointToSdk() {
  const sdkPath = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || defaultSdkPath;
  writeFileSync(join(androidRoot, "local.properties"), `sdk.dir=${sdkPath}\n`);
}

if (!existsSync(androidRoot)) run("npx", ["cap", "add", "android"]);
run("npx", ["cap", "sync", "android"]);
writeFileSync(manifestPath, lockLandscape(addPermissions(readFileSync(manifestPath, "utf8"))));
copyFileSync(join(appRoot, "android-overrides/MainActivity.java"), mainActivityPath);
useAppName();
useLogoAsLauncherIcon();
pointToSdk();
useGradleThatRunsOnJava25();

const javaHome = process.env.JAVA_HOME || (existsSync(androidStudioJava) ? androidStudioJava : undefined);
run("./gradlew", ["assembleDebug"], { cwd: androidRoot, env: { ...process.env, ...(javaHome ? { JAVA_HOME: javaHome } : {}) } });

mkdirSync(outputDirectory, { recursive: true });
copyFileSync(builtApkPath, outputApkPath);
console.log(`APK ready: ${outputApkPath}`);
