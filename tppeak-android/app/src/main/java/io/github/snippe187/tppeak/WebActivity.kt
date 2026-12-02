package io.github.snippe187.tppeak

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.graphics.Color
import android.view.Gravity
import android.animation.ObjectAnimator
import android.content.res.ColorStateList
import android.webkit.WebChromeClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import java.io.ByteArrayInputStream

/**
 * Zeigt die Weboberfläche eines Geräts. Geladen wird nur vom gewählten Gerät selbst: Alles andere (fremde Hosts, andere Schemata)
 * wird blockiert; Links auf das TPPeak-Repo öffnen im Browser.
 */
class WebActivity : Activity() {
    private lateinit var web: WebView
    private var host: String = ""
    private var demo = false
    private lateinit var bar: ProgressBar
    private lateinit var navBar: NavBar

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        demo = intent.getBooleanExtra(EXTRA_DEMO, false)
        host = if (demo) Demo.HOST else (intent.getStringExtra(EXTRA_HOST) ?: "").lowercase()
        val url = Hosts.urlFor(host)
        if (url == null) {
            Toast.makeText(this, R.string.bad_address, Toast.LENGTH_LONG).show()
            finish()
            return
        }

        window.statusBarColor = Ui.BG
        window.navigationBarColor = Ui.BG
        web = WebView(this)
        web.setBackgroundColor(Ui.BG)
        web.alpha = 0f // blendet weich ein, sobald die Seite geladen ist
        bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progressTintList = ColorStateList.valueOf(Ui.YELLOW)
            progressBackgroundTintList = ColorStateList.valueOf(Ui.BG2)
        }
        with(web.settings) {
            javaScriptEnabled = true // die Oberfläche ist eine JavaScript-Anwendung
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            // Die Weboberfläche erkennt die App daran und blendet ihre eigene Navigationsleiste aus
            userAgentString = userAgentString + " TPPeakApp/1"
            @Suppress("DEPRECATION")
            savePassword = false
            @Suppress("DEPRECATION")
            saveFormData = false
        }
        WebView.setWebContentsDebuggingEnabled(false)

        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                ObjectAnimator.ofInt(bar, "progress", bar.progress, newProgress).setDuration(220).start()
                if (newProgress >= 100) bar.animate().alpha(0f).setStartDelay(250).setDuration(300).start() else bar.alpha = 1f
            }
        }
        web.webViewClient = object : WebViewClient() {
            // Wechselt die Weboberfläche den Bereich (auch per Hash in der Adresse), folgt die Leiste
            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                navBar.select(Nav.routeOf(url))
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.animate().alpha(1f).setDuration(320).start()
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (request.isForMainFrame) {
                    Toast.makeText(this@WebActivity, R.string.unreachable, Toast.LENGTH_LONG).show()
                    view.animate().alpha(1f).setDuration(200).start()
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val target = request.url
                if (target.host?.lowercase() == host && target.scheme == "http") return false
                if (Hosts.isRepoLink(target.toString())) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target.toString())))
                } else {
                    Toast.makeText(this@WebActivity, R.string.blocked, Toast.LENGTH_SHORT).show()
                }
                return true
            }

            // Auch Unteranfragen nur an das Gerät selbst
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val target = request.url
                if (target.host?.lowercase() == host && target.scheme == "http") {
                    // Demo: nie ins Netz, alles aus den App-Dateien beantworten
                    return if (demo) demoResponse(target.path) else null
                }
                return WebResourceResponse("text/plain", "utf-8", 403, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))
            }
        }
        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        if (demo) {
            column.addView(TextView(this).apply {
                setText(R.string.demo_banner)
                setTextColor(Color.BLACK)
                background = Ui.sun(this@WebActivity, 0)
                gravity = Gravity.CENTER
                setPadding(8, 10, 8, 10)
            })
        }
        column.addView(web, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        navBar = NavBar(this) { route -> Nav.script(route)?.let { web.evaluateJavascript(it, null) } }
        column.addView(navBar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        window.navigationBarColor = Ui.BG2
        val frame = FrameLayout(this)
        frame.addView(column, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        frame.addView(bar, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, Ui.dp(this, 3)).apply { topMargin = if (demo) Ui.dp(this@WebActivity, 38) else 0 })
        setContentView(frame)
        web.loadUrl(url)
    }

    private fun demoResponse(path: String?): WebResourceResponse {
        val asset = Demo.assetPath(path)
        val mime = Demo.type(if (path == "/") "x.html" else path ?: "")
        if (asset == null || mime == null) return notFound()
        return try {
            val bytes = assets.open(asset).use { it.readBytes() }
            val body = if (path == "/") Demo.patchIndex(String(bytes, Charsets.UTF_8)).toByteArray() else bytes
            WebResourceResponse(mime, if (mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("xml")) "utf-8" else null,
                200, "OK", mapOf("Cache-Control" to "no-store"), ByteArrayInputStream(body))
        } catch (e: Exception) {
            notFound()
        }
    }

    private fun notFound() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::web.isInitialized && web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_HOST = "host"
        const val EXTRA_DEMO = "demo"
    }
}
