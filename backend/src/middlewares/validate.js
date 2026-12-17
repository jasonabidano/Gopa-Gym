const { ClientError } = require('../errors')

// Pesan Joi versi Indonesia, dipakai semua schema
const messages = {
  'any.required': '{#label} wajib diisi',
  'string.base': '{#label} harus berupa teks',
  'string.empty': '{#label} tidak boleh kosong',
  'string.min': '{#label} minimal {#limit} karakter',
  'string.max': '{#label} maksimal {#limit} karakter',
  'string.email': '{#label} tidak valid',
  'number.base': '{#label} harus berupa angka',
  'number.integer': '{#label} harus bilangan bulat',
  'number.min': '{#label} minimal {#limit}',
  'number.max': '{#label} maksimal {#limit}',
  'number.multiple': '{#label} harus kelipatan {#multiple}',
  'boolean.base': '{#label} harus true atau false',
  'any.only': '{#label} harus salah satu dari {#valids}',
  'array.base': '{#label} harus berupa daftar',
  'array.min': '{#label} minimal {#limit} item',
  'array.unique': '{#label} tidak boleh berisi produk yang sama dua kali',
  'object.base': '{#label} harus berupa objek',
  'string.guid': '{#label} tidak valid',
  'string.pattern.base': '{#label} harus berformat YYYY-MM-DD',
}

// Field yang gak ada di schema dibuang, biar gak bisa nyelipin kolom lain
const validateBody = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body ?? {}, {
    messages,
    stripUnknown: true,
    errors: { wrap: { label: false } },
  })

  if (error) {
    throw new ClientError(error.message)
  }

  req.body = value
  next()
}

module.exports = { validateBody }
