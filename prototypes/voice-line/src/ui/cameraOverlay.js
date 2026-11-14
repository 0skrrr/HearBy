import { byId, setPressed } from "./dom.js";

const TOOLBAR_IDLE_MS = 3000;
const CAMERA_BLOCKED_TEXT =
  "The camera is blocked. Allow camera access, and on a phone open this page over HTTPS (see the README).";

const ignoreFailure = () => {};

export function createCameraOverlay({ onLayoutChange, startMicrophone, ensureListening }) {
  const view = byId("camera-view");
  const video = byId("camera-video");
  const graphSlot = byId("camera-graph-slot");
  const toolbar = byId("camera-toolbar");
  const flipButton = byId("camera-flip-button");
  const note = byId("camera-note");
  const stage = document.querySelector(".stage");
  const stageHome = stage.parentElement;
  const stageHomeNextSibling = stage.nextSibling;
  const overlay = { isOpen: false };
  let stream = null;
  let facingMode = "environment";
  let idleTimer = 0;

  const stopStream = () => {
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    video.srcObject = null;
  };

  const startStream = async () => {
    stopStream();
    note.textContent = "";
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch (error) {
      note.textContent = CAMERA_BLOCKED_TEXT;
      return;
    }
    video.srcObject = stream;
    await video.play().catch(ignoreFailure);
    const reportedFacing = stream.getVideoTracks()[0]?.getSettings().facingMode;
    view.classList.toggle("mirrored", reportedFacing !== "environment");
    const devices = await navigator.mediaDevices.enumerateDevices();
    flipButton.hidden = devices.filter((device) => device.kind === "videoinput").length < 2;
  };

  const enterLandscapeFullscreen = async () => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(ignoreFailure);
    }
    if (screen.orientation?.lock) await screen.orientation.lock("landscape").catch(ignoreFailure);
  };

  const leaveFullscreen = () => {
    if (screen.orientation?.unlock) screen.orientation.unlock();
    if (document.fullscreenElement) document.exitFullscreen().catch(ignoreFailure);
  };

  const wakeToolbar = () => {
    toolbar.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => toolbar.classList.add("idle"), TOOLBAR_IDLE_MS);
  };

  overlay.open = async () => {
    if (overlay.isOpen) return;
    overlay.isOpen = true;
    document.body.classList.add("camera-mode");
    view.hidden = false;
    graphSlot.append(stage);
    onLayoutChange();
    wakeToolbar();
    await Promise.all([enterLandscapeFullscreen(), startStream(), ensureListening()]);
    onLayoutChange();
  };

  overlay.close = () => {
    if (!overlay.isOpen) return;
    overlay.isOpen = false;
    stopStream();
    leaveFullscreen();
    clearTimeout(idleTimer);
    stageHome.insertBefore(stage, stageHomeNextSibling);
    view.hidden = true;
    document.body.classList.remove("camera-mode");
    onLayoutChange();
  };

  overlay.setMicrophonePressed = (isPressed) => setPressed(byId("camera-microphone-button"), isPressed);

  byId("camera-button").addEventListener("click", overlay.open);
  byId("camera-exit-button").addEventListener("click", overlay.close);
  byId("camera-microphone-button").addEventListener("click", startMicrophone);
  flipButton.addEventListener("click", () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    startStream();
  });
  view.addEventListener("pointerdown", wakeToolbar);
  view.addEventListener("pointermove", wakeToolbar);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlay.isOpen && !document.fullscreenElement) overlay.close();
  });

  return overlay;
}
