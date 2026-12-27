"use client";

// Reads QR codes from the camera. Uses the browser's BarcodeDetector where it can read QR codes
// (Chrome on Android), otherwise the zxing-wasm ponyfill with the WebAssembly served from /vendor.

type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };

export async function createQrDetector(): Promise<Detector | null> {
  const native = (
    globalThis as {
      BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };
    }
  ).BarcodeDetector;
  if (native) {
    try {
      if ((await native.getSupportedFormats()).includes("qr_code")) return new native({ formats: ["qr_code"] });
    } catch {
      // Fall through to the ponyfill.
    }
  }
  try {
    const { BarcodeDetector, setZXingModuleOverrides } = await import("barcode-detector/ponyfill");
    setZXingModuleOverrides({
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? "/vendor/zxing_reader.wasm" : prefix + path,
    });
    return new BarcodeDetector({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

/** The member code from a scan: the raw code, or the last part of a /card/<code> link. */
export function codeFromScan(raw: string): string {
  const value = raw.trim();
  const match = /\/card\/([\w-]+)/.exec(value);
  // The card shows the code in groups of four ("BEdX jlUN 4tvl"); the spaces aren't part of it.
  return match?.[1] ?? value.replace(/\s+/g, "");
}
