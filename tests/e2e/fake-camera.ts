import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import QRCode from "qrcode";

/**
 * A video file that shows one QR code, for Chromium's fake camera (`--use-file-for-fake-video-capture`), so the door
 * scanner is tested with a real camera stream and a real picture to read. Uncompressed Y4M, 640x480, a few identical
 * frames: black modules on white, grey chroma. Written to the temp folder; returns its path.
 */
export function qrVideo(text: string, name: string): string {
  const W = 640, H = 480, FRAMES = 3;
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const px = Math.floor(360 / n); // the code fills the middle of the picture, with a wide white margin
  const x0 = Math.floor((W - n * px) / 2), y0 = Math.floor((H - n * px) / 2);
  const luma = Buffer.alloc(W * H, 255);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c)) continue;
      for (let y = y0 + r * px; y < y0 + (r + 1) * px; y++) luma.fill(0, y * W + x0 + c * px, y * W + x0 + (c + 1) * px);
    }
  }
  const chroma = Buffer.alloc((W / 2) * (H / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, chroma]);
  const file = join(tmpdir(), `mashbak-qr-${name}.y4m`);
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...Array<Buffer>(FRAMES).fill(frame)]));
  return file;
}

/** Launch arguments for a Chromium whose camera plays that file and whose permission prompt answers yes. */
export const fakeCameraArgs = (file: string) => ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${file}`];
