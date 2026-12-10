const crypto = require('crypto');
const multer = require('multer');

function cleanEnvVal(raw) {
  let s = String(raw || '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function getCloudinaryCredentials() {
  let cloud_name = cleanEnvVal(process.env.CLOUDINARY_CLOUD_NAME);
  let api_key = cleanEnvVal(process.env.CLOUDINARY_API_KEY);
  let api_secret = cleanEnvVal(process.env.CLOUDINARY_API_SECRET);

  const rawUrl = cleanEnvVal(process.env.CLOUDINARY_URL);
  if ((!cloud_name || !api_key || !api_secret) && rawUrl.toLowerCase().startsWith('cloudinary://')) {
    try {
      const parsed = new URL(rawUrl);
      if (!cloud_name && parsed.hostname) cloud_name = parsed.hostname.trim();
      if (!api_key && parsed.username) api_key = decodeURIComponent(parsed.username).trim();
      if (!api_secret && parsed.password) api_secret = decodeURIComponent(parsed.password).trim();
    } catch (e) {}
  }

  return { cloud_name, api_key, api_secret };
}

function hasCloudinaryConfig() {
  const creds = getCloudinaryCredentials();
  return Boolean(creds.cloud_name && creds.api_key && creds.api_secret);
}

function getCloudinaryDiagnostic() {
  const creds = getCloudinaryCredentials();
  return {
    configured: Boolean(creds.cloud_name && creds.api_key && creds.api_secret),
    cloud_name_len: creds.cloud_name.length,
    cloud_name_valid: /^[a-z0-9_-]+$/.test(creds.cloud_name),
    api_key_len: creds.api_key.length,
    api_key_numeric: /^\d+$/.test(creds.api_key),
    api_secret_len: creds.api_secret.length,
    has_cloudinary_url_env: Boolean(process.env.CLOUDINARY_URL)
  };
}

function signCloudinaryParams(params, apiSecret) {
  const toSign = Object.entries(params)
    .filter(([, v]) => v !== null && v !== undefined && String(v) !== '')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`)
    .join('&');
  return crypto.createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

async function uploadBufferToCloudinary(file, folder) {
  const creds = getCloudinaryCredentials();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ folder, timestamp }, creds.api_secret);

  const formData = new FormData();
  const blob = new Blob([file.buffer], { type: file.mimetype || 'image/jpeg' });
  formData.append('file', blob, file.originalname || 'upload.jpg');
  formData.append('api_key', creds.api_key);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloud_name)}/image/upload`;
  const fetchOptions = {
    method: 'POST',
    body: formData
  };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchOptions.signal = AbortSignal.timeout(45000);
  }

  const response = await fetch(endpoint, fetchOptions);
  const rawText = await response.text();
  const cldHeader = response.headers ? (response.headers.get('x-cld-error') || '') : '';
  let parsed = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch (e) {}

  if (!response.ok) {
    const jsonMsg = parsed && parsed.error && parsed.error.message ? String(parsed.error.message).trim() : '';
    const htmlStrip = !parsed && rawText
      ? rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)
      : '';
    const parts = [];
    if (jsonMsg) parts.push(jsonMsg);
    if (cldHeader && !parts.some(p => p.includes(cldHeader))) parts.push(cldHeader);
    if (!jsonMsg && !cldHeader && htmlStrip) parts.push(htmlStrip);
    const detail = parts.join(' | ');

    console.error(`[Upload Cloudinary Error] status=${response.status} folder=${folder} x-cld-error="${cldHeader}" detail="${detail}"`);
    const err = new Error(`Cloudinary (HTTP ${response.status}): ${detail || 'Từ chối truy cập'}`);
    err.http_code = response.status;
    throw err;
  }

  const url = parsed && (parsed.secure_url || parsed.url);
  if (!url) {
    throw new Error('Cloudinary không trả về đường dẫn ảnh');
  }
  return url;
}

function createUploadHandler(folder) {
  const singleMiddleware = memoryUpload.single('image');

  return (req, res, next) => {
    if (!hasCloudinaryConfig()) {
      return res.status(500).json({
        error: 'Máy chủ chưa cấu hình Cloudinary (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)'
      });
    }

    singleMiddleware(req, res, async (err) => {
      if (err) {
        console.error('[Upload Multer Error]', err.code || '', err.message);
        const status = err.name === 'MulterError' ? 400 : 500;
        const msg = err.code === 'LIMIT_FILE_SIZE'
          ? 'Ảnh quá lớn (tối đa 15MB)'
          : (err.message || 'Lỗi nhận file ảnh trên máy chủ');
        return res.status(status).json({ error: msg });
      }

      if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
        return res.status(400).json({ error: 'Không tìm thấy file ảnh' });
      }

      try {
        const secureUrl = await uploadBufferToCloudinary(req.file, folder);
        req.file.path = secureUrl;
        next();
      } catch (cloudErr) {
        const status = cloudErr.http_code && cloudErr.http_code >= 400 && cloudErr.http_code < 600
          ? cloudErr.http_code
          : 500;
        return res.status(status).json({
          error: cloudErr.message || 'Lỗi tải ảnh lên Cloudinary'
        });
      }
    });
  };
}

exports.hasCloudinaryConfig = hasCloudinaryConfig;
exports.getCloudinaryDiagnostic = getCloudinaryDiagnostic;
exports.uploadMiddleware = createUploadHandler('embong-pos');
exports.uploadShiftMiddleware = createUploadHandler('embong-pos/shifts');

exports.uploadImage = (req, res) => {
  if (!req.file || !req.file.path) {
    return res.status(400).json({ error: 'Không tìm thấy file ảnh' });
  }
  res.json({ image_url: req.file.path });
};
