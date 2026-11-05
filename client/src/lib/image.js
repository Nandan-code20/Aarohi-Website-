// Prepare a picture the visitor picked for upload. Phone photos are often 3–10 MB, so anything large is scaled
// down in the browser (longest side 2000 px, JPEG) before sending; the server re-encodes it again anyway.
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob);
});

export async function pictureForUpload(file, { maxBytes = 5 * 1024 * 1024, maxSide = 2000 } = {}) {
  if (!file) return null;
  const small = file.size <= 1.5 * 1024 * 1024 && OK_TYPES.includes(file.type);
  if (small) return readAsDataUrl(file);
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close && bmp.close();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (blob && blob.size <= maxBytes) return readAsDataUrl(blob);
  } catch { /* the browser cannot read this picture (e.g. some HEIC files): fall through */ }
  if (OK_TYPES.includes(file.type) && file.size <= maxBytes) return readAsDataUrl(file);
  throw new Error('Please choose a JPEG, PNG or WebP picture up to 5 MB.');
}
