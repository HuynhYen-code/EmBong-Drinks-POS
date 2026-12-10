const cloudinary = require('cloudinary').v2;
const multer = require('multer');

function getCloudinaryCredentials() {
  return {
    cloud_name: String(process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    api_key: String(process.env.CLOUDINARY_API_KEY || '').trim(),
    api_secret: String(process.env.CLOUDINARY_API_SECRET || '').trim()
  };
}

function hasCloudinaryConfig() {
  const creds = getCloudinaryCredentials();
  return Boolean(creds.cloud_name && creds.api_key && creds.api_secret);
}

function ensureCloudinaryConfigured() {
  const creds = getCloudinaryCredentials();
  cloudinary.config(creds);
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

function uploadBufferToCloudinary(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) {
        const message = err.message || (err.error && err.error.message) || 'Lỗi tải ảnh lên Cloudinary';
        const wrapped = new Error(message);
        if (err.http_code) wrapped.http_code = err.http_code;
        return reject(wrapped);
      }
      if (!result || (!result.secure_url && !result.url)) {
        return reject(new Error('Cloudinary không trả về đường dẫn ảnh'));
      }
      resolve(result.secure_url || result.url);
    });
    stream.end(buffer);
  });
}

function createUploadHandler(folder, extraOptions = {}) {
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
        ensureCloudinaryConfigured();
        const secureUrl = await uploadBufferToCloudinary(req.file.buffer, {
          folder,
          resource_type: 'image',
          ...extraOptions
        });
        req.file.path = secureUrl;
        next();
      } catch (cloudErr) {
        console.error('[Upload Cloudinary Error] folder=' + folder, cloudErr.http_code || '', cloudErr.message);
        const status = cloudErr.http_code && cloudErr.http_code >= 400 && cloudErr.http_code < 600
          ? cloudErr.http_code
          : 500;
        return res.status(status).json({
          error: `Cloudinary: ${cloudErr.message || 'Lỗi tải ảnh lên Cloudinary'}`
        });
      }
    });
  };
}

exports.hasCloudinaryConfig = hasCloudinaryConfig;
exports.uploadMiddleware = createUploadHandler('embong-pos');
exports.uploadShiftMiddleware = createUploadHandler('embong-pos/shifts', { format: 'jpg' });

exports.uploadImage = (req, res) => {
  if (!req.file || !req.file.path) {
    return res.status(400).json({ error: 'Không tìm thấy file ảnh' });
  }
  res.json({ image_url: req.file.path });
};
