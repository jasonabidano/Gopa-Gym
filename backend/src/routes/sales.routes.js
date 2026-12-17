const express = require('express')
const Joi = require('joi')
const prisma = require('../db')
const { ClientError, NotFoundError } = require('../errors')
const { validateBody } = require('../middlewares/validate')

const router = express.Router()

const saleSchema = Joi.object({
  items: Joi.array()
    .items(Joi.object({
      productId: Joi.string().uuid().required().label('Produk'),
      quantity: Joi.number().integer().min(1).required().label('Jumlah'),
    }))
    .min(1)
    .unique('productId')
    .required()
    .label('Daftar produk'),
  method: Joi.string().valid('cash', 'transfer', 'qris').required().label('Metode bayar'),
  note: Joi.string().trim().max(500).allow('', null).label('Catatan'),
})

const voidSchema = Joi.object({
  reason: Joi.string().trim().max(500).required().label('Alasan'),
})

const isUuid = (value) => !Joi.string().uuid().validate(value).error

const findStaffOrThrow = async (staffId) => {
  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'admin', isActive: true },
  })
  if (!staff) {
    throw new ClientError('Staf tidak ditemukan')
  }
  return staff
}

router.post('/', validateBody(saleSchema), async (req, res) => {
  const { items, method, note } = req.body
  const staffId = req.user.id

  await findStaffOrThrow(staffId)

  // Harga disalin ke item biar rekap lama gak berubah pas harga produknya diganti
  const saleItems = []
  let total = 0
  for (const item of items) {
    const product = await prisma.product.findUnique({ where: { id: item.productId } })
    if (!product) {
      throw new ClientError('Produk tidak ditemukan')
    }
    if (!product.isActive) {
      throw new ClientError(`Produk ${product.name} sudah tidak dijual`)
    }

    const subtotal = product.price * item.quantity
    total += subtotal
    saleItems.push({
      productId: product.id,
      quantity: item.quantity,
      unitPrice: product.price,
      subtotal,
    })
  }

  // Item dibuat sekalian biar selalu kesimpan bareng penjualannya
  const sale = await prisma.sale.create({
    data: {
      total,
      method,
      note: note || null,
      recordedBy: staffId,
      items: { create: saleItems },
    },
    include: { items: true },
  })

  res.status(201).json({ status: 'success', message: 'Penjualan berhasil dicatat', data: { sale } })
})

// Gak dihapus, cuma ditandai batal biar riwayatnya tetap bisa dicocokin sama uang kasir
router.post('/:id/void', validateBody(voidSchema), async (req, res) => {
  const { id } = req.params
  const { reason } = req.body
  const staffId = req.user.id

  // id yang bukan UUID pasti gak ada di database, jadi langsung 404
  const sale = isUuid(id) ? await prisma.sale.findUnique({ where: { id } }) : null
  if (!sale) {
    throw new NotFoundError('Penjualan tidak ditemukan')
  }
  if (sale.voidedAt) {
    throw new ClientError('Penjualan sudah dibatalkan')
  }

  await findStaffOrThrow(staffId)

  const voidedSale = await prisma.sale.update({
    where: { id },
    data: { voidedAt: new Date(), voidedBy: staffId, voidReason: reason },
    include: { items: true },
  })

  res.json({ status: 'success', message: 'Penjualan berhasil dibatalkan', data: { sale: voidedSale } })
})

module.exports = router
