const puppeteer = require('puppeteer');
const fs = require('fs');
const crypto = require('crypto');

(async () => {
  // Bikin folder output kalau belum ada
  if (!fs.existsSync('./output')) {
    fs.mkdirSync('./output');
  }

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Tambahkan User-Agent supaya mirip browser normal
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127 Safari/537.36"
  );

  // Batasi timeout (maks 60 detik)
  await page.setDefaultNavigationTimeout(60000);

  // Blokir resource berat agar lebih cepat
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (['image', 'stylesheet', 'font', 'media'].includes(req.resourceType())) {
      req.abort();
    } else {
      req.continue();
    }
  });

  // Fungsi helper delay
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  try {
    let success = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`➡️ Membuka halaman Pegadaian... (percobaan ${attempt})`);
        try {
          await page.goto('https://pegadaian.co.id/', { waitUntil: 'networkidle2', timeout: 60000 });
        } catch {
          console.log("⚠️ Gagal dengan networkidle2, coba fallback domcontentloaded...");
          await page.goto('https://pegadaian.co.id/', { waitUntil: 'domcontentloaded', timeout: 60000 });
        }

        success = true;
        break; // berhasil → keluar dari loop
      } catch (err) {
        console.error(`❌ Gagal percobaan ${attempt}:`, err.message);
        if (attempt < 3) {
          console.log("⏳ Tunggu 20 detik sebelum mencoba ulang...");
          await delay(20000);
        }
      }
    }

    if (!success) {
      console.error("❌ Gagal memuat halaman setelah beberapa percobaan.");
      await browser.close();
      process.exit(1);
    }

    // Ambil isi HTML
    const html = await page.content();

    // Hitung hash isi halaman
    const newHash = crypto.createHash('md5').update(html).digest('hex');
    const hashFile = './output/last_hash.txt';

    let oldHash = null;
    if (fs.existsSync(hashFile)) {
      oldHash = fs.readFileSync(hashFile, 'utf8');
    }

    if (newHash === oldHash) {
      console.log("⚠️ Tidak ada perubahan. Skip save & upload.");
      await browser.close();
      process.exit(0); // hentikan workflow (upload tidak dijalankan)
    }

    // Kalau ada perubahan → simpan file baru & update hash
    fs.writeFileSync('./output/harga_emas_pegadaian.html', html);
    fs.writeFileSync(hashFile, newHash);

    // Simpan screenshot untuk debug
    await page.screenshot({ path: './output/screenshot.png', fullPage: true });

    console.log("✅ Halaman diperbarui & disimpan di ./output/");
  } catch (err) {
    console.error("❌ Error saat memuat halaman:", err);
  }

  await browser.close();
})();
