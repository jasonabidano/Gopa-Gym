const env = import.meta.env;

export const config = {
  appName: env.VITE_APP_NAME || 'Gopa Gym',
  gym: {
    address: env.VITE_GYM_ADDRESS || 'Jl. Raya Buitan (Jalan Raya Manggis), Desa Manggis, Kec. Manggis, Kabupaten Karangasem, Bali 80871',
    lat: -8.4976668,
    lng: 115.5326976,
    email: env.VITE_GYM_EMAIL || 'hello@gopagym.id',
    phone: env.VITE_GYM_PHONE || '+62 853-3764-1263',
    whatsapp: env.VITE_GYM_WHATSAPP || '6285337641263',
    hours: env.VITE_GYM_HOURS || '08.00 - 21.00 WITA',
  },
  // Alamat backend tanpa garis miring di akhir. Kosong = pakai data lokal (localStorage).
  apiUrl: (env.VITE_API_URL || '').trim().replace(/\/+$/, ''),
  // Alamat chatbot service (chatbot/chatbot_api.py). Kosong = pakai keyword matcher lokal.
  chatbotUrl: (env.VITE_CHATBOT_URL || '').trim().replace(/\/+$/, ''),
  maxPhotoKb: Number(env.VITE_MAX_PHOTO_KB) || 500,
  showDemoAccounts: env.VITE_SHOW_DEMO_ACCOUNTS !== 'false',
};

// Tautan WhatsApp ke admin gym dengan pesan yang sudah terisi.
export const waLink = (text = '') =>
  `https://wa.me/${config.gym.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const demoAccounts = [
  {
    label: 'Admin',
    email: env.VITE_DEMO_ADMIN_EMAIL || 'admin@example.com',
    password: env.VITE_DEMO_ADMIN_PASSWORD || 'demo-admin',
    role: 'admin',
    name: 'Raka Pratama',
    memberId: null,
  },
  {
    label: 'Member',
    email: env.VITE_DEMO_MEMBER_EMAIL || 'member@example.com',
    password: env.VITE_DEMO_MEMBER_PASSWORD || 'demo-member',
    role: 'member',
    name: 'Arif Rahman',
    memberId: 1,
  },
];