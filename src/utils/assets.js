import api, { API_ORIGIN } from './api';

/**
 * Vehicle image reference from the API -> URL the browser can load.
 * Local storage gives "/uploads/vehicles/x.jpg"; Cloudinary gives a full https URL.
 */
export const assetUrl = (path) => {
  if (!path) return '';
  return /^https?:\/\//.test(path) ? path : `${API_ORIGIN}${path}`;
};

/**
 * Local SVG placeholder (the old via.placeholder.com service is offline, which left broken images).
 */
export function placeholderImage(label = 'ShareRide', width = 800, height = 450) {
  const text = String(label).replace(/[<>&"]/g, '').slice(0, 24);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="100%" height="100%" fill="#1e293b"/>
<text x="50%" y="50%" fill="#f97316" font-family="sans-serif" font-size="${Math.round(height / 9)}" font-weight="700" text-anchor="middle" dominant-baseline="middle">${text}</text>
</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export const vehicleImage = (vehicle, index = 0) =>
  vehicle?.images?.[index] ? assetUrl(vehicle.images[index]) : placeholderImage(vehicle?.brand || 'Vehicle');

/**
 * Private documents (DL / RC): the API checks who is asking and returns a link that
 * expires after 5 minutes, which we open in a new tab.
 */
export async function openDocument(storedPath) {
  // Open the tab synchronously (inside the click) so pop-up blockers allow it.
  const tab = window.open('', '_blank');
  try {
    const { data } = await api.get(`/files/${storedPath}`);
    const url = /^https?:\/\//.test(data.url) ? data.url : `${API_ORIGIN}${data.url}`;
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
}

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png'];
export const ACCEPTED_DOC_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
// Hosting platforms such as Vercel reject request bodies over 4.5 MB. Photos are shrunk in the
// browser (below), so the only large files left are PDFs, which are capped at 2 MB.
export const MAX_PDF_BYTES = 2 * 1024 * 1024;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Client-side pre-check (the server re-validates). Returns an error string or null. */
export function checkFile(file, allowedTypes) {
  if (!allowedTypes.includes(file.type)) return `${file.name}: unsupported file type`;
  if (file.type === 'application/pdf' && file.size > MAX_PDF_BYTES) return `${file.name}: PDFs must be under 2 MB`;
  if (file.size > MAX_FILE_BYTES * 4) return `${file.name}: file is too large`;
  return null;
}

/**
 * Downscale a JPEG/PNG to at most `maxDim` pixels on its longest side and re-encode it as JPEG.
 * A 6 MB phone photo typically becomes 200-400 KB, so five photos fit in one upload request.
 * PDFs and anything that fails to decode are returned unchanged.
 */
export function shrinkImage(file, maxDim = 1600, quality = 0.82) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return Promise.resolve(file);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // PNG transparency -> white, since JPEG has no alpha
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob || blob.size >= file.size) return resolve(file); // keep the original if it was already small
        const name = file.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg';
        return resolve(new File([blob], name, { type: 'image/jpeg' }));
      }, 'image/jpeg', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}
