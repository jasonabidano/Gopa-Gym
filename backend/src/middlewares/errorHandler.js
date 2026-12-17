const { ClientError } = require('../errors')

// Pesan buat error dari express.json()
const bodyParserMessages = {
  'entity.parse.failed': 'Body JSON tidak valid',
  'entity.too.large': 'Ukuran body terlalu besar',
}

// Jangan hapus next, Express butuh 4 parameter biar dianggap error handler
const errorHandler = (err, req, res, next) => {
  if (err instanceof ClientError) {
    return res.status(err.statusCode).json({ status: 'fail', message: err.message })
  }

  if (bodyParserMessages[err.type]) {
    return res.status(err.status).json({ status: 'fail', message: bodyParserMessages[err.type] })
  }

  // Error gak terduga, cukup di-log aja, jangan dikirim ke klien
  console.error(err)
  return res.status(500).json({ status: 'error', message: 'Terjadi kesalahan pada server' })
}

module.exports = errorHandler
