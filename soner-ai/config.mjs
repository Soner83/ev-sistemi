// Ayarlar yalnız ortam değişkenlerinden okunur. Anahtar/token kaynak koda yazılmaz.
export function yukle(env = process.env) {
  return {
    ihostTaban: env.SONER_IHOST_TABAN || 'http://192.168.1.112:1880',
    port: Number(env.SONER_AI_PORT) || 8787,
    apiKey: env.SONER_AI_API_KEY || '',
    aiBaseUrl: env.SONER_AI_BASE_URL || 'https://api.anthropic.com',
    aiModel: env.SONER_AI_MODEL || '', // varsayılan YOK: model adı doğrulanmadan varsayılmaz
    gunlukLimit: Number(env.SONER_AI_GUNLUK_LIMIT) || 50,
    veriDizini: env.SONER_AI_VERI_DIZINI || './veri',
  };
}
