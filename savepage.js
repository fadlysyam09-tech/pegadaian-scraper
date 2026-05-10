const puppeteer = require('puppeteer');
const fs = require('fs');
const crypto = require('crypto');

(async () => {
  const OUTPUT_DIR = './output';
  const BASE_URL = 'https://pegadaian.co.id/produk/harga-emas-batangan-dan-tabungan-tabungan-emas';
  const URL = `${BASE_URL}?_=${Date.now()}`;

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--ignore-certificate-errors'
    ]
  });

  const page = await browser.newPage();

  await page.setCacheEnabled(false);

  await page.setViewport({
    width: 1366,
    height: 1400
  });

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'
  );

  await page.setExtraHTTPHeaders({
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache'
  });

  page.setDefaultNavigationTimeout(120000);
  page.setDefaultTimeout(120000);

  try {
    let success = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`➡️ Membuka halaman Pegadaian... percobaan ${attempt}`);
        console.log(`URL: ${URL}`);

        await page.goto(URL, {
          waitUntil: 'domcontentloaded',
          timeout: 120000
        });

        await delay(10000);

        // Scroll bertahap agar komponen bawah ikut render
        for (let i = 0; i < 8; i++) {
          await page.evaluate(() => window.scrollBy(0, window.innerHeight));
          await delay(1500);
        }

        await page.waitForFunction(() => {
          const text = document.body.innerText;
          return text.includes('Harga Tabungan Emas') &&
                 text.includes('Diperbarui') &&
                 text.includes('Beli Emas') &&
                 text.includes('Jual Emas') &&
                 text.includes('Rp');
        }, { timeout: 90000 });

        await delay(5000);

        const bodyText = await page.evaluate(() => document.body.innerText);

        fs.writeFileSync(`${OUTPUT_DIR}/debug_body_text.txt`, bodyText, 'utf8');

        const match = bodyText.match(
          /Harga Tabungan Emas[\s\S]*?Diperbarui\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}\s+\d{2}:\d{2}:\d{2}/i
        );

        if (!match) {
          throw new Error('Waktu update Harga Tabungan Emas tidak ditemukan.');
        }

        console.log('✅ Bagian tabungan emas ditemukan:');
        console.log(match[0]);

        success = true;
        break;
      } catch (err) {
        console.error(`❌ Gagal percobaan ${attempt}: ${err.message}`);

        await page.screenshot({
          path: `${OUTPUT_DIR}/debug_attempt_${attempt}.png`,
          fullPage: true
        }).catch(() => {});

        if (attempt < 3) {
          await delay(20000);
        }
      }
    }

    if (!success) {
      console.error('❌ Gagal memuat data tabungan emas.');
      await browser.close();
      process.exit(1);
    }

    const html = await page.evaluate(() => document.documentElement.outerHTML);
    const bodyText = await page.evaluate(() => document.body.innerText);

    const tabunganMatch = bodyText.match(
      /Harga Tabungan Emas[\s\S]*?Diperbarui\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}\s+\d{2}:\d{2}:\d{2}/i
    );

    if (!tabunganMatch) {
      console.error('❌ HTML berhasil diambil, tapi waktu tabungan emas tidak valid.');
      fs.writeFileSync(`${OUTPUT_DIR}/debug_failed.html`, html, 'utf8');
      await browser.close();
      process.exit(1);
    }

    console.log('✅ Waktu tabungan emas yang akan disimpan:');
    console.log(tabunganMatch[0]);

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

    console.log('✅ HTML berhasil disimpan di ./output/harga_emas_pegadaian.html');
  } catch (err) {
    console.error('❌ Error utama:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
