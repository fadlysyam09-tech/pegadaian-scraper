const puppeteer = require('puppeteer');
const fs = require('fs');
const crypto = require('crypto');

(async () => {
  const OUTPUT_DIR = './output';
  const URL = 'https://pegadaian.co.id/produk/harga-emas-batangan-dan-tabungan-tabungan-emas';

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

  await page.setViewport({
    width: 1366,
    height: 1200
  });

  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'
  );

  await page.setExtraHTTPHeaders({
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
  });

  page.setDefaultNavigationTimeout(120000);
  page.setDefaultTimeout(120000);

  try {
    let success = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`➡️ Membuka halaman harga emas Pegadaian... percobaan ${attempt}`);

        await page.goto(URL, {
          waitUntil: 'domcontentloaded',
          timeout: 120000
        });

        console.log('⏳ Menunggu render halaman...');
        await delay(15000);

        await page.waitForFunction(() => {
          const text = document.body.innerText.toLowerCase();

          return (
            text.includes('harga emas') ||
            text.includes('antam') ||
            text.includes('ubs') ||
            text.includes('galeri 24')
          );
        }, {
          timeout: 90000
        });

        await delay(5000);

        success = true;
        break;
      } catch (err) {
        console.error(`❌ Gagal percobaan ${attempt}: ${err.message}`);

        await page.screenshot({
          path: `${OUTPUT_DIR}/debug_attempt_${attempt}.png`,
          fullPage: true
        }).catch(() => {});

        if (attempt < 3) {
          console.log('⏳ Tunggu 20 detik sebelum mencoba ulang...');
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
    const bodyText = await page.evaluate(() => document.body.innerText);

    fs.writeFileSync(`${OUTPUT_DIR}/debug_body_text.txt`, bodyText, 'utf8');

    const lowerHtml = html.toLowerCase();
    const lowerText = bodyText.toLowerCase();

    const hasGoldData =
      lowerHtml.includes('antam') ||
      lowerHtml.includes('ubs') ||
      lowerHtml.includes('galeri 24') ||
      lowerText.includes('antam') ||
      lowerText.includes('ubs') ||
      lowerText.includes('galeri 24');

    const hasPrice =
      lowerHtml.includes('rp') ||
      lowerText.includes('rp');

    if (!hasGoldData || !hasPrice) {
      console.error('❌ HTML berhasil diambil, tapi data emas/harga tidak ditemukan.');

      await page.screenshot({
        path: `${OUTPUT_DIR}/debug_failed.png`,
        fullPage: true
      });

      fs.writeFileSync(`${OUTPUT_DIR}/debug_failed.html`, html, 'utf8');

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

    console.log('✅ Data harga emas ditemukan.');
    console.log('✅ HTML berhasil disimpan di ./output/harga_emas_pegadaian.html');
  } catch (err) {
    console.error('❌ Error utama:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
