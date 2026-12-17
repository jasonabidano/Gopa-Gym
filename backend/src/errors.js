// Buat error dari request klien. Tinggal throw, sisanya diurus errorHandler
class ClientError extends Error {
  constructor (message, statusCode = 400) {
    super(message)
    this.statusCode = statusCode
  }
}

// Datanya gak ketemu
class NotFoundError extends ClientError {
  constructor (message) {
    super(message, 404)
  }
}

module.exports = { ClientError, NotFoundError }
