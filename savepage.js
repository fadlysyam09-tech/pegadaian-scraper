const puppeteer = require('puppeteer');
const fs = require('fs');
const crypto = require('crypto');

(async () => {
  const OUTPUT_DIR = './output';
  const URL = 'https://pegadaian.co.id/produk/harga-emas-batangan-dan-tabungan-tabungan-emas';

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR);
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage'
    ]
  });

  const page = await browser.newPage();

  await page.setViewport({
    width: 1366,
    height: 1200
  });

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'
  );

  await page.setDefaultNavigationTimeout(90000);

  // Jangan blok stylesheet, karena kadang dibutuhkan untuk render layout/data.
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const type = req.resourceType();

    if (['image', 'font', 'media'].includes(type)) {
      req.abort();
    } else {
      req.continue();
    }
  });

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  try {
    let success = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`➡️ Membuka halaman harga emas Pegadaian... percobaan ${attempt}`);

        await page.goto(URL, {
          waitUntil: 'networkidle2',
          timeout: 90000
        });

        // Tunggu sampai konten harga emas benar-benar muncul
        await page.waitForFunction(() => {
          const text = document.body.innerText.toLowerCase();

          return (
            text.includes('antam') ||
            text.includes('ubs') ||
            text.includes('galeri 24')
          ) && text.includes('rp');
        }, {
          timeout: 60000
        });

        // Tambahan delay agar React selesai render penuh
        await delay(5000);

        success = true;
        break;
      } catch (err) {
        console.error(`❌ Gagal percobaan ${attempt}: ${err.message}`);

        if (attempt < 3) {
          await delay(20000);
        }
      }
    }

    if (!success) {
      console.error('❌ Gagal memuat data harga emas.');
      await browser.close();
      process.exit(1);
    }

    const html = await page.content();

    // Validasi isi HTML sebelum disimpan
    const hasGoldData =
      html.toLowerCase().includes('antam') ||
      html.toLowerCase().includes('ubs') ||
      html.toLowerCase().includes('galeri 24');

    const hasPrice = html.toLowerCase().includes('rp');

    if (!hasGoldData || !hasPrice) {
      console.error('❌ HTML berhasil diambil, tapi data emas tidak ditemukan.');
      await page.screenshot({
        path: `${OUTPUT_DIR}/debug_failed.png`,
        fullPage: true
      });

      await browser.close();
      process.exit(1);
    }

    const newHash = crypto.createHash('md5').update(html).digest('hex');
    const hashFile = `${OUTPUT_DIR}/last_hash.txt`;

    let oldHash = null;
    if (fs.existsSync(hashFile)) {
      oldHash = fs.readFileSync(hashFile, 'utf8').trim();
    }

    if (newHash === oldHash) {
      console.log('⚠️ Tidak ada perubahan. Skip save & upload.');
      await browser.close();
      process.exit(0);
    }

    fs.writeFileSync(`${OUTPUT_DIR}/harga_emas_pegadaian.html`, html, 'utf8');
    fs.writeFileSync(hashFile, newHash, 'utf8');

    await page.screenshot({
      path: `${OUTPUT_DIR}/screenshot.png`,
      fullPage: true
    });

    console.log('✅ Data harga emas ditemukan dan HTML berhasil disimpan.');
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
