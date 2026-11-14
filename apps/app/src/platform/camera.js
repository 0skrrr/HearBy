import { isNativeApp } from "./saveFile.js";

const ignoreFailure = () => {};

const leavePictureInPicture = () => {
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => null);
};

export function createCamera(video) {
  video.disablePictureInPicture = true;
  video.addEventListener("enterpictureinpicture", leavePictureInPicture);
  const camera = { stream: null, facingMode: "environment", hasSeveralCameras: false, isMirrored: false };

  camera.start = async () => {
    camera.stop();
    camera.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: camera.facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    leavePictureInPicture();
    video.srcObject = camera.stream;
    await video.play().catch(ignoreFailure);
    const reportedFacing = camera.stream.getVideoTracks()[0]?.getSettings().facingMode;
    camera.isMirrored = reportedFacing !== "environment";
    const devices = await navigator.mediaDevices.enumerateDevices();
    camera.hasSeveralCameras = devices.filter((device) => device.kind === "videoinput").length > 1;
  };

  camera.flip = () => {
    camera.facingMode = camera.facingMode === "environment" ? "user" : "environment";
    return camera.start();
  };

  camera.stop = () => {
    leavePictureInPicture();
    if (camera.stream) for (const track of camera.stream.getTracks()) track.stop();
    camera.stream = null;
    video.srcObject = null;
  };

  return camera;
}

export async function enterLandscapeFullscreen() {
  if (isNativeApp()) return;
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(ignoreFailure);
  }
  if (screen.orientation?.lock) await screen.orientation.lock("landscape").catch(ignoreFailure);
}

export function isTouchDevice() {
  return matchMedia("(pointer: coarse)").matches;
}
