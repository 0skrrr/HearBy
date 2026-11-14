import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { downloadBlob } from "../dom.js";
import { t } from "../i18n/language.js";

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const isNativeApp = () => Capacitor.isNativePlatform() || "__TAURI_INTERNALS__" in window;

export async function saveFile(blob, fileName) {
  if (!Capacitor.isNativePlatform()) {
    downloadBlob(blob, fileName);
    return t("save.downloads");
  }
  const { uri } = await Filesystem.writeFile({ path: fileName, data: await blobToBase64(blob), directory: Directory.Cache });
  await Share.share({ title: fileName, files: [uri] });
  return t("save.shared");
}
