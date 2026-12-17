// Semua isi .env diambil di sini
const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  chatbotUrl: process.env.CHATBOT_URL,
  // Bisa lebih dari satu, pisah pakai koma
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
}

module.exports = config
