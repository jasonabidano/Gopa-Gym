const { PrismaClient } = require('@prisma/client')
const { PrismaPg } = require('@prisma/adapter-pg')
const config = require('./config')

// Pakai yang ini aja, jangan bikin PrismaClient baru, koneksinya bisa abis
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
})

module.exports = prisma
