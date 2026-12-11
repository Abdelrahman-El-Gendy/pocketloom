import { composeTarget } from "@pocketloom/codegen-compose";
import { generate, pascal, zip } from "@pocketloom/codegen-core";
import type { Project } from "@pocketloom/ppm";

/** The generated Compose Multiplatform project as a ZIP, ready to open in Android Studio. */
export function projectZip(doc: Project): { filename: string; bytes: Uint8Array } {
  return { filename: `${pascal(doc.name)}.zip`, bytes: zip(generate(composeTarget, doc)) };
}

export function downloadZip(doc: Project): string {
  const { filename, bytes } = projectZip(doc);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}
