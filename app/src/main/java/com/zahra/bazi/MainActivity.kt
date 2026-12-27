package com.zahra.bazi

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : Activity() {

    companion object {
        private const val LATEST_URL =
            "https://api.github.com/repos/zahraashoori088-maker/Bazi/releases/latest"
        private const val ASSET_NAME = "Bazi.apk"
        private const val REQ_UNKNOWN_SOURCES = 4242
    }

    private lateinit var webView: WebView
    private val main = Handler(Looper.getMainLooper())
    private var pendingApk: File? = null
    private var busy = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#0F0C29"))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            textZoom = 100
        }
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()
        webView.isHapticFeedbackEnabled = true
        webView.addJavascriptInterface(Bridge(), "Android")
        setContentView(webView)
        webView.loadUrl("file:///android_asset/index.html")
    }

    inner class Bridge {
        @JavascriptInterface
        fun getVersionName(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun getVersionCode(): Int = BuildConfig.VERSION_CODE

        @JavascriptInterface
        fun checkUpdate() {
            main.post { startUpdateCheck() }
        }

        @JavascriptInterface
        fun vibrate(ms: Int) {
            main.post {
                try {
                    @Suppress("DEPRECATION")
                    webView.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun exitApp() {
            main.post { finish() }
        }
    }

    // ---------------- Update ----------------

    private fun startUpdateCheck() {
        if (busy) return
        busy = true
        Toast.makeText(this, "در حال بررسی نسخه جدید…", Toast.LENGTH_SHORT).show()
        thread {
            try {
                val conn = (URL(LATEST_URL).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 15000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "Bazi-App")
                }
                val code = conn.responseCode
                if (code != 200) {
                    conn.disconnect()
                    throw Exception(if (code == 404) "هنوز نسخه‌ای منتشر نشده است" else "خطای سرور ($code)")
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val json = JSONObject(body)
                val tag = json.optString("tag_name", "")
                val remoteCode = tag.substringAfterLast('.').filter { it.isDigit() }.toIntOrNull() ?: 0
                val notes = json.optString("body", "")
                var apkUrl: String? = null
                var apkSize = 0L
                val assets = json.optJSONArray("assets")
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val a = assets.getJSONObject(i)
                        if (a.optString("name") == ASSET_NAME) {
                            apkUrl = a.optString("browser_download_url")
                            apkSize = a.optLong("size")
                        }
                    }
                }
                main.post {
                    busy = false
                    if (remoteCode > BuildConfig.VERSION_CODE && apkUrl != null) {
                        showUpdateDialog(tag, notes, apkUrl, apkSize)
                    } else {
                        info("به‌روزرسانی", "نسخه شما به‌روز است ✅\nنسخه فعلی: ${BuildConfig.VERSION_NAME}")
                    }
                }
            } catch (e: Exception) {
                main.post {
                    busy = false
                    info("خطا", "بررسی به‌روزرسانی ناموفق بود.\nاتصال اینترنت را بررسی کنید.\n\n${e.message ?: ""}")
                }
            }
        }
    }

    private fun info(title: String, msg: String) {
        if (isFinishing) return
        AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(msg)
            .setPositiveButton("باشه", null)
            .show()
    }

    private fun showUpdateDialog(tag: String, notes: String, url: String, size: Long) {
        val sizeMb = if (size > 0) String.format("%.1f", size / 1048576.0) + " مگابایت" else ""
        val msg = StringBuilder()
            .append("نسخه جدید ").append(tag).append(" آماده است.\n")
            .append("نسخه فعلی شما: ").append(BuildConfig.VERSION_NAME).append("\n")
        if (sizeMb.isNotEmpty()) msg.append("حجم: ").append(sizeMb).append("\n")
        if (notes.isNotBlank()) msg.append("\n").append(notes.take(400))
        AlertDialog.Builder(this)
            .setTitle("به‌روزرسانی جدید 🎉")
            .setMessage(msg.toString())
            .setPositiveButton("دانلود و نصب") { _, _ -> downloadApk(url) }
            .setNegativeButton("بعداً", null)
            .show()
    }

    private fun downloadApk(url: String) {
        val bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            isIndeterminate = true
        }
        val label = TextView(this).apply {
            text = "در حال دانلود…"
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 24)
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(60, 40, 60, 20)
            addView(label)
            addView(bar)
        }
        val dlg = AlertDialog.Builder(this)
            .setTitle("دانلود نسخه جدید")
            .setView(box)
            .setCancelable(false)
            .create()
        dlg.show()

        thread {
            try {
                val dir = File(cacheDir, "updates").apply { mkdirs() }
                dir.listFiles()?.forEach { it.delete() }
                val out = File(dir, ASSET_NAME)
                var link = url
                var conn: HttpURLConnection
                var redirects = 0
                while (true) {
                    conn = (URL(link).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 20000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "Bazi-App")
                    }
                    val c = conn.responseCode
                    if (c in 300..399 && redirects < 6) {
                        link = conn.getHeaderField("Location")
                        conn.disconnect()
                        redirects++
                        continue
                    }
                    if (c != 200) throw Exception("خطای دانلود ($c)")
                    break
                }
                val total = conn.contentLengthLong
                conn.inputStream.use { input ->
                    FileOutputStream(out).use { fos ->
                        val buf = ByteArray(64 * 1024)
                        var done = 0L
                        var lastPct = -1
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            fos.write(buf, 0, n)
                            done += n
                            if (total > 0) {
                                val pct = (done * 100 / total).toInt()
                                if (pct != lastPct) {
                                    lastPct = pct
                                    main.post {
                                        bar.isIndeterminate = false
                                        bar.progress = pct
                                        label.text = "در حال دانلود… $pct٪"
                                    }
                                }
                            }
                        }
                    }
                }
                conn.disconnect()
                main.post {
                    dlg.dismiss()
                    pendingApk = out
                    installApk(out)
                }
            } catch (e: Exception) {
                main.post {
                    dlg.dismiss()
                    info("خطا", "دانلود ناموفق بود.\n${e.message ?: ""}")
                }
            }
        }
    }

    private fun installApk(file: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            AlertDialog.Builder(this)
                .setTitle("اجازه نصب")
                .setMessage("برای نصب نسخه جدید، لطفاً در صفحه بعد گزینه «اجازه از این منبع» را برای ذهن‌سرعت روشن کنید و سپس برگردید.")
                .setPositiveButton("رفتن به تنظیمات") { _, _ ->
                    try {
                        val i = Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:$packageName")
                        )
                        @Suppress("DEPRECATION")
                        startActivityForResult(i, REQ_UNKNOWN_SOURCES)
                    } catch (e: Exception) {
                        info("خطا", "صفحه تنظیمات باز نشد.")
                    }
                }
                .setNegativeButton("لغو", null)
                .show()
            return
        }
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (e: Exception) {
            info("خطا", "شروع نصب ناموفق بود.\n${e.message ?: ""}")
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_UNKNOWN_SOURCES) {
            val f = pendingApk
            if (f != null && f.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                    installApk(f)
                } else {
                    info("اجازه نصب", "بدون این اجازه نصب نسخه جدید ممکن نیست.")
                }
            }
        }
    }

    // ---------------- Lifecycle ----------------

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        webView.evaluateJavascript("(window.handleBack && window.handleBack()) ? 'y' : 'n'") { r ->
            if (r == null || !r.contains("y")) {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    override fun onPause() {
        super.onPause()
        webView.evaluateJavascript("window.onAppPause && window.onAppPause()", null)
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
