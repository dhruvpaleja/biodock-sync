// Same rules as biodock_sync/validate.py (docs.biodock.ai/public-api/limitations, /resources/files).
export const ACCEPTED = ["png", "jpg", "jpeg", "tif", "tiff", "svs", "ndpi", "vms", "vmu", "scn", "svslide", "bif"];
export const MAX_BYTES = 5 * 1024 ** 3;
const NAME_OK = /^[A-Za-z0-9 _.\-]+$/;

export function suggestName(name) {
  const i = name.lastIndexOf(".");
  let stem = i > 0 ? name.slice(0, i) : name;
  const ext = i > 0 ? name.slice(i + 1) : "";
  stem = stem.replace(/[^A-Za-z0-9 _.\-]+/g, "_").replace(/^[ .]+|[ .]+$/g, "") || "file";
  return ext ? `${stem}.${ext.toLowerCase()}` : stem;
}

export function checkFile(name, size = 0) {
  const ext = name.includes(".") ? name.split(".").pop() : "";
  if (!ACCEPTED.includes(ext.toLowerCase()))
    return { reason: ext ? `'.${ext}' isn't a format the API accepts` : "no file extension", fix: "Upload it through the app instead." };
  if (ext !== ext.toLowerCase())
    return { reason: `the extension must be lower case ('.${ext}')`, fix: `Rename to '${suggestName(name)}'.` };
  if (!NAME_OK.test(name))
    return { reason: "the name has characters the API rejects", fix: `Rename to '${suggestName(name)}'.` };
  if (size > MAX_BYTES)
    return { reason: `${(size / 1024 ** 3).toFixed(1)} GB is over the 5 GB API limit`, fix: "Upload it through the app." };
  return null;
}
