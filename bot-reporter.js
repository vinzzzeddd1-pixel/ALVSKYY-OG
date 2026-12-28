// Tempel di server bot WhatsApp kamu (Node.js 18+).
// Isi WEB dan BOT_KEY, lalu panggil onMessage() / onCommand() dari handler bot.
const WEB = process.env.WEB_URL || 'https://DOMAINMU';
const KEY = process.env.BOT_KEY;               // sama dengan secret BOT_KEY di Cloudflare
const info = { id: 'bot-1', name: 'ALVSKYY OG Bot', owner: 'alvskyy', server: 'Server 1', vip: false, startedAt: Date.now() };

let messages = 0, commands = {};
export const onMessage = () => messages++;                                    // tiap pesan yang dikirim bot
export const onCommand = name => commands[name] = (commands[name] || 0) + 1;  // contoh: onCommand('.menu')

export async function report(online = true) {
  const batch = { messages, commands };
  messages = 0; commands = {};
  try {
    const r = await fetch(WEB + '/api/bot/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bot-key': KEY },
      body: JSON.stringify({ ...info, ...batch, online })
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
  } catch (e) {                                  // gagal kirim: simpan untuk percobaan berikutnya
    messages += batch.messages;
    for (const [k, n] of Object.entries(batch.commands)) commands[k] = (commands[k] || 0) + n;
    console.error('Gagal lapor ke website:', e.message);
  }
}

report();
setInterval(report, 30000);
