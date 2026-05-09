const puppeteer = require("puppeteer");
const fs = require("fs");

(async () => {
  if (!fs.existsSync("./output_bri")) {
    fs.mkdirSync("./output_bri");
  }

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });

  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(120000);

  // 👉 Set user agent mirip Chrome asli
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/114.0.5735.133 Safari/537.36"
  );

  // 👉 Tambah header biar makin mirip request browser
  await page.setExtraHTTPHeaders({
    "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    "sec-ch-ua": '"Chromium";v="114", "Google Chrome";v="114", "Not=A?Brand";v="99"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"Windows"',
    "referer": "https://www.google.com/"
  });

  try {
    console.log("➡️ Membuka halaman BRI...");
    await page.goto("https://bri.co.id/suku-bunga-bri", {
      waitUntil: "networkidle2",
      timeout: 120000,
    });

    // Tunggu tabel muncul (kalau ada)
    await page.waitForSelector("table", { timeout: 60000 }).catch(() => {
      console.log("⚠️ Tabel tidak ditemukan dalam waktu 60 detik");
    });

    // Delay ekstra biar AJAX sempat render
    await new Promise((r) => setTimeout(r, 5000));

    // Simpan isi HTML
    const html = await page.content();
    fs.writeFileSync("./output_bri/sbdk_bri.html", html);

    // Screenshot untuk debugging
    await page.screenshot({ path: "./output_bri/screenshot_bri.png", fullPage: true });

    console.log("✅ Halaman disimpan di ./output_bri/sbdk_bri.html");
    console.log("📏 Panjang HTML:", html.length, "karakter");
  } catch (err) {
    console.error("❌ Error saat memuat halaman:", err);
  }

  await browser.close();
})();
