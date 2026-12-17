const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')

const router = express.Router()

// Dipakai buat tambah dan edit
const productSchema = Joi.object({
  name: Joi.string().trim().max(100).required().label('Nama produk'),
  kind: Joi.string().valid('visit', 'goods').required().label('Jenis produk'),
  // Satuan kosong disimpan null, tandanya satuannya belum tau
  unit: Joi.string().trim().max(20).allow(null).empty('').default(null).label('Satuan'),
  // Biar total di kasir selalu kelipatan seribu, sama kayak daftar harga gym
  price: Joi.number().integer().min(1).multiple(1000).required().label('Harga'),
  isActive: Joi.boolean().label('Status aktif'),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

// id yang bukan UUID pasti gak ada di database, jadi langsung 404
const findProductOrThrow = async (id) => {
  const product = isUuid(id) ? await prisma.product.findUnique({ where: { id } }) : null
  if (!product) {
    throw new NotFoundError('Produk tidak ditemukan')
  }
  return product
}

// ?active=true buat pilihan di kasir, tanpa itu buat halaman kelola produk
router.get('/', async (req, res) => {
  const where = req.query.active === 'true' ? { isActive: true } : {}
  const products = await prisma.product.findMany({
    where,
    // Tamu harian (visit) paling atas karena paling sering dipilih di kasir
    orderBy: [{ isActive: 'desc' }, { kind: 'asc' }, { name: 'asc' }],
  })
  res.json({ status: 'success', data: { products } })
})

router.get('/:id', async (req, res) => {
  const product = await findProductOrThrow(req.params.id)
  res.json({ status: 'success', data: { product } })
})

router.post('/', validateBody(productSchema), async (req, res) => {
  const product = await prisma.product.create({ data: req.body })
  res.status(201).json({ status: 'success', message: 'Produk berhasil ditambahkan', data: { product } })
})

router.put('/:id', validateBody(productSchema), async (req, res) => {
  await findProductOrThrow(req.params.id)
  const product = await prisma.product.update({ where: { id: req.params.id }, data: req.body })
  res.json({ status: 'success', message: 'Produk berhasil diperbarui', data: { product } })
})

// Gak dihapus beneran, cuma dinonaktifin karena masih dipakai riwayat penjualan
router.delete('/:id', async (req, res) => {
  await findProductOrThrow(req.params.id)
  await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } })
  res.json({ status: 'success', message: 'Produk berhasil dinonaktifkan' })
})

module.exports = router
