const fs = require('node:fs')
const { defineConfig } = require('prisma/config')

// Prisma CLI gak baca .env sendiri. Di production .env emang gak ada
if (fs.existsSync('.env')) {
  process.loadEnvFile('.env')
}

module.exports = defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node --env-file-if-exists=.env prisma/seed.js',
  },
  datasource: {
    // Migrasi pakai koneksi langsung (5432), app lewat pooler (src/db.js)
    url: process.env.DIRECT_URL,
  },
})
